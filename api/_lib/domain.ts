import type { PoolClient } from 'pg'
import { ApiHttpError } from './http.js'

export const SUPPORTED_CURRENCIES = new Set([
  'USD',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'INR',
])

export const ACCOUNT_TYPES = new Set([
  'CHECKING',
  'SAVINGS',
  'CREDIT_CARD',
  'CASH',
  'INVESTMENT',
])

export const TRANSACTION_TYPES = new Set(['INCOME', 'EXPENSE'])

const CURRENCY_LOCALES: Record<string, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'en-IE',
  GBP: 'en-GB',
  CAD: 'en-CA',
  AUD: 'en-AU',
}

export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat(CURRENCY_LOCALES[currency] ?? 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

/**
 * Validates and converts `YYYY-MM` or `YYYY-MM-DD` strings into `YYYY-MM-01`
 * to match Postgres `budget_month` constraint (`EXTRACT(DAY FROM budget_month) = 1`).
 */
export function parseMonthFirstDay(raw: string | undefined, field = 'budgetMonth'): string {
  if (!raw || typeof raw !== 'string') {
    throw new ApiHttpError(400, `${field} is required.`, {
      [field]: 'Month is required in YYYY-MM format.',
    })
  }
  const match = raw.trim().match(/^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/)
  if (!match) {
    throw new ApiHttpError(400, `Invalid ${field} format.`, {
      [field]: 'Expected YYYY-MM format.',
    })
  }
  return `${match[1]}-${match[2]}-01`
}

export function parseIsoDate(raw: unknown, field: string): string {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    throw new ApiHttpError(400, `Invalid ${field}.`, {
      [field]: 'Date must use YYYY-MM-DD format.',
    })
  }
  const date = new Date(`${raw.trim()}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw.trim()) {
    throw new ApiHttpError(400, `Invalid calendar date for ${field}.`, {
      [field]: 'Invalid calendar date.',
    })
  }
  return raw.trim()
}

export function parseMoneyAmount(raw: unknown, field: string, allowZero = false): number {
  const num = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(num)) {
    throw new ApiHttpError(400, `Invalid ${field}.`, {
      [field]: 'Must be a valid monetary amount.',
    })
  }
  if (allowZero ? num < 0 : num <= 0) {
    throw new ApiHttpError(400, `Invalid ${field}.`, {
      [field]: allowZero
        ? 'Amount cannot be negative.'
        : 'Amount must be greater than zero.',
    })
  }
  return Number(num.toFixed(2))
}

export async function matchCategoryId(
  client: PoolClient,
  merchant: string | null,
  description: string | null,
  transactionType: string,
): Promise<number | null> {
  const { rows: rules } = await client.query<{
    merchant_pattern: string
    category_id: string
  }>(
    `SELECT merchant_pattern, category_id
     FROM categorization_rule
     WHERE active = TRUE
     ORDER BY priority ASC, id ASC`,
  )

  const haystack = `${merchant ?? ''} ${description ?? ''}`.trim().toUpperCase()
  for (const rule of rules) {
    if (haystack.includes(rule.merchant_pattern.toUpperCase())) {
      return Number(rule.category_id)
    }
  }

  const fallbackName = transactionType === 'INCOME' ? 'Income' : 'Other'
  const { rows: fallbackRows } = await client.query<{ id: string }>(
    'SELECT id FROM category WHERE LOWER(name) = LOWER($1) LIMIT 1',
    [fallbackName],
  )
  return fallbackRows[0] ? Number(fallbackRows[0].id) : null
}

/**
 * Evaluates monthly budget usage for `(userId, categoryId, month)` inside an
 * active ACID transaction and emits idempotent WARNING / EXCEEDED alerts.
 */
export async function evaluateBudgetThreshold(
  client: PoolClient,
  userId: number,
  categoryId: number | null,
  transactionDate: string,
  transactionId: number,
): Promise<void> {
  if (!categoryId) return
  const budgetMonth = `${transactionDate.slice(0, 7)}-01`

  const { rows: budgetRows } = await client.query<{
    id: string
    category_name: string
    amount: string
    warning_threshold_percentage: number
    currency: string
  }>(
    `SELECT b.id, c.name AS category_name, b.amount, b.warning_threshold_percentage, u.currency
     FROM budget b
     JOIN category c ON c.id = b.category_id
     JOIN clearcents_user u ON u.id = b.user_id
     WHERE b.user_id = $1 AND b.category_id = $2 AND b.budget_month = $3::date`,
    [userId, categoryId, budgetMonth],
  )

  if (budgetRows.length === 0) return
  const budget = budgetRows[0]
  const budgetAmount = Number(budget.amount)
  if (budgetAmount <= 0) return

  const { rows: spendRows } = await client.query<{ spent: string }>(
    `SELECT COALESCE(SUM(ft.amount), 0)::text AS spent
     FROM financial_transaction ft
     JOIN financial_account fa ON fa.id = ft.account_id
     WHERE fa.user_id = $1
       AND ft.category_id = $2
       AND ft.transaction_type = 'EXPENSE'
       AND ft.processing_status = 'PROCESSED'
       AND ft.transaction_date >= $3::date
       AND ft.transaction_date < ($3::date + INTERVAL '1 month')`,
    [userId, categoryId, budgetMonth],
  )

  const spentAmount = Number(spendRows[0]?.spent ?? 0)
  const usagePct = (spentAmount / budgetAmount) * 100

  let alertType: 'WARNING' | 'EXCEEDED' | null = null
  let message = ''
  if (usagePct >= 100) {
    alertType = 'EXCEEDED'
    message = `${budget.category_name} spending exceeded your monthly limit at ${formatMoney(spentAmount, budget.currency)} of ${formatMoney(budgetAmount, budget.currency)}.`
  } else if (usagePct >= budget.warning_threshold_percentage) {
    alertType = 'WARNING'
    message = `${budget.category_name} spending has reached ${usagePct.toFixed(1)}% of your monthly budget.`
  }

  if (!alertType) return

  await client.query(
    `INSERT INTO notification (
       user_id, budget_id, category_id, transaction_id, budget_month,
       notification_type, budget_amount, spent_amount, currency, message
     ) VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10)
     ON CONFLICT ON CONSTRAINT uq_notification_threshold DO NOTHING`,
    [
      userId,
      Number(budget.id),
      categoryId,
      transactionId,
      budgetMonth,
      alertType,
      budgetAmount,
      spentAmount,
      budget.currency,
      message,
    ],
  )
}
