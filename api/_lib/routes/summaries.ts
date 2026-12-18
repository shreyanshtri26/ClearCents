import type { VercelRequest, VercelResponse } from '@vercel/node'
import { requireAuthUser } from '../auth.js'
import { getPool } from '../db.js'
import { parseMonthFirstDay } from '../domain.js'
import { getQueryString, sendJson } from '../http.js'

async function getUserCurrency(userId: number): Promise<string> {
  const { rows } = await getPool().query<{ currency: string }>(
    'SELECT currency FROM clearcents_user WHERE id = $1',
    [userId],
  )
  return rows[0]?.currency ?? 'USD'
}

export async function handleSummaryRoutes(
  req: VercelRequest,
  res: VercelResponse,
  segments: string[],
): Promise<boolean> {
  if (segments[0] !== 'summaries' || segments.length !== 2 || req.method !== 'GET') {
    return false
  }

  const { userId } = requireAuthUser(req)
  const monthStart = parseMonthFirstDay(
    getQueryString(req.query, 'month'),
    'month',
  )
  const month = monthStart.slice(0, 7)
  const currency = await getUserCurrency(userId)
  const pool = getPool()

  if (segments[1] === 'cash-flow') {
    const { rows } = await pool.query<{ income: string; expenses: string }>(
      `SELECT
         COALESCE(SUM(CASE WHEN ft.transaction_type = 'INCOME' THEN ft.amount ELSE 0 END), 0)::text AS income,
         COALESCE(SUM(CASE WHEN ft.transaction_type = 'EXPENSE' THEN ft.amount ELSE 0 END), 0)::text AS expenses
       FROM financial_transaction ft
       JOIN financial_account fa ON fa.id = ft.account_id
       WHERE fa.user_id = $1
         AND ft.processing_status = 'PROCESSED'
         AND ft.transaction_date >= $2::date
         AND ft.transaction_date < ($2::date + INTERVAL '1 month')`,
      [userId, monthStart],
    )
    const income = Number(rows[0]?.income ?? 0)
    const expenses = Number(rows[0]?.expenses ?? 0)
    sendJson(res, 200, {
      month,
      income,
      expenses,
      netCashFlow: Number((income - expenses).toFixed(2)),
      currency,
    })
    return true
  }

  if (segments[1] === 'spending-by-category') {
    const { rows } = await pool.query<{
      category_id: string
      category_name: string
      spent_amount: string
    }>(
      `SELECT c.id AS category_id, c.name AS category_name,
              SUM(ft.amount)::text AS spent_amount
       FROM financial_transaction ft
       JOIN financial_account fa ON fa.id = ft.account_id
       JOIN category c ON c.id = ft.category_id
       WHERE fa.user_id = $1
         AND ft.transaction_type = 'EXPENSE'
         AND ft.processing_status = 'PROCESSED'
         AND ft.transaction_date >= $2::date
         AND ft.transaction_date < ($2::date + INTERVAL '1 month')
       GROUP BY c.id, c.name
       ORDER BY SUM(ft.amount) DESC`,
      [userId, monthStart],
    )

    const categories = rows.map((r) => ({
      categoryId: Number(r.category_id),
      categoryName: r.category_name,
      spentAmount: Number(r.spent_amount),
    }))
    const totalExpenses = Number(
      categories.reduce((acc, item) => acc + item.spentAmount, 0).toFixed(2),
    )

    sendJson(res, 200, { month, totalExpenses, currency, categories })
    return true
  }

  if (segments[1] === 'spending-by-account') {
    const { rows } = await pool.query<{
      account_id: string
      account_name: string
      spent_amount: string
    }>(
      `SELECT fa.id AS account_id, fa.account_name,
              SUM(ft.amount)::text AS spent_amount
       FROM financial_transaction ft
       JOIN financial_account fa ON fa.id = ft.account_id
       WHERE fa.user_id = $1
         AND ft.transaction_type = 'EXPENSE'
         AND ft.processing_status = 'PROCESSED'
         AND ft.transaction_date >= $2::date
         AND ft.transaction_date < ($2::date + INTERVAL '1 month')
       GROUP BY fa.id, fa.account_name
       ORDER BY SUM(ft.amount) DESC`,
      [userId, monthStart],
    )

    const accounts = rows.map((r) => ({
      accountId: Number(r.account_id),
      accountName: r.account_name,
      spentAmount: Number(r.spent_amount),
    }))
    const totalExpenses = Number(
      accounts.reduce((acc, item) => acc + item.spentAmount, 0).toFixed(2),
    )

    sendJson(res, 200, { month, totalExpenses, currency, accounts })
    return true
  }

  if (segments[1] === 'budget-usage') {
    const { rows } = await pool.query<{
      budget_id: string
      category_id: string
      category_name: string
      budget_amount: string
      warning_threshold_percentage: number
      spent_amount: string
    }>(
      `SELECT b.id AS budget_id, b.category_id, c.name AS category_name,
              b.amount AS budget_amount, b.warning_threshold_percentage,
              COALESCE((
                SELECT SUM(ft.amount)
                FROM financial_transaction ft
                JOIN financial_account fa ON fa.id = ft.account_id
                WHERE fa.user_id = b.user_id
                  AND ft.category_id = b.category_id
                  AND ft.transaction_type = 'EXPENSE'
                  AND ft.processing_status = 'PROCESSED'
                  AND ft.transaction_date >= b.budget_month
                  AND ft.transaction_date < (b.budget_month + INTERVAL '1 month')
              ), 0)::text AS spent_amount
       FROM budget b
       JOIN category c ON c.id = b.category_id
       WHERE b.user_id = $1 AND b.budget_month = $2::date
       ORDER BY c.name ASC`,
      [userId, monthStart],
    )

    const budgets = rows.map((r) => {
      const budgetAmount = Number(r.budget_amount)
      const spentAmount = Number(r.spent_amount)
      const remainingAmount = Number((budgetAmount - spentAmount).toFixed(2))
      const usagePercentage =
        budgetAmount > 0
          ? Number(((spentAmount / budgetAmount) * 100).toFixed(1))
          : 0
      let status: 'ON_TRACK' | 'WARNING' | 'EXCEEDED' = 'ON_TRACK'
      if (usagePercentage >= 100) {
        status = 'EXCEEDED'
      } else if (usagePercentage >= r.warning_threshold_percentage) {
        status = 'WARNING'
      }

      return {
        budgetId: Number(r.budget_id),
        categoryId: Number(r.category_id),
        categoryName: r.category_name,
        budgetAmount,
        warningThresholdPercentage: Number(r.warning_threshold_percentage),
        spentAmount,
        remainingAmount,
        usagePercentage,
        status,
      }
    })

    sendJson(res, 200, { month, currency, budgets })
    return true
  }

  return false
}
