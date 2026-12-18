import crypto from 'node:crypto'
import type { VercelRequest } from '@vercel/node'
import bcrypt from 'bcryptjs'
import { ApiHttpError } from './http.js'

export interface JwtClaims {
  sub: string
  username: string
  role: 'USER' | 'ADMIN'
  iat: number
  exp: number
}

const ACCESS_TTL_SECONDS = 900 // 15 minutes
export const REFRESH_TTL_DAYS = 7

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET
  if (secret && secret.length >= 16) {
    return secret
  }
  // Ephemeral deterministic fallback per Vercel/Neon secret absence only in dev;
  // production env must configure JWT_SECRET on Vercel.
  if (process.env.DATABASE_URL) {
    return crypto
      .createHash('sha256')
      .update(process.env.DATABASE_URL)
      .digest('hex')
  }
  return 'clearcents-local-development-secret-key-min-32-chars'
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

function fromBase64Url(input: string): string {
  const padLength = (4 - (input.length % 4)) % 4
  const padded = `${input.replaceAll('-', '+').replaceAll('_', '/')}${'='.repeat(padLength)}`
  return Buffer.from(padded, 'base64').toString('utf8')
}

export function signAccessToken(payload: {
  userId: number
  username: string
  role: 'USER' | 'ADMIN'
}): { token: string; expiresIn: number } {
  const now = Math.floor(Date.now() / 1000)
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const claims: JwtClaims = {
    sub: String(payload.userId),
    username: payload.username,
    role: payload.role,
    iat: now,
    exp: now + ACCESS_TTL_SECONDS,
  }
  const encodedClaims = toBase64Url(JSON.stringify(claims))
  const data = `${header}.${encodedClaims}`
  const sig = toBase64Url(
    crypto.createHmac('sha256', getJwtSecret()).update(data).digest(),
  )
  return { token: `${data}.${sig}`, expiresIn: ACCESS_TTL_SECONDS }
}

export function verifyAccessToken(token: string): JwtClaims {
  const parts = token.split('.')
  if (parts.length !== 3) {
    throw new ApiHttpError(401, 'Invalid authentication token.')
  }
  const [header, claimsPart, signature] = parts
  const expected = toBase64Url(
    crypto
      .createHmac('sha256', getJwtSecret())
      .update(`${header}.${claimsPart}`)
      .digest(),
  )
  const sigBuf = Buffer.from(signature)
  const expBuf = Buffer.from(expected)
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new ApiHttpError(401, 'Authentication token signature is invalid.')
  }
  const claims = JSON.parse(fromBase64Url(claimsPart)) as JwtClaims
  if (!claims.sub || !claims.exp || claims.exp <= Math.floor(Date.now() / 1000)) {
    throw new ApiHttpError(401, 'Authentication token has expired.')
  }
  return claims
}

export function requireAuthUser(req: VercelRequest): {
  userId: number
  username: string
  role: 'USER' | 'ADMIN'
} {
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new ApiHttpError(401, 'Missing bearer authentication token.')
  }
  const token = authHeader.slice(7).trim()
  const claims = verifyAccessToken(token)
  const userId = Number(claims.sub)
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new ApiHttpError(401, 'Invalid authenticated subject.')
  }
  return { userId, username: claims.username, role: claims.role }
}

export function generateRefreshToken(): {
  rawToken: string
  tokenHash: string
  expiresAt: Date
} {
  const rawToken = crypto.randomBytes(32).toString('hex')
  const tokenHash = hashRefreshToken(rawToken)
  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 86_400_000)
  return { rawToken, tokenHash, expiresAt }
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex')
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10)
}

export function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash)
}
