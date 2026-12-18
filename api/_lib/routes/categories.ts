import type { VercelRequest, VercelResponse } from '@vercel/node'
import { requireAuthUser } from '../auth.js'
import { getPool } from '../db.js'
import { sendJson } from '../http.js'

export async function handleCategoryRoutes(
  req: VercelRequest,
  res: VercelResponse,
  segments: string[],
): Promise<boolean> {
  if (segments[0] !== 'categories' || segments.length !== 1 || req.method !== 'GET') {
    return false
  }

  requireAuthUser(req)
  const { rows } = await getPool().query<{ id: string; name: string }>(
    'SELECT id, name FROM category ORDER BY id ASC',
  )
  sendJson(
    res,
    200,
    rows.map((r) => ({ id: Number(r.id), name: r.name })),
  )
  return true
}
