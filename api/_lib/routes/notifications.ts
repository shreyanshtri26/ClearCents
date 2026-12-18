import type { VercelRequest, VercelResponse } from '@vercel/node'
import { requireAuthUser } from '../auth.js'
import { getPool } from '../db.js'
import {
  ApiHttpError,
  buildPageResponse,
  getQueryString,
  parseNonNegativeInt,
  parsePositiveInt,
  sendJson,
} from '../http.js'

interface NotificationRow {
  id: string
  budget_id: string | null
  category_id: string
  category_name: string
  transaction_id: string
  budget_month_ym: string
  notification_type: 'WARNING' | 'EXCEEDED'
  budget_amount: string
  spent_amount: string
  currency: string
  message: string
  read_at: Date | null
  created_at: Date
}

function toNotificationDto(row: NotificationRow) {
  return {
    id: Number(row.id),
    budgetId: row.budget_id ? Number(row.budget_id) : 0,
    categoryId: Number(row.category_id),
    categoryName: row.category_name,
    transactionId: Number(row.transaction_id),
    budgetMonth: row.budget_month_ym,
    notificationType: row.notification_type,
    budgetAmount: Number(row.budget_amount),
    spentAmount: Number(row.spent_amount),
    currency: row.currency,
    message: row.message,
    read: Boolean(row.read_at),
    readAt: row.read_at ? new Date(row.read_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  }
}

const NOTIF_SELECT = `
  SELECT n.id, n.budget_id, n.category_id, c.name AS category_name,
         n.transaction_id, TO_CHAR(n.budget_month, 'YYYY-MM') AS budget_month_ym,
         n.notification_type, n.budget_amount, n.spent_amount,
         n.currency, n.message, n.read_at, n.created_at
  FROM notification n
  JOIN category c ON c.id = n.category_id
`

export async function handleNotificationRoutes(
  req: VercelRequest,
  res: VercelResponse,
  segments: string[],
): Promise<boolean> {
  if (segments[0] !== 'notifications') return false
  const { userId } = requireAuthUser(req)

  if (
    segments.length === 2 &&
    segments[1] === 'unread-count' &&
    req.method === 'GET'
  ) {
    const { rows } = await getPool().query<{ unread: string }>(
      `SELECT COUNT(*)::text AS unread
       FROM notification
       WHERE user_id = $1 AND read_at IS NULL`,
      [userId],
    )
    sendJson(res, 200, { unreadCount: Number(rows[0]?.unread ?? 0) })
    return true
  }

  if (segments.length === 1 && req.method === 'GET') {
    const page = parseNonNegativeInt(req.query.page, 0)
    const size = Math.max(1, parseNonNegativeInt(req.query.size, 10, 100))
    const unreadOnly = getQueryString(req.query, 'unreadOnly') === 'true'

    const where = unreadOnly
      ? 'WHERE n.user_id = $1 AND n.read_at IS NULL'
      : 'WHERE n.user_id = $1'

    const pool = getPool()
    const countRes = await pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM notification n ${where}`,
      [userId],
    )
    const totalElements = Number(countRes.rows[0]?.total ?? 0)

    const { rows } = await pool.query<NotificationRow>(
      `${NOTIF_SELECT} ${where}
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT $2 OFFSET $3`,
      [userId, size, page * size],
    )

    sendJson(
      res,
      200,
      buildPageResponse(rows.map(toNotificationDto), page, size, totalElements),
    )
    return true
  }

  const notificationId = parsePositiveInt(segments[1], 'notificationId')
  if (segments.length === 3 && segments[2] === 'read' && req.method === 'PATCH') {
    const { rows } = await getPool().query<NotificationRow>(
      `WITH upd AS (
         UPDATE notification
         SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
         WHERE id = $1 AND user_id = $2
         RETURNING *
       )
       SELECT u.id, u.budget_id, u.category_id, c.name AS category_name,
              u.transaction_id, TO_CHAR(u.budget_month, 'YYYY-MM') AS budget_month_ym,
              u.notification_type, u.budget_amount, u.spent_amount,
              u.currency, u.message, u.read_at, u.created_at
       FROM upd u
       JOIN category c ON c.id = u.category_id`,
      [notificationId, userId],
    )
    if (!rows[0]) {
      throw new ApiHttpError(404, 'Notification not found.')
    }
    sendJson(res, 200, toNotificationDto(rows[0]))
    return true
  }

  return false
}
