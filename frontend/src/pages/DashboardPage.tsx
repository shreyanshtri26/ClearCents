import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileUp,
  Gauge,
  LoaderCircle,
  PiggyBank,
  Plus,
  ReceiptText,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { ClearCentsLogo } from '../components/brand/ClearCentsLogo'
import {
  CashFlowChart,
  type CashFlowSeriesPoint,
} from '../components/charts/CashFlowChart'
import { CategoryDonutChart } from '../components/charts/CategoryDonutChart'
import { useAppShell } from '../components/layout/useAppShell'
import {
  Button,
  ButtonLink,
  DataTable,
  EmptyState,
  GlassCard,
  StatCard,
  StatusBadge,
  type DataTableColumn,
  type StatusTone,
} from '../components/ui'
import { accountApi } from '../services/accountApi'
import { summaryApi } from '../services/summaryApi'
import { transactionApi } from '../services/transactionApi'
import type { FinancialAccount } from '../types/account'
import type { MonthlyBudgetUsage } from '../types/budget'
import type {
  MonthlyCashFlow,
  MonthlyCategorySpending,
} from '../types/summary'
import type {
  FinancialTransaction,
  ProcessingStatus,
} from '../types/transaction'
import { formatApiErrorMessage, formatCurrency } from '../utils/formatters'
import { getCurrencyIcon } from '../utils/currencyIcon'
import { getGuestDashboardData } from '../utils/guestSample'

interface DashboardData {
  accounts: FinancialAccount[]
  transactions: FinancialTransaction[]
  cashFlow: MonthlyCashFlow
  previousCashFlow: MonthlyCashFlow | null
  cashFlowSeries: CashFlowSeriesPoint[]
  categorySpending: MonthlyCategorySpending
  budgetUsage: MonthlyBudgetUsage
}

const ACCOUNT_PAGE_SIZE = 100
const RECENT_TRANSACTION_COUNT = 6

function getCurrentMonth() {
  const currentDate = new Date()
  const month = String(currentDate.getMonth() + 1).padStart(2, '0')

  return `${currentDate.getFullYear()}-${month}`
}

function getTrailingMonths(selectedMonth: string, count: number): string[] {
  const [year, month] = selectedMonth.split('-').map(Number)
  const months: string[] = []

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(year, month - 1 - offset, 1)
    const formattedMonth = String(date.getMonth() + 1).padStart(2, '0')
    months.push(`${date.getFullYear()}-${formattedMonth}`)
  }

  return months
}

function formatMonth(value: string) {
  const [year, month] = value.split('-').map(Number)

  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, 1))
}

function formatShortMonth(value: string) {
  const [year, month] = value.split('-').map(Number)

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
  }).format(new Date(year, month - 1, 1))
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${value}T00:00:00`))
}

function formatBudgetStatus(value: string) {
  return value
    .split('_')
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(' ')
}

function getBudgetStatusTone(status: string): StatusTone {
  if (status === 'ON_TRACK') {
    return 'success'
  }

  if (status === 'WARNING') {
    return 'warning'
  }

  return 'danger'
}

function getProcessingStatusTone(status: ProcessingStatus): StatusTone {
  if (status === 'PROCESSED') {
    return 'success'
  }

  if (status === 'PENDING') {
    return 'warning'
  }

  return 'danger'
}

function getTransactionLabel(transaction: FinancialTransaction) {
  return (
    transaction.merchant ||
    transaction.description ||
    (transaction.transactionType === 'INCOME' ? 'Income' : 'Expense')
  )
}

function getProgressWidth(value: number) {
  return Math.min(Math.max(Number(value), 0), 100)
}

async function getAllAccounts() {
  const firstPage = await accountApi.getAccounts(0, ACCOUNT_PAGE_SIZE)

  if (firstPage.totalPages <= 1) {
    return firstPage.content
  }

  const remainingPages = await Promise.all(
    Array.from(
      { length: firstPage.totalPages - 1 },
      (_, index) => accountApi.getAccounts(index + 1, ACCOUNT_PAGE_SIZE),
    ),
  )

  return [
    ...firstPage.content,
    ...remainingPages.flatMap((page: { content: FinancialAccount[] }) => page.content),
  ]
}

function DashboardPage() {
  const { user } = useAuth()
  const { transactionVersion, openQuickAddTransaction } = useAppShell()
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth)
  const [reloadKey, setReloadKey] = useState(0)
  const [fetchedData, setDashboardData] = useState<DashboardData | null>(null)
  const guestData = useMemo(
    () =>
      user
        ? null
        : getGuestDashboardData(selectedMonth, getTrailingMonths(selectedMonth, 6)),
    [user, selectedMonth],
  )
  const dashboardData = guestData ?? fetchedData
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const trailingMonths = getTrailingMonths(selectedMonth, 6)

    if (!user) {
      return
    }

    Promise.all([
      getAllAccounts(),
      transactionApi.getTransactions({
        page: 0,
        size: RECENT_TRANSACTION_COUNT,
      }),
      Promise.all(
        trailingMonths.map((month) => summaryApi.getCashFlow(month)),
      ),
      summaryApi.getSpendingByCategory(selectedMonth),
      summaryApi.getBudgetUsage(selectedMonth),
    ])
      .then(
        ([
          accounts,
          transactionPage,
          cashFlowResults,
          categorySpending,
          budgetUsage,
        ]) => {
          if (!active) {
            return
          }

          const currentCashFlow = cashFlowResults[cashFlowResults.length - 1]
          const previousCashFlow =
            cashFlowResults.length > 1
              ? cashFlowResults[cashFlowResults.length - 2]
              : null

          const cashFlowSeries: CashFlowSeriesPoint[] = cashFlowResults.map(
            (entry: MonthlyCashFlow, index: number) => {
              const monthKey = trailingMonths[index]
              return {
                month: monthKey,
                label: formatShortMonth(monthKey),
                income: Number(entry.income),
                expenses: Number(entry.expenses),
                netCashFlow: Number(entry.netCashFlow),
              }
            },
          )

          setDashboardData({
            accounts,
            transactions: transactionPage.content,
            cashFlow: currentCashFlow,
            previousCashFlow,
            cashFlowSeries,
            categorySpending,
            budgetUsage,
          })
          setLoadError(null)
        },
      )
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            formatApiErrorMessage(error, 'The dashboard could not be loaded.'),
          )
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [selectedMonth, reloadKey, transactionVersion, user])

  function handleMonthChange(event: ChangeEvent<HTMLInputElement>) {
    setSelectedMonth(event.target.value)
    setLoading(true)
    setLoadError(null)
  }

  function retryLoading() {
    setLoading(true)
    setLoadError(null)
    setReloadKey((currentKey) => currentKey + 1)
  }

  if (loading && !dashboardData) {
    return (
      <div className="dashboard-page">
        <header className="page-heading">
          <div>
            <p className="eyebrow">Executive overview</p>
            <h1>Welcome back, {user?.username ?? 'guest'}</h1>
            <p className="page-heading__description">
              Loading your latest financial overview.
            </p>
          </div>
        </header>

        <GlassCard className="dashboard-feedback">
          <LoaderCircle className="dashboard-spinner" size={30} />
          <h2>Loading dashboard</h2>
          <p>Your accounts, transactions, and summaries are being retrieved.</p>
        </GlassCard>
      </div>
    )
  }

  if (loadError && !dashboardData) {
    return (
      <div className="dashboard-page">
        <header className="page-heading">
          <div>
            <p className="eyebrow">Executive overview</p>
            <h1>Welcome back, {user?.username ?? 'guest'}</h1>
            <p className="page-heading__description">
              Your financial overview is temporarily unavailable.
            </p>
          </div>
        </header>

        <GlassCard className="dashboard-feedback">
          <AlertCircle size={30} />
          <h2>Dashboard could not be loaded</h2>
          <p>{loadError}</p>
          <Button onClick={retryLoading} variant="primary">
            Try again
          </Button>
        </GlassCard>
      </div>
    )
  }

  if (!dashboardData) {
    return null
  }

  const {
    accounts,
    transactions,
    cashFlow,
    previousCashFlow,
    cashFlowSeries,
    categorySpending,
    budgetUsage,
  } = dashboardData

  const activeAccounts = accounts.filter(
    (account) => account.status === 'ACTIVE',
  )

  const totalBalance = activeAccounts.reduce(
    (total, account) => total + Number(account.currentBalance),
    0,
  )

  const currency = cashFlow.currency
  const income = Number(cashFlow.income)
  const expenses = Number(cashFlow.expenses)
  const netCashFlow = Number(cashFlow.netCashFlow)
  const savingsRate = income > 0 ? Math.max((netCashFlow / income) * 100, 0) : 0

  const previousIncome = Number(previousCashFlow?.income ?? 0)
  const incomeDelta =
    previousIncome > 0
      ? ((income - previousIncome) / previousIncome) * 100
      : null

  const totalBudgeted = budgetUsage.budgets.reduce(
    (total, budget) => total + Number(budget.budgetAmount),
    0,
  )
  const totalBudgetSpent = budgetUsage.budgets.reduce(
    (total, budget) => total + Number(budget.spentAmount),
    0,
  )
  const budgetUtilization =
    totalBudgeted > 0 ? (totalBudgetSpent / totalBudgeted) * 100 : null

  const budgetsNeedingAttention = budgetUsage.budgets.filter(
    (budget) => budget.status !== 'ON_TRACK',
  ).length

  const orderedBudgets = [...budgetUsage.budgets].sort(
    (first, second) =>
      Number(second.usagePercentage) - Number(first.usagePercentage),
  )

  const recentTransactionColumns: DataTableColumn<FinancialTransaction>[] = [
    {
      key: 'date',
      header: 'Date',
      render: (transaction) => (
        <span className="whitespace-nowrap text-xs text-[var(--color-muted)]">
          {formatDate(transaction.transactionDate)}
        </span>
      ),
    },
    {
      key: 'merchant',
      header: 'Merchant / Description',
      render: (transaction) => (
        <div className="min-w-0">
          <strong className="block truncate text-sm font-semibold text-[var(--color-heading)]">
            {getTransactionLabel(transaction)}
          </strong>
          <span className="text-xs text-[var(--color-muted)]">
            {transaction.accountName}
          </span>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (transaction) => (
        <StatusBadge tone={transaction.categoryName ? 'info' : 'neutral'}>
          {transaction.categoryName || 'Uncategorized'}
        </StatusBadge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (transaction) => (
        <StatusBadge
          icon={
            transaction.processingStatus === 'PROCESSED' ? (
              <CheckCircle2 size={12} />
            ) : undefined
          }
          pulse={transaction.processingStatus === 'PENDING'}
          tone={getProcessingStatusTone(transaction.processingStatus)}
        >
          {transaction.processingStatus}
        </StatusBadge>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (transaction) => (
        <strong
          className={`tabular-nums text-sm font-semibold ${
            transaction.transactionType === 'INCOME'
              ? 'dashboard-money--income'
              : 'dashboard-money--expense'
          }`}
        >
          {formatCurrency(transaction.amount, currency, {
            signedType: transaction.transactionType,
          })}
        </strong>
      ),
    },
  ]

  return (
    <div className="dashboard-page">
      <header className="page-heading dashboard-heading">
        <div>
          <p className="eyebrow">Executive overview</p>
          <h1>Welcome back, {user?.username ?? 'guest'}</h1>
          <p className="page-heading__description">
            Monitor net balances, cash flow velocity, and category budgets for{' '}
            {formatMonth(selectedMonth)}.
          </p>
        </div>

        <div className="page-actions dashboard-actions">
          <label className="dashboard-month-field">
            <span>Summary month</span>
            <input
              aria-label="Summary month"
              onChange={handleMonthChange}
              type="month"
              value={selectedMonth}
            />
          </label>

          <ButtonLink
            icon={<FileUp size={18} />}
            to="/imports"
            variant="secondary"
          >
            Import CSV
          </ButtonLink>

          <Button
            icon={<Plus size={18} />}
            onClick={openQuickAddTransaction}
            variant="primary"
          >
            Add transaction
          </Button>
        </div>
      </header>

      {loadError && (
        <div className="dashboard-inline-error" role="alert">
          <AlertCircle size={18} />
          <span>{loadError}</span>
          <button onClick={retryLoading} type="button">
            Retry
          </button>
        </div>
      )}

      {/* 1. Top KPI Strip (4 Cards) */}
      <section className="summary-grid" aria-label="Financial summary">
        <StatCard
          helperText={`Across ${activeAccounts.length} active account${activeAccounts.length === 1 ? '' : 's'}`}
          hero
          icon={getCurrencyIcon(currency)}
          label="Total net balance"
          tone="blue"
          value={formatCurrency(totalBalance, currency)}
          watermark={<ClearCentsLogo showWordmark={false} size={96} />}
        />

        <StatCard
          badge={
            incomeDelta !== null ? (
              <span
                className={`dashboard-trend-pill ${
                  incomeDelta >= 0
                    ? 'dashboard-trend-pill--up'
                    : 'dashboard-trend-pill--down'
                }`}
              >
                {incomeDelta >= 0 ? '+' : ''}
                {incomeDelta.toFixed(1)}% MoM
              </span>
            ) : undefined
          }
          helperText={`Processed during ${formatMonth(selectedMonth)}`}
          icon={TrendingUp}
          label="Monthly income"
          tone="green"
          value={formatCurrency(income, currency)}
        />

        <StatCard
          helperText={
            budgetUtilization !== null
              ? `${budgetUtilization.toFixed(0)}% of budgeted limits used`
              : `${budgetsNeedingAttention} budget alert${budgetsNeedingAttention === 1 ? '' : 's'}`
          }
          icon={TrendingDown}
          label="Monthly expenses"
          tone="red"
          value={formatCurrency(expenses, currency)}
        />

        <StatCard
          helperText={
            income > 0
              ? `${savingsRate.toFixed(1)}% savings rate this month`
              : 'Record income to track savings rate'
          }
          icon={PiggyBank}
          label="Net cash flow"
          progressRingPercentage={savingsRate}
          tone="purple"
          value={formatCurrency(netCashFlow, currency)}
        />
      </section>

      {/* 2. Analytics Grid (65% / 35% Split) */}
      <div className="dashboard-grid dashboard-grid--split mb-5">
        <GlassCard
          headerAction={
            <Link className="text-link" to="/transactions">
              Explore ledger
              <ArrowRight size={17} />
            </Link>
          }
          subtitle="Six-month income versus expense cash flow velocity."
          title="Cash flow overview"
        >
          <CashFlowChart currency={currency} data={cashFlowSeries} />
        </GlassCard>

        <GlassCard
          headerAction={
            <span className="text-xs font-semibold tabular-nums text-[var(--color-heading)]">
              {formatCurrency(
                categorySpending.totalExpenses,
                categorySpending.currency,
              )}
            </span>
          }
          subtitle={`Expense distribution for ${formatMonth(selectedMonth)}.`}
          title="Category breakdown"
        >
          <CategoryDonutChart
            categories={categorySpending.categories}
            currency={categorySpending.currency}
            totalExpenses={Number(categorySpending.totalExpenses)}
          />
        </GlassCard>
      </div>

      {/* 3. Operational Grid (65% / 35% Split) */}
      <div className="dashboard-grid dashboard-grid--split">
        <GlassCard
          headerAction={
            <Link className="text-link" to="/transactions">
              View all
              <ArrowRight size={17} />
            </Link>
          }
          subtitle="Latest transactions and asynchronous categorization state."
          title="Recent transactions"
        >
          {transactions.length === 0 ? (
            <EmptyState
              action={
                <Button onClick={openQuickAddTransaction} variant="secondary">
                  Add transaction
                </Button>
              }
              description="Create or import a transaction to see activity here."
              icon={<ReceiptText size={27} />}
              title="No transactions yet"
            />
          ) : (
            <DataTable<FinancialTransaction>
              caption="Recent transactions"
              columns={recentTransactionColumns}
              rowKey={(transaction) => transaction.id}
              rows={transactions}
            />
          )}
        </GlassCard>

        <GlassCard
          headerAction={
            <Link className="text-link" to="/budgets">
              Manage budgets
              <ArrowRight size={17} />
            </Link>
          }
          subtitle={`Threshold utilization for ${formatMonth(selectedMonth)}.`}
          title="Active budgets & alerts"
        >
          {orderedBudgets.length === 0 ? (
            <EmptyState
              action={
                <ButtonLink to="/budgets" variant="secondary">
                  Create budget
                </ButtonLink>
              }
              className="dashboard-budget-empty"
              description="Create a monthly budget to monitor category spending."
              icon={<Gauge size={27} />}
              title="No budgets for this month"
            />
          ) : (
            <div className="grid gap-4 p-5">
              {orderedBudgets.slice(0, 5).map((budget) => (
                <div
                  className="border-b border-white/10 pb-4 last:border-b-0 last:pb-0"
                  key={budget.budgetId}
                >
                  <div className="dashboard-budget-heading">
                    <div>
                      <strong>{budget.categoryName}</strong>
                      <span className="tabular-nums">
                        {formatCurrency(
                          budget.spentAmount,
                          budgetUsage.currency,
                        )}{' '}
                        of{' '}
                        {formatCurrency(
                          budget.budgetAmount,
                          budgetUsage.currency,
                        )}
                      </span>
                    </div>

                    <StatusBadge tone={getBudgetStatusTone(budget.status)}>
                      {formatBudgetStatus(budget.status)}
                    </StatusBadge>
                  </div>

                  <div className="dashboard-budget-track">
                    <span
                      className={`dashboard-budget-progress dashboard-budget-progress--${budget.status.toLowerCase()}`}
                      style={{
                        width: `${getProgressWidth(budget.usagePercentage)}%`,
                      }}
                    />
                  </div>

                  <div className="dashboard-budget-details tabular-nums">
                    <span>
                      {Number(budget.usagePercentage).toFixed(1)}% used
                    </span>
                    <span>
                      {formatCurrency(
                        budget.remainingAmount,
                        budgetUsage.currency,
                      )}{' '}
                      remaining
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  )
}

export default DashboardPage
