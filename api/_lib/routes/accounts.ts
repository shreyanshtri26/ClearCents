import type { VercelRequest, VercelResponse } from '@vercel/node'
import { requireAuthUser } from '../auth.js'
import { getPool, withTransaction } from '../db.js'
import { ACCOUNT_TYPES, parseMoneyAmount } from '../domain.js'
import {
  ApiHttpError,
  buildPageResponse,
  parseNonNegativeInt,
  parsePositiveInt,
  readJsonBody,
  sendJson,
} from '../http.js'

interface AccountRow {
  id: string
  account_name: string
  account_type: string
  currency: string
  opening_balance: string
  current_balance: string
  status: 'ACTIVE' | 'CLOSED'
  version: string
  created_at: Date
  updated_at: Date
}

function toAccountDto(row: AccountRow) {
  return {
    id: Number(row.id),
    name: row.account_name,
    accountType: row.account_type,
    currency: row.currency,
    openingBalance: Number(row.opening_balance),
    currentBalance: Number(row.current_balance),
    status: row.status,
    version: Number(row.version),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }
}

export async function handleAccountRoutes(
  req: VercelRequest,
  res: VercelResponse,
  segments: string[],
): Promise<boolean> {
  if (segments[0] !== 'accounts') return false
  const { userId } = requireAuthUser(req)

  if (segments.length === 1 && req.method === 'GET') {
    const page = parseNonNegativeInt(req.query.page, 0)
    const size = Math.max(1, parseNonNegativeInt(req.query.size, 10, 100))

    const pool = getPool()
    const countRes = await pool.query<{ total: string }>(
      'SELECT COUNT(*)::text AS total FROM financial_account WHERE user_id = $1',
      [userId],
    )
    const totalElements = Number(countRes.rows[0]?.total ?? 0)

    const { rows } = await pool.query<AccountRow>(
      `SELECT fa.id, fa.account_name, fa.account_type, u.currency,
              fa.opening_balance, fa.current_balance, fa.status,
              fa.version, fa.created_at, fa.updated_at
       FROM financial_account fa
       JOIN clearcents_user u ON u.id = fa.user_id
       WHERE fa.user_id = $1
       ORDER BY fa.created_at DESC, fa.id DESC
       LIMIT $2 OFFSET $3`,
      [userId, size, page * size],
    )

    sendJson(
      res,
      200,
      buildPageResponse(rows.map(toAccountDto), page, size, totalElements),
    )
    return true
  }

  if (segments.length === 1 && req.method === 'POST') {
    const body = await readJsonBody<{
      name?: string
      accountType?: string
      openingBalance?: number
    }>(req)
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const accountType =
      typeof body.accountType === 'string' ? body.accountType.trim() : ''

    if (!name || name.length > 100) {
      throw new ApiHttpError(400, 'Account name must be 1–100 characters.', {
        name: 'Account name is required.',
      })
    }
    if (!ACCOUNT_TYPES.has(accountType)) {
      throw new ApiHttpError(400, 'Invalid account type.', {
        accountType: 'Unsupported account type.',
      })
    }
    const openingBalance = parseMoneyAmount(
      body.openingBalance,
      'openingBalance',
      true,
    )

    try {
      const { rows } = await getPool().query<AccountRow>(
        `WITH inserted AS (
           INSERT INTO financial_account (
             user_id, account_name, account_type, opening_balance, current_balance, status
           ) VALUES ($1, $2, $3, $4, $4, 'ACTIVE')
           RETURNING *
         )
         SELECT i.id, i.account_name, i.account_type, u.currency,
                i.opening_balance, i.current_balance, i.status,
                i.version, i.created_at, i.updated_at
         FROM inserted i
         JOIN clearcents_user u ON u.id = i.user_id`,
        [userId, name, accountType, openingBalance],
      )
      sendJson(res, 201, toAccountDto(rows[0]))
    } catch (error: unknown) {
      if ((error as { code?: string })?.code === '23505') {
        throw new ApiHttpError(
          409,
          'An account with this name already exists.',
        )
      }
      throw error
    }
    return true
  }

  const accountId = parsePositiveInt(segments[1], 'accountId')

  if (segments.length === 2 && req.method === 'GET') {
    const { rows } = await getPool().query<AccountRow>(
      `SELECT fa.id, fa.account_name, fa.account_type, u.currency,
              fa.opening_balance, fa.current_balance, fa.status,
              fa.version, fa.created_at, fa.updated_at
       FROM financial_account fa
       JOIN clearcents_user u ON u.id = fa.user_id
       WHERE fa.id = $1 AND fa.user_id = $2`,
      [accountId, userId],
    )
    if (!rows[0]) {
      throw new ApiHttpError(404, 'Financial account not found.')
    }
    sendJson(res, 200, toAccountDto(rows[0]))
    return true
  }

  if (segments.length === 2 && req.method === 'PUT') {
    const body = await readJsonBody<{
      name?: string
      accountType?: string
      version?: number
    }>(req)
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const accountType =
      typeof body.accountType === 'string' ? body.accountType.trim() : ''
    const version = Number(body.version)

    if (!name || name.length > 100) {
      throw new ApiHttpError(400, 'Account name is required.')
    }
    if (!ACCOUNT_TYPES.has(accountType)) {
      throw new ApiHttpError(400, 'Invalid account type.')
    }
    if (!Number.isInteger(version) || version < 0) {
      throw new ApiHttpError(400, 'Valid version is required.')
    }

    const updated = await withTransaction(async (client) => {
      const existing = await client.query<{ status: string; version: string }>(
        'SELECT status, version FROM financial_account WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [accountId, userId],
      )
      if (!existing.rows[0]) {
        throw new ApiHttpError(404, 'Financial account not found.')
      }
      if (Number(existing.rows[0].version) !== version) {
        throw new ApiHttpError(
          409,
          'This account was modified concurrently. Refresh and try again.',
        )
      }
      try {
        const { rows } = await client.query<AccountRow>(
          `WITH upd AS (
             UPDATE financial_account
             SET account_name = $1,
                 account_type = $2,
                 version = version + 1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $3 AND user_id = $4
             RETURNING *
           )
           SELECT upd.id, upd.account_name, upd.account_type, u.currency,
                  upd.opening_balance, upd.current_balance, upd.status,
                  upd.version, upd.created_at, upd.updated_at
           FROM upd
           JOIN clearcents_user u ON u.id = upd.user_id`,
          [name, accountType, accountId, userId],
        )
        return rows[0]
      } catch (error: unknown) {
        if ((error as { code?: string })?.code === '23505') {
          throw new ApiHttpError(
            409,
            'An account with this name already exists.',
          )
        }
        throw error
      }
    })

    sendJson(res, 200, toAccountDto(updated))
    return true
  }

  if (segments.length === 3 && segments[2] === 'close' && req.method === 'PATCH') {
    const { rows } = await getPool().query<AccountRow>(
      `WITH upd AS (
         UPDATE financial_account
         SET status = 'CLOSED',
             version = version + 1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND user_id = $2
         RETURNING *
       )
       SELECT upd.id, upd.account_name, upd.account_type, u.currency,
              upd.opening_balance, upd.current_balance, upd.status,
              upd.version, upd.created_at, upd.updated_at
       FROM upd
       JOIN clearcents_user u ON u.id = upd.user_id`,
      [accountId, userId],
    )
    if (!rows[0]) {
      throw new ApiHttpError(404, 'Financial account not found.')
    }
    sendJson(res, 200, toAccountDto(rows[0]))
    return true
  }

  return false
}
