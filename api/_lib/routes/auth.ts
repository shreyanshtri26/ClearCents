import type { VercelRequest, VercelResponse } from '@vercel/node'
import {
  generateRefreshToken,
  hashPassword,
  hashRefreshToken,
  requireAuthUser,
  signAccessToken,
  verifyPassword,
} from '../auth.js'
import { getPool, withTransaction } from '../db.js'
import { SUPPORTED_CURRENCIES } from '../domain.js'
import { ApiHttpError, readJsonBody, sendJson } from '../http.js'

interface UserRow {
  id: string
  username: string
  email: string
  password_hash: string
  user_role: 'USER' | 'ADMIN'
  currency: string
  created_at: Date
}

function toUserProfile(row: UserRow) {
  return {
    id: Number(row.id),
    username: row.username,
    email: row.email,
    currency: row.currency,
    role: row.user_role,
    createdAt: new Date(row.created_at).toISOString(),
  }
}

export async function handleAuthRoutes(
  req: VercelRequest,
  res: VercelResponse,
  segments: string[],
): Promise<boolean> {
  const action = segments[1]

  if (segments[0] === 'auth' && action === 'register' && req.method === 'POST') {
    const body = await readJsonBody<{
      username?: string
      email?: string
      password?: string
      currency?: string
    }>(req)

    const errors: Record<string, string> = {}
    const username = typeof body.username === 'string' ? body.username.trim() : ''
    const email = typeof body.email === 'string' ? body.email.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const currency =
      typeof body.currency === 'string' ? body.currency.trim().toUpperCase() : ''

    if (username.length < 3 || username.length > 100) {
      errors.username = 'Username must be between 3 and 100 characters.'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
      errors.email = 'Enter a valid email address.'
    }
    if (password.length < 10 || password.length > 64) {
      errors.password = 'Password must be between 10 and 64 characters.'
    }
    if (!SUPPORTED_CURRENCIES.has(currency)) {
      errors.currency = 'Unsupported base currency.'
    }

    if (Object.keys(errors).length > 0) {
      throw new ApiHttpError(400, 'Please correct the highlighted fields.', errors)
    }

    const passwordHash = await hashPassword(password)
    try {
      await getPool().query(
        `INSERT INTO clearcents_user (username, email, password_hash, user_role, currency)
         VALUES ($1, $2, $3, 'USER', $4)`,
        [username, email, passwordHash, currency],
      )
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code
      if (code === '23505') {
        throw new ApiHttpError(
          409,
          'An account with this username or email already exists.',
        )
      }
      throw error
    }

    res.status(201).end()
    return true
  }

  if (segments[0] === 'auth' && action === 'login' && req.method === 'POST') {
    const body = await readJsonBody<{ username?: string; password?: string }>(req)
    const username = typeof body.username === 'string' ? body.username.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''

    if (!username || !password) {
      throw new ApiHttpError(400, 'Username and password are required.')
    }

    const authResponse = await withTransaction(async (client) => {
      const { rows } = await client.query<UserRow>(
        `SELECT id, username, email, password_hash, user_role, currency, created_at
         FROM clearcents_user
         WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1)
         LIMIT 1`,
        [username],
      )

      const user = rows[0]
      if (!user || !(await verifyPassword(password, user.password_hash))) {
        throw new ApiHttpError(401, 'Invalid username or password.')
      }

      const userId = Number(user.id)
      const { token, expiresIn } = signAccessToken({
        userId,
        username: user.username,
        role: user.user_role,
      })
      const refresh = generateRefreshToken()

      await client.query(
        `INSERT INTO refresh_token (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [userId, refresh.tokenHash, refresh.expiresAt],
      )

      return {
        accessToken: token,
        refreshToken: refresh.rawToken,
        tokenType: 'Bearer',
        accessTokenExpiresIn: expiresIn,
        refreshTokenExpiresAt: refresh.expiresAt.toISOString(),
      }
    })

    sendJson(res, 200, authResponse)
    return true
  }

  if (segments[0] === 'auth' && action === 'refresh' && req.method === 'POST') {
    const body = await readJsonBody<{ refreshToken?: string }>(req)
    const rawToken =
      typeof body.refreshToken === 'string' ? body.refreshToken.trim() : ''
    if (!rawToken) {
      throw new ApiHttpError(401, 'Refresh token is required.')
    }

    const incomingHash = hashRefreshToken(rawToken)
    const rotated = await withTransaction(async (client) => {
      const { rows } = await client.query<{
        rt_id: string
        user_id: string
        expires_at: Date
        revoked_at: Date | null
        username: string
        user_role: 'USER' | 'ADMIN'
      }>(
        `SELECT rt.id AS rt_id, rt.user_id, rt.expires_at, rt.revoked_at,
                u.username, u.user_role
         FROM refresh_token rt
         JOIN clearcents_user u ON u.id = rt.user_id
         WHERE rt.token_hash = $1
         FOR UPDATE OF rt`,
        [incomingHash],
      )

      const row = rows[0]
      if (!row || row.revoked_at || new Date(row.expires_at) <= new Date()) {
        throw new ApiHttpError(401, 'Refresh session expired. Sign in again.')
      }

      await client.query(
        'UPDATE refresh_token SET revoked_at = CURRENT_TIMESTAMP WHERE id = $1',
        [row.rt_id],
      )

      const userId = Number(row.user_id)
      const { token, expiresIn } = signAccessToken({
        userId,
        username: row.username,
        role: row.user_role,
      })
      const nextRefresh = generateRefreshToken()

      await client.query(
        `INSERT INTO refresh_token (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [userId, nextRefresh.tokenHash, nextRefresh.expiresAt],
      )

      return {
        accessToken: token,
        refreshToken: nextRefresh.rawToken,
        tokenType: 'Bearer',
        accessTokenExpiresIn: expiresIn,
        refreshTokenExpiresAt: nextRefresh.expiresAt.toISOString(),
      }
    })

    sendJson(res, 200, rotated)
    return true
  }

  if (segments[0] === 'auth' && action === 'logout' && req.method === 'POST') {
    const body = await readJsonBody<{ refreshToken?: string }>(req)
    const rawToken =
      typeof body.refreshToken === 'string' ? body.refreshToken.trim() : ''
    if (rawToken) {
      await getPool().query(
        `UPDATE refresh_token
         SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
         WHERE token_hash = $1`,
        [hashRefreshToken(rawToken)],
      )
    }
    res.status(204).end()
    return true
  }

  if (segments[0] === 'users' && action === 'me') {
    const { userId } = requireAuthUser(req)

    if (req.method === 'GET') {
      const { rows } = await getPool().query<UserRow>(
        `SELECT id, username, email, password_hash, user_role, currency, created_at
         FROM clearcents_user WHERE id = $1`,
        [userId],
      )
      if (!rows[0]) {
        throw new ApiHttpError(404, 'User not found.')
      }
      sendJson(res, 200, toUserProfile(rows[0]))
      return true
    }

    if (req.method === 'PUT') {
      const body = await readJsonBody<{ username?: string }>(req)
      const username =
        typeof body.username === 'string' ? body.username.trim() : ''
      if (username.length < 3 || username.length > 100) {
        throw new ApiHttpError(400, 'Username must be between 3 and 100 characters.', {
          username: 'Username must be between 3 and 100 characters.',
        })
      }

      try {
        const { rows } = await getPool().query<UserRow>(
          `UPDATE clearcents_user
           SET username = $1
           WHERE id = $2
           RETURNING id, username, email, password_hash, user_role, currency, created_at`,
          [username, userId],
        )
        if (!rows[0]) {
          throw new ApiHttpError(404, 'User not found.')
        }
        sendJson(res, 200, toUserProfile(rows[0]))
      } catch (error: unknown) {
        if ((error as { code?: string })?.code === '23505') {
          throw new ApiHttpError(409, 'Username is already taken.')
        }
        throw error
      }
      return true
    }
  }

  return false
}
