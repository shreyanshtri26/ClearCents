import type { VercelRequest, VercelResponse } from '@vercel/node'
import { requireAuthUser } from '../auth.js'
import { getPool, withTransaction } from '../db.js'
import { parseMoneyAmount, parseMonthFirstDay } from '../domain.js'
import {
  ApiHttpError,
  buildPageResponse,
  getQueryString,
  parseNonNegativeInt,
  parsePositiveInt,
  readJsonBody,
  sendJson,
} from '../http.js'

interface BudgetRow {
  id: string
  category_id: string
  category_name: string
  budget_month_ym: string
  amount: string
  warning_threshold_percentage: number
  version: string
  created_at: Date
  updated_at: Date
}

function toBudgetDto(row: BudgetRow) {
  return {
    id: Number(row.id),
    categoryId: Number(row.category_id),
    categoryName: row.category_name,
    budgetMonth: row.budget_month_ym,
    amount: Number(row.amount),
    warningThresholdPercentage: Number(row.warning_threshold_percentage),
    version: Number(row.version),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }
}

const BUDGET_SELECT = `
  SELECT b.id, b.category_id, c.name AS category_name,
         TO_CHAR(b.budget_month, 'YYYY-MM') AS budget_month_ym,
         b.amount, b.warning_threshold_percentage,
         b.version, b.created_at, b.updated_at
  FROM budget b
  JOIN category c ON c.id = b.category_id
`

export async function handleBudgetRoutes(
  req: VercelRequest,
  res: VercelResponse,
  segments: string[],
): Promise<boolean> {
  if (segments[0] !== 'budgets') return false
  const { userId } = requireAuthUser(req)

  if (segments.length === 1 && req.method === 'GET') {
    const page = parseNonNegativeInt(req.query.page, 0)
    const size = Math.max(1, parseNonNegativeInt(req.query.size, 12, 100))
    const rawMonth = getQueryString(req.query, 'budgetMonth')

    const params: unknown[] = [userId]
    let where = 'WHERE b.user_id = $1'
    if (rawMonth) {
      params.push(parseMonthFirstDay(rawMonth, 'budgetMonth'))
      where += ` AND b.budget_month = $${params.length}::date`
    }

    const pool = getPool()
    const countRes = await pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM budget b ${where}`,
      params,
    )
    const totalElements = Number(countRes.rows[0]?.total ?? 0)

    params.push(size, page * size)
    const { rows } = await pool.query<BudgetRow>(
      `${BUDGET_SELECT} ${where}
       ORDER BY b.budget_month DESC, b.id DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    )

    sendJson(
      res,
      200,
      buildPageResponse(rows.map(toBudgetDto), page, size, totalElements),
    )
    return true
  }

  if (segments.length === 1 && req.method === 'POST') {
    const body = await readJsonBody<{
      categoryId?: number
      budgetMonth?: string
      amount?: number
      warningThresholdPercentage?: number
    }>(req)

    const categoryId = parsePositiveInt(
      body.categoryId !== undefined ? String(body.categoryId) : undefined,
      'categoryId',
    )
    const budgetMonth = parseMonthFirstDay(body.budgetMonth, 'budgetMonth')
    const amount = parseMoneyAmount(body.amount, 'amount')
    const threshold = Number(body.warningThresholdPercentage)
    if (!Number.isInteger(threshold) || threshold < 1 || threshold > 99) {
      throw new ApiHttpError(
        400,
        'Warning threshold must be an integer between 1 and 99.',
        { warningThresholdPercentage: 'Must be between 1 and 99.' },
      )
    }

    try {
      const { rows } = await getPool().query<BudgetRow>(
        `WITH inserted AS (
           INSERT INTO budget (user_id, category_id, budget_month, amount, warning_threshold_percentage)
           VALUES ($1, $2, $3::date, $4, $5)
           RETURNING *
         )
         SELECT i.id, i.category_id, c.name AS category_name,
                TO_CHAR(i.budget_month, 'YYYY-MM') AS budget_month_ym,
                i.amount, i.warning_threshold_percentage,
                i.version, i.created_at, i.updated_at
         FROM inserted i
         JOIN category c ON c.id = i.category_id`,
        [userId, categoryId, budgetMonth, amount, threshold],
      )
      sendJson(res, 201, toBudgetDto(rows[0]))
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code
      if (code === '23505') {
        throw new ApiHttpError(
          409,
          'A budget already exists for that category and month.',
        )
      }
      if (code === '23503') {
        throw new ApiHttpError(404, 'Selected category does not exist.')
      }
      throw error
    }
    return true
  }

  const budgetId = parsePositiveInt(segments[1], 'budgetId')

  if (segments.length === 2 && req.method === 'GET') {
    const { rows } = await getPool().query<BudgetRow>(
      `${BUDGET_SELECT} WHERE b.id = $1 AND b.user_id = $2`,
      [budgetId, userId],
    )
    if (!rows[0]) {
      throw new ApiHttpError(404, 'Budget not found.')
    }
    sendJson(res, 200, toBudgetDto(rows[0]))
    return true
  }

  if (segments.length === 2 && req.method === 'PUT') {
    const body = await readJsonBody<{
      amount?: number
      warningThresholdPercentage?: number
      version?: number
    }>(req)
    const amount = parseMoneyAmount(body.amount, 'amount')
    const threshold = Number(body.warningThresholdPercentage)
    const version = Number(body.version)

    if (!Number.isInteger(threshold) || threshold < 1 || threshold > 99) {
      throw new ApiHttpError(
        400,
        'Warning threshold must be between 1 and 99.',
      )
    }
    if (!Number.isInteger(version) || version < 0) {
      throw new ApiHttpError(400, 'Valid version is required.')
    }

    const updated = await withTransaction(async (client) => {
      const cur = await client.query<{ version: string }>(
        'SELECT version FROM budget WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [budgetId, userId],
      )
      if (!cur.rows[0]) {
        throw new ApiHttpError(404, 'Budget not found.')
      }
      if (Number(cur.rows[0].version) !== version) {
        throw new ApiHttpError(409, 'Budget was updated concurrently.')
      }

      const { rows } = await client.query<BudgetRow>(
        `WITH upd AS (
           UPDATE budget
           SET amount = $1,
               warning_threshold_percentage = $2,
               version = version + 1,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $3 AND user_id = $4
           RETURNING *
         )
         SELECT upd.id, upd.category_id, c.name AS category_name,
                TO_CHAR(upd.budget_month, 'YYYY-MM') AS budget_month_ym,
                upd.amount, upd.warning_threshold_percentage,
                upd.version, upd.created_at, upd.updated_at
         FROM upd
         JOIN category c ON c.id = upd.category_id`,
        [amount, threshold, budgetId, userId],
      )
      return rows[0]
    })

    sendJson(res, 200, toBudgetDto(updated))
    return true
  }

  if (segments.length === 2 && req.method === 'DELETE') {
    const version = parseNonNegativeInt(req.query.version, -1)
    if (version < 0) {
      throw new ApiHttpError(400, 'Version query parameter is required.')
    }

    await withTransaction(async (client) => {
      const cur = await client.query<{ version: string }>(
        'SELECT version FROM budget WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [budgetId, userId],
      )
      if (!cur.rows[0]) {
        throw new ApiHttpError(404, 'Budget not found.')
      }
      if (Number(cur.rows[0].version) !== version) {
        throw new ApiHttpError(409, 'Budget was updated concurrently.')
      }
      await client.query('DELETE FROM budget WHERE id = $1 AND user_id = $2', [
        budgetId,
        userId,
      ])
    })

    res.status(204).end()
    return true
  }

  return false
}
