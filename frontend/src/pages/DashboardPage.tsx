import {
  AlertCircle,
  ArrowRight,
  CircleDollarSign,
  FileUp,
  Gauge,
  Landmark,
  LoaderCircle,
  Plus,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  WalletCards,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import {
  Button,
  ButtonLink,
  EmptyState,
  GlassCard,
  SpendingBarChart,
  StatCard,
  StatusBadge,
  type StatCardTone,
  type StatusTone,
} from '../components/ui'
import { accountApi } from '../services/accountApi'
import { ApiError } from '../services/apiClient'
import { summaryApi } from '../services/summaryApi'
import { transactionApi } from '../services/transactionApi'
import type { FinancialAccount } from '../types/account'
import type { MonthlyBudgetUsage } from '../types/budget'
import type {
  MonthlyAccountSpending,
  MonthlyCashFlow,
  MonthlyCategorySpending,
} from '../types/summary'
import type { FinancialTransaction } from '../types/transaction'

interface DashboardData {
  accounts: FinancialAccount[]
  transactions: FinancialTransaction[]
  cashFlow: MonthlyCashFlow
  categorySpending: MonthlyCategorySpending
  accountSpending: MonthlyAccountSpending
  budgetUsage: MonthlyBudgetUsage
}

interface SummaryCard {
  label: string
  value: string
  helperText: string
  icon: LucideIcon
  tone: StatCardTone
}

const ACCOUNT_PAGE_SIZE = 100
const RECENT_TRANSACTION_COUNT = 5

function getCurrentMonth() {
  const currentDate = new Date()
  const month = String(currentDate.getMonth() + 1).padStart(2, '0')

  return `${currentDate.getFullYear()}-${month}`
}

function formatCurrency(value: number, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
  }).format(Number(value))
}

function formatMonth(value: string) {
  const [year, month] = value.split('-').map(Number)

  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, 1))
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${value}T00:00:00`))
}

function formatAccountType(value: string) {
  return value
    .split('_')
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(' ')
}

function formatBudgetStatus(value: string) {
  return value
    .split('_')
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(' ')
}

function getErrorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : 'The dashboard could not be loaded.'
}

function getTransactionLabel(transaction: FinancialTransaction) {
  return (
    transaction.merchant ||
    transaction.description ||
    (transaction.transactionType === 'INCOME' ? 'Income' : 'Expense')
  )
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
    ...remainingPages.flatMap((page) => page.content),
  ]
}

function DashboardPage() {
  const { user } = useAuth()
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth)
  const [reloadKey, setReloadKey] = useState(0)
  const [dashboardData, setDashboardData] =
    useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    Promise.all([
      getAllAccounts(),
      transactionApi.getTransactions({
        page: 0,
        size: RECENT_TRANSACTION_COUNT,
      }),
      summaryApi.getCashFlow(selectedMonth),
      summaryApi.getSpendingByCategory(selectedMonth),
      summaryApi.getSpendingByAccount(selectedMonth),
      summaryApi.getBudgetUsage(selectedMonth),
    ])
      .then(
        ([
          accounts,
          transactionPage,
          cashFlow,
          categorySpending,
          accountSpending,
          budgetUsage,
        ]) => {
          if (!active) {
            return
          }

          setDashboardData({
            accounts,
            transactions: transactionPage.content,
            cashFlow,
            categorySpending,
            accountSpending,
            budgetUsage,
          })
          setLoadError(null)
        },
      )
      .catch((error: unknown) => {
        if (active) {
          setLoadError(getErrorMessage(error))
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
  }, [selectedMonth, reloadKey])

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
            <p className="eyebrow">Overview</p>
            <h1>Welcome back, {user?.username}</h1>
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
            <p className="eyebrow">Overview</p>
            <h1>Welcome back, {user?.username}</h1>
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
    categorySpending,
    accountSpending,
    budgetUsage,
  } = dashboardData

  const activeAccounts = accounts.filter(
    (account) => account.status === 'ACTIVE',
  )

  const totalBalance = activeAccounts.reduce(
    (total, account) => total + Number(account.currentBalance),
    0,
  )

  const budgetsNeedingAttention = budgetUsage.budgets.filter(
    (budget) => budget.status !== 'ON_TRACK',
  ).length

  const currency = cashFlow.currency

  const orderedBudgets = [...budgetUsage.budgets].sort(
    (first, second) =>
      Number(second.usagePercentage) - Number(first.usagePercentage),
  )

  const summaryCards: SummaryCard[] = [
    {
      label: 'Total balance',
      value: formatCurrency(totalBalance, currency),
      helperText: `Across ${activeAccounts.length} active account${activeAccounts.length === 1 ? '' : 's'}`,
      icon: CircleDollarSign,
      tone: 'blue',
    },
    {
      label: 'Monthly income',
      value: formatCurrency(cashFlow.income, currency),
      helperText: `Processed during ${formatMonth(selectedMonth)}`,
      icon: TrendingUp,
      tone: 'green',
    },
    {
      label: 'Monthly expenses',
      value: formatCurrency(cashFlow.expenses, currency),
      helperText: `Net cash flow ${formatCurrency(cashFlow.netCashFlow, currency)}`,
      icon: TrendingDown,
      tone: 'red',
    },
    {
      label: 'Active budgets',
      value: String(budgetUsage.budgets.length),
      helperText:
        budgetsNeedingAttention === 0
          ? 'All budgets are on track'
          : `${budgetsNeedingAttention} need attention`,
      icon: Gauge,
      tone: 'purple',
    },
  ]

  return (
    <div className="dashboard-page">
      <header className="page-heading dashboard-heading">
        <div>
          <p className="eyebrow">Overview</p>
          <h1>Welcome back, {user?.username}</h1>
          <p className="page-heading__description">
            Monitor your accounts, recent activity, and monthly spending.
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

          <ButtonLink icon={<FileUp size={18} />} to="/imports" variant="secondary">
            Import CSV
          </ButtonLink>

          <ButtonLink icon={<Plus size={18} />} to="/transactions" variant="primary">
            Add transaction
          </ButtonLink>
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

      <section className="summary-grid" aria-label="Financial summary">
        {summaryCards.map(({ label, value, helperText, icon, tone }, index) => (
          <StatCard
            helperText={helperText}
            hero={index === 0}
            icon={icon}
            key={label}
            label={label}
            tone={tone}
            value={value}
          />
        ))}
      </section>

      <div className="dashboard-grid">
        <GlassCard
          headerAction={
            <Link className="text-link" to="/accounts">
              View accounts
              <ArrowRight size={17} />
            </Link>
          }
          subtitle="Current balances across active accounts."
          title="Your accounts"
        >
          {activeAccounts.length === 0 ? (
            <EmptyState
              action={
                <ButtonLink to="/accounts" variant="secondary">
                  Manage accounts
                </ButtonLink>
              }
              description="Create an account to begin tracking your finances."
              icon={<Landmark size={27} />}
              title="No active accounts"
            />
          ) : (
            <div className="dashboard-list">
              {activeAccounts.slice(0, 5).map((account) => (
                <div className="dashboard-list-row" key={account.id}>
                  <span className="dashboard-row-icon">
                    <WalletCards size={19} />
                  </span>

                  <div className="dashboard-row-copy">
                    <strong>{account.name}</strong>
                    <span>{formatAccountType(account.accountType)}</span>
                  </div>

                  <strong className="dashboard-row-value">
                    {formatCurrency(account.currentBalance, account.currency)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard
          headerAction={
            <Link className="text-link" to="/transactions">
              View all
              <ArrowRight size={17} />
            </Link>
          }
          subtitle="Your latest financial activity."
          title="Recent transactions"
        >
          {transactions.length === 0 ? (
            <EmptyState
              action={
                <ButtonLink to="/transactions" variant="secondary">
                  Add transaction
                </ButtonLink>
              }
              description="Create or import a transaction to see activity here."
              icon={<ReceiptText size={27} />}
              title="No transactions yet"
            />
          ) : (
            <div className="dashboard-list">
              {transactions.map((transaction) => (
                <div className="dashboard-list-row" key={transaction.id}>
                  <span
                    className={`dashboard-row-icon dashboard-row-icon--${transaction.transactionType.toLowerCase()}`}
                  >
                    {transaction.transactionType === 'INCOME' ? (
                      <TrendingUp size={19} />
                    ) : (
                      <TrendingDown size={19} />
                    )}
                  </span>

                  <div className="dashboard-row-copy">
                    <strong>{getTransactionLabel(transaction)}</strong>
                    <span>
                      {transaction.categoryName || 'Uncategorized'} ·{' '}
                      {formatDate(transaction.transactionDate)}
                    </span>
                  </div>

                  <div className="dashboard-transaction-value">
                    <strong
                      className={
                        transaction.transactionType === 'INCOME'
                          ? 'dashboard-money--income'
                          : 'dashboard-money--expense'
                      }
                    >
                      {transaction.transactionType === 'INCOME' ? '+' : '-'}
                      {formatCurrency(transaction.amount, currency)}
                    </strong>
                    <span>{transaction.processingStatus}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard
          className="dashboard-card--wide"
          headerAction={
            <Link className="text-link" to="/transactions">
              Explore transactions
              <ArrowRight size={17} />
            </Link>
          }
          subtitle={`How processed expenses were distributed during ${formatMonth(selectedMonth)}.`}
          title="Monthly spending"
        >
          <div className="dashboard-spending-grid">
            <SpendingBarChart
              emptyMessage="No processed expenses for this month."
              formatAmount={(amount) =>
                formatCurrency(amount, categorySpending.currency)
              }
              items={categorySpending.categories.slice(0, 5).map((item) => ({
                id: item.categoryId,
                label: item.categoryName,
                amount: Number(item.spentAmount),
              }))}
              title="By category"
              totalFormatted={formatCurrency(
                categorySpending.totalExpenses,
                categorySpending.currency,
              )}
            />

            <SpendingBarChart
              emptyMessage="No processed account spending for this month."
              formatAmount={(amount) =>
                formatCurrency(amount, accountSpending.currency)
              }
              items={accountSpending.accounts.slice(0, 5).map((item) => ({
                id: item.accountId,
                label: item.accountName,
                amount: Number(item.spentAmount),
              }))}
              title="By account"
              totalFormatted={formatCurrency(
                accountSpending.totalExpenses,
                accountSpending.currency,
              )}
            />
          </div>
        </GlassCard>

        <GlassCard
          className="dashboard-card--wide"
          headerAction={
            <Link className="text-link" to="/budgets">
              Manage budgets
              <ArrowRight size={17} />
            </Link>
          }
          subtitle={`Current budget usage for ${formatMonth(selectedMonth)}.`}
          title="Budget health"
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
            <div className="dashboard-budget-list">
              {orderedBudgets.slice(0, 6).map((budget) => (
                <div className="dashboard-budget-row" key={budget.budgetId}>
                  <div className="dashboard-budget-heading">
                    <div>
                      <strong>{budget.categoryName}</strong>
                      <span>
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
                        width: `${getProgressWidth(
                          budget.usagePercentage,
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="dashboard-budget-details">
                    <span>
                      {Number(budget.usagePercentage).toFixed(2)}% used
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