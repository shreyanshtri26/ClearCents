// Static sample data shown (blurred) to signed-out visitors. Not real user data.
import type { FinancialAccount } from '../types/account'
import type { FinancialTransaction } from '../types/transaction'

const now = '2026-01-01T00:00:00Z'

const account = (id: number, name: string, balance: number): FinancialAccount => ({
  id, name, accountType: 'CHECKING', currency: 'INR', openingBalance: balance,
  currentBalance: balance, status: 'ACTIVE', version: 0, createdAt: now, updatedAt: now,
})

const tx = (
  id: number, merchant: string, amount: number, type: 'INCOME' | 'EXPENSE', category: string, daysAgo: number,
): FinancialTransaction => ({
  id, accountId: 1, accountName: 'Main Account', categoryId: id, categoryName: category,
  transactionType: type, amount, merchant, description: null,
  transactionDate: new Date(Date.now() - daysAgo * 864e5).toISOString().slice(0, 10),
  processingStatus: 'PROCESSED', source: 'MANUAL', manualCategoryOverride: false,
  version: 0, createdAt: now, updatedAt: now,
})

export function getGuestDashboardData(selectedMonth: string, months: string[]) {
  const label = (m: string) =>
    new Intl.DateTimeFormat(undefined, { month: 'short' }).format(
      new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1),
    )
  const income = [82000, 85000, 83000, 90000, 88000, 92000]
  const expenses = [51000, 56000, 49000, 61000, 54000, 58000]
  const series = months.map((month, i) => ({
    month, label: label(month),
    income: income[i % 6], expenses: expenses[i % 6], netCashFlow: income[i % 6] - expenses[i % 6],
  }))
  const flow = (i: number) => ({
    month: months[i], income: income[i], expenses: expenses[i],
    netCashFlow: income[i] - expenses[i], currency: 'INR' as const,
  })
  const budget = (id: number, name: string, amount: number, spent: number) => ({
    budgetId: id, categoryId: id, categoryName: name, budgetAmount: amount,
    warningThresholdPercentage: 80, spentAmount: spent, remainingAmount: amount - spent,
    usagePercentage: Math.round((spent / amount) * 100),
    status: (spent > amount ? 'EXCEEDED' : spent / amount > 0.8 ? 'WARNING' : 'ON_TRACK') as
      'EXCEEDED' | 'WARNING' | 'ON_TRACK',
  })
  return {
    accounts: [account(1, 'Main Account', 214500), account(2, 'Savings', 480000)],
    transactions: [
      tx(1, 'Salary', 92000, 'INCOME', 'Salary', 2),
      tx(2, 'Grocery Mart', 4200, 'EXPENSE', 'Groceries', 1),
      tx(3, 'Metro Card', 1500, 'EXPENSE', 'Transport', 3),
      tx(4, 'Streamly', 649, 'EXPENSE', 'Entertainment', 4),
      tx(5, 'Landlord', 24000, 'EXPENSE', 'Rent', 6),
      tx(6, 'Cafe Aroma', 820, 'EXPENSE', 'Dining', 7),
    ],
    cashFlow: flow(5),
    previousCashFlow: flow(4),
    cashFlowSeries: series,
    categorySpending: {
      month: selectedMonth, totalExpenses: 58000, currency: 'INR' as const,
      categories: [
        { categoryId: 1, categoryName: 'Rent', spentAmount: 24000 },
        { categoryId: 2, categoryName: 'Groceries', spentAmount: 12000 },
        { categoryId: 3, categoryName: 'Transport', spentAmount: 6500 },
        { categoryId: 4, categoryName: 'Dining', spentAmount: 9500 },
        { categoryId: 5, categoryName: 'Entertainment', spentAmount: 6000 },
      ],
    },
    budgetUsage: {
      month: selectedMonth, currency: 'INR',
      budgets: [
        budget(1, 'Rent', 24000, 24000), budget(2, 'Groceries', 15000, 12000),
        budget(3, 'Dining', 8000, 9500), budget(4, 'Transport', 8000, 6500),
      ],
    },
  }
}
