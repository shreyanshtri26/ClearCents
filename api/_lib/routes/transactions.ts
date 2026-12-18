import type { VercelRequest, VercelResponse } from '@vercel/node'
import { requireAuthUser } from '../auth.js'
import { getPool, withTransaction } from '../db.js'
import {
  TRANSACTION_TYPES,
  evaluateBudgetThreshold,
  matchCategoryId,
  parseIsoDate,
  parseMoneyAmount,
} from '../domain.js'
import {
  ApiHttpError,
  buildPageResponse,
  getQueryString,
  parseNonNegativeInt,
  parsePositiveInt,
  readJsonBody,
  sendJson,
} from '../http.js'

interface TransactionRow {
  id: string
  account_id: string
  account_name: string
  category_id: string | null
  category_name: string | null
  transaction_type: 'INCOME' | 'EXPENSE'
  amount: string
  merchant: string | null
  description: string | null
  transaction_date_iso: string
  processing_status: 'PENDING' | 'PROCESSED' | 'FAILED'
  source: 'MANUAL' | 'IMPORT'
  manual_category_override: boolean
  version: string
  created_at: Date
  updated_at: Date
}

function toTransactionDto(row: TransactionRow) {
  return {
    id: Number(row.id),
    accountId: Number(row.account_id),
    accountName: row.account_name,
    categoryId: row.category_id ? Number(row.category_id) : null,
    categoryName: row.category_name,
    transactionType: row.transaction_type,
    amount: Number(row.amount),
    merchant: row.merchant,
    description: row.description,
    transactionDate: row.transaction_date_iso,
    processingStatus: row.processing_status,
    source: row.source,
    manualCategoryOverride: Boolean(row.manual_category_override),
    version: Number(row.version),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }
}

const TX_SELECT = `
  SELECT ft.id, ft.account_id, fa.account_name,
         ft.category_id, c.name AS category_name,
         ft.transaction_type, ft.amount, ft.merchant, ft.description,
         TO_CHAR(ft.transaction_date, 'YYYY-MM-DD') AS transaction_date_iso,
         ft.processing_status, ft.source, ft.manual_category_override,
         ft.version, ft.created_at, ft.updated_at
  FROM financial_transaction ft
  JOIN financial_account fa ON fa.id = ft.account_id
  LEFT JOIN category c ON c.id = ft.category_id
`

export async function handleTransactionRoutes(
  req: VercelRequest,
  res: VercelResponse,
  segments: string[],
): Promise<boolean> {
  if (segments[0] !== 'transactions') return false
  const { userId } = requireAuthUser(req)

  if (segments.length === 1 && req.method === 'GET') {
    const page = parseNonNegativeInt(req.query.page, 0)
    const size = Math.max(1, parseNonNegativeInt(req.query.size, 20, 100))

    const params: unknown[] = [userId]
    const clauses = ['fa.user_id = $1']

    const accountIdRaw = getQueryString(req.query, 'accountId')
    if (accountIdRaw) {
      params.push(parsePositiveInt(accountIdRaw, 'accountId'))
      clauses.push(`ft.account_id = $${params.length}`)
    }

    const categoryIdRaw = getQueryString(req.query, 'categoryId')
    if (categoryIdRaw) {
      params.push(parsePositiveInt(categoryIdRaw, 'categoryId'))
      clauses.push(`ft.category_id = $${params.length}`)
    }

    const txType = getQueryString(req.query, 'transactionType')
    if (txType) {
      params.push(txType)
      clauses.push(`ft.transaction_type = $${params.length}`)
    }

    const procStatus = getQueryString(req.query, 'processingStatus')
    if (procStatus) {
      params.push(procStatus)
      clauses.push(`ft.processing_status = $${params.length}`)
    }

    const fromDate = getQueryString(req.query, 'fromDate')
    if (fromDate) {
      params.push(parseIsoDate(fromDate, 'fromDate'))
      clauses.push(`ft.transaction_date >= $${params.length}::date`)
    }

    const toDate = getQueryString(req.query, 'toDate')
    if (toDate) {
      params.push(parseIsoDate(toDate, 'toDate'))
      clauses.push(`ft.transaction_date <= $${params.length}::date`)
    }

    const whereClause = `WHERE ${clauses.join(' AND ')}`
    const pool = getPool()
    const countRes = await pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM financial_transaction ft
       JOIN financial_account fa ON fa.id = ft.account_id
       ${whereClause}`,
      params,
    )
    const totalElements = Number(countRes.rows[0]?.total ?? 0)

    params.push(size, page * size)
    const { rows } = await pool.query<TransactionRow>(
      `${TX_SELECT} ${whereClause}
       ORDER BY ft.transaction_date DESC, ft.id DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    )

    sendJson(
      res,
      200,
      buildPageResponse(rows.map(toTransactionDto), page, size, totalElements),
    )
    return true
  }

  if (segments.length === 1 && req.method === 'POST') {
    const body = await readJsonBody<{
      accountId?: number
      transactionType?: string
      amount?: number
      merchant?: string
      description?: string
      transactionDate?: string
    }>(req)

    const accountId = parsePositiveInt(
      body.accountId !== undefined ? String(body.accountId) : undefined,
      'accountId',
    )
    const txType =
      typeof body.transactionType === 'string' ? body.transactionType.trim() : ''
    if (!TRANSACTION_TYPES.has(txType)) {
      throw new ApiHttpError(400, 'Invalid transaction type.', {
        transactionType: 'Must be INCOME or EXPENSE.',
      })
    }

    const amount = parseMoneyAmount(body.amount, 'amount')
    const transactionDate = parseIsoDate(body.transactionDate, 'transactionDate')
    const merchant =
      typeof body.merchant === 'string' && body.merchant.trim()
        ? body.merchant.trim().slice(0, 200)
        : null
    const description =
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim().slice(0, 500)
        : null

    if (!merchant && !description) {
      throw new ApiHttpError(
        400,
        'Enter either a merchant name or a description.',
        { merchant: 'Merchant or description is required.' },
      )
    }

    const created = await withTransaction(async (client) => {
      const accountRes = await client.query<{ status: string }>(
        `SELECT status FROM financial_account
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [accountId, userId],
      )
      if (!accountRes.rows[0]) {
        throw new ApiHttpError(404, 'Financial account not found.')
      }
      if (accountRes.rows[0].status !== 'ACTIVE') {
        throw new ApiHttpError(
          409,
          'Cannot post transactions to a closed account.',
        )
      }

      const delta = txType === 'INCOME' ? amount : -amount
      await client.query(
        `UPDATE financial_account
         SET current_balance = current_balance + $1,
             version = version + 1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [delta, accountId],
      )

      const categoryId = await matchCategoryId(
        client,
        merchant,
        description,
        txType,
      )

      const insertRes = await client.query<{ id: string }>(
        `INSERT INTO financial_transaction (
           account_id, category_id, transaction_type, amount,
           merchant, description, transaction_date,
           processing_status, source, manual_category_override
         ) VALUES ($1, $2, $3, $4, $5, $6, $7::date, 'PROCESSED', 'MANUAL', FALSE)
         RETURNING id`,
        [
          accountId,
          categoryId,
          txType,
          amount,
          merchant,
          description,
          transactionDate,
        ],
      )

      const transactionId = Number(insertRes.rows[0].id)
      if (txType === 'EXPENSE') {
        await evaluateBudgetThreshold(
          client,
          userId,
          categoryId,
          transactionDate,
          transactionId,
        )
      }

      const { rows } = await client.query<TransactionRow>(
        `${TX_SELECT} WHERE ft.id = $1`,
        [transactionId],
      )
      return rows[0]
    })

    sendJson(res, 201, toTransactionDto(created))
    return true
  }

  const transactionId = parsePositiveInt(segments[1], 'transactionId')

  if (segments.length === 2 && req.method === 'GET') {
    const { rows } = await getPool().query<TransactionRow>(
      `${TX_SELECT} WHERE ft.id = $1 AND fa.user_id = $2`,
      [transactionId, userId],
    )
    if (!rows[0]) {
      throw new ApiHttpError(404, 'Transaction not found.')
    }
    sendJson(res, 200, toTransactionDto(rows[0]))
    return true
  }

  if (segments.length === 3 && segments[2] === 'category' && req.method === 'PATCH') {
    const body = await readJsonBody<{ categoryId?: number; version?: number }>(
      req,
    )
    const categoryId = parsePositiveInt(
      body.categoryId !== undefined ? String(body.categoryId) : undefined,
      'categoryId',
    )
    const version = Number(body.version)
    if (!Number.isInteger(version) || version < 0) {
      throw new ApiHttpError(400, 'Valid version is required.')
    }

    const updated = await withTransaction(async (client) => {
      const catCheck = await client.query(
        'SELECT id FROM category WHERE id = $1',
        [categoryId],
      )
      if (catCheck.rows.length === 0) {
        throw new ApiHttpError(404, 'Selected category does not exist.')
      }

      const existing = await client.query<{
        version: string
        transaction_type: string
        tx_date: string
      }>(
        `SELECT ft.version, ft.transaction_type,
                TO_CHAR(ft.transaction_date, 'YYYY-MM-DD') AS tx_date
         FROM financial_transaction ft
         JOIN financial_account fa ON fa.id = ft.account_id
         WHERE ft.id = $1 AND fa.user_id = $2
         FOR UPDATE OF ft`,
        [transactionId, userId],
      )

      if (!existing.rows[0]) {
        throw new ApiHttpError(404, 'Transaction not found.')
      }
      if (Number(existing.rows[0].version) !== version) {
        throw new ApiHttpError(
          409,
          'Transaction was updated concurrently. Refresh and try again.',
        )
      }

      await client.query(
        `UPDATE financial_transaction
         SET category_id = $1,
             manual_category_override = TRUE,
             processing_status = 'PROCESSED',
             version = version + 1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [categoryId, transactionId],
      )

      if (existing.rows[0].transaction_type === 'EXPENSE') {
        await evaluateBudgetThreshold(
          client,
          userId,
          categoryId,
          existing.rows[0].tx_date,
          transactionId,
        )
      }

      const { rows } = await client.query<TransactionRow>(
        `${TX_SELECT} WHERE ft.id = $1`,
        [transactionId],
      )
      return rows[0]
    })

    sendJson(res, 200, toTransactionDto(updated))
    return true
  }

  return false
}
