import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CircleDollarSign,
  Filter,
  Landmark,
  Plus,
  ReceiptText,
  RefreshCw,
  Store,
  Tag,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import {
  Button,
  DataTable,
  EmptyState,
  GlassCard,
  Modal,
  StatusBadge,
  type DataTableColumn,
  type StatusTone,
} from '../components/ui'
import { accountApi } from '../services/accountApi'
import { ApiError } from '../services/apiClient'
import { categoryApi } from '../services/categoryApi'
import { transactionApi } from '../services/transactionApi'
import type { FinancialAccount } from '../types/account'
import type { Category } from '../types/category'
import {
  PROCESSING_STATUSES,
  TRANSACTION_TYPES,
  type FinancialTransaction,
  type ProcessingStatus,
  type TransactionFilter,
  type TransactionPageResponse,
  type TransactionType,
} from '../types/transaction'

const PAGE_SIZE = 15

const EMPTY_PAGE: TransactionPageResponse = {
  content: [],
  page: 0,
  size: PAGE_SIZE,
  totalElements: 0,
  totalPages: 0,
  first: true,
  last: true,
}

interface FilterForm {
  accountId: string
  categoryId: string
  transactionType: '' | TransactionType
  processingStatus: '' | ProcessingStatus
  fromDate: string
  toDate: string
}

interface CreateForm {
  accountId: string
  transactionType: TransactionType
  amount: string
  merchant: string
  description: string
  transactionDate: string
}

const EMPTY_FILTERS: FilterForm = {
  accountId: '',
  categoryId: '',
  transactionType: '',
  processingStatus: '',
  fromDate: '',
  toDate: '',
}

function getToday() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function createEmptyTransactionForm(): CreateForm {
  return {
    accountId: '',
    transactionType: 'EXPENSE',
    amount: '',
    merchant: '',
    description: '',
    transactionDate: getToday(),
  }
}

function formatCurrency(
  value: number,
  currency: string,
  transactionType?: TransactionType,
) {
  const amount = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
  }).format(Number(value))

  if (transactionType === 'EXPENSE') {
    return `−${amount}`
  }

  if (transactionType === 'INCOME') {
    return `+${amount}`
  }

  return amount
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

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${value}T00:00:00`))
}

function formatLabel(value: string) {
  return value
    .split('_')
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(' ')
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback
}

function toTransactionFilter(
  filters: FilterForm,
  page: number,
): TransactionFilter {
  return {
    accountId: filters.accountId
      ? Number(filters.accountId)
      : undefined,
    categoryId: filters.categoryId
      ? Number(filters.categoryId)
      : undefined,
    transactionType: filters.transactionType || undefined,
    processingStatus: filters.processingStatus || undefined,
    fromDate: filters.fromDate || undefined,
    toDate: filters.toDate || undefined,
    page,
    size: PAGE_SIZE,
  }
}

function TransactionsPage() {
  const { user } = useAuth()
  const currency = user?.currency || 'USD'

  const [transactionsPage, setTransactionsPage] =
    useState<TransactionPageResponse>(EMPTY_PAGE)
  const [accounts, setAccounts] = useState<FinancialAccount[]>([])
  const [categories, setCategories] = useState<Category[]>([])

  const [filterForm, setFilterForm] =
    useState<FilterForm>(EMPTY_FILTERS)
  const [appliedFilters, setAppliedFilters] =
    useState<FilterForm>(EMPTY_FILTERS)
  const [currentPage, setCurrentPage] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [resourceError, setResourceError] = useState<string | null>(null)
  const [pageMessage, setPageMessage] = useState<string | null>(null)

  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [createForm, setCreateForm] =
    useState<CreateForm>(createEmptyTransactionForm)
  const [createErrors, setCreateErrors] =
    useState<Record<string, string>>({})
  const [createMessage, setCreateMessage] = useState<string | null>(null)

  const [selectedTransaction, setSelectedTransaction] =
    useState<FinancialTransaction | null>(null)
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [detailsMessage, setDetailsMessage] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true

    Promise.all([
      accountApi.getAccounts(0, 100),
      categoryApi.getCategories(),
    ])
      .then(([accountPage, categoryList]) => {
        if (!active) {
          return
        }

        setAccounts(accountPage.content)
        setCategories(categoryList)
        setResourceError(null)
      })
      .catch((error: unknown) => {
        if (!active) {
          return
        }

        setResourceError(
          getErrorMessage(
            error,
            'Accounts and categories could not be loaded.',
          ),
        )
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true

    transactionApi
      .getTransactions(
        toTransactionFilter(appliedFilters, currentPage),
      )
      .then((response) => {
        if (!active) {
          return
        }

        setTransactionsPage(response)
        setLoadError(null)
      })
      .catch((error: unknown) => {
        if (!active) {
          return
        }

        setLoadError(
          getErrorMessage(
            error,
            'Transactions could not be loaded.',
          ),
        )
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [appliedFilters, currentPage, reloadKey])

  function refreshTransactions() {
    setLoading(true)
    setReloadKey((current) => current + 1)
  }

  function handleApplyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPageMessage(null)

    if (
      filterForm.fromDate &&
      filterForm.toDate &&
      filterForm.fromDate > filterForm.toDate
    ) {
      setLoadError('The from date cannot be after the to date.')
      return
    }

    setLoading(true)
    setCurrentPage(0)
    setAppliedFilters({ ...filterForm })
  }

  function clearFilters() {
    setFilterForm(EMPTY_FILTERS)
    setAppliedFilters(EMPTY_FILTERS)
    setCurrentPage(0)
    setLoadError(null)
    setLoading(true)
  }

  function changePage(page: number) {
    setCurrentPage(page)
    setLoading(true)
  }

  function openCreateDialog() {
    const firstActiveAccount = accounts.find(
      (account) => account.status === 'ACTIVE',
    )

    setCreateForm({
      ...createEmptyTransactionForm(),
      accountId: firstActiveAccount
        ? String(firstActiveAccount.id)
        : '',
    })
    setCreateErrors({})
    setCreateMessage(null)
    setCreateDialogOpen(true)
  }

  function closeCreateDialog() {
    if (!submitting) {
      setCreateDialogOpen(false)
    }
  }

  async function handleCreateTransaction(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setSubmitting(true)
    setCreateErrors({})
    setCreateMessage(null)

    try {
      await transactionApi.createTransaction({
        accountId: Number(createForm.accountId),
        transactionType: createForm.transactionType,
        amount: Number(createForm.amount),
        merchant: createForm.merchant.trim() || undefined,
        description: createForm.description.trim() || undefined,
        transactionDate: createForm.transactionDate,
      })

      setCreateDialogOpen(false)
      setPageMessage(
        'Transaction created. Its category and budget effects may take a few seconds to finish processing.',
      )
      setCurrentPage(0)
      refreshTransactions()
    } catch (error) {
      if (error instanceof ApiError) {
        setCreateErrors(error.fieldErrors)
        setCreateMessage(error.message)
      } else {
        setCreateMessage('The transaction could not be created.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function openTransactionDetails(transactionId: number) {
    setSelectedTransaction(null)
    setSelectedCategoryId('')
    setDetailsMessage(null)
    setDetailsDialogOpen(true)
    setDetailsLoading(true)

    try {
      const transaction =
        await transactionApi.getTransaction(transactionId)

      setSelectedTransaction(transaction)
      setSelectedCategoryId(
        transaction.categoryId
          ? String(transaction.categoryId)
          : '',
      )
    } catch (error) {
      setDetailsDialogOpen(false)
      setLoadError(
        getErrorMessage(
          error,
          'The transaction could not be loaded.',
        ),
      )
    } finally {
      setDetailsLoading(false)
    }
  }

  function closeDetailsDialog() {
    if (!submitting) {
      setDetailsDialogOpen(false)
      setSelectedTransaction(null)
    }
  }

  async function handleCategoryOverride(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (!selectedTransaction || !selectedCategoryId) {
      return
    }

    setSubmitting(true)
    setDetailsMessage(null)

    try {
      const updatedTransaction =
        await transactionApi.overrideCategory(
          selectedTransaction.id,
          Number(selectedCategoryId),
          selectedTransaction.version,
        )

      setSelectedTransaction(updatedTransaction)
      setDetailsMessage(
        'Category updated. Budget calculations will be processed asynchronously.',
      )
      setPageMessage('Transaction category updated.')
      refreshTransactions()
    } catch (error) {
      setDetailsMessage(
        getErrorMessage(
          error,
          'The transaction category could not be updated.',
        ),
      )
    } finally {
      setSubmitting(false)
    }
  }

  const activeAccounts = accounts.filter(
    (account) => account.status === 'ACTIVE',
  )

  return (
    <div className="transactions-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Financial activity</p>
          <h1>Transactions</h1>
          <p className="page-heading__description">
            Add transactions, monitor processing, and review or override
            automatic categorization.
          </p>
        </div>

        <div className="page-actions">
          <Button
            icon={<RefreshCw size={17} />}
            onClick={refreshTransactions}
            variant="secondary"
          >
            Refresh
          </Button>

          <Button
            disabled={activeAccounts.length === 0}
            icon={<Plus size={18} />}
            onClick={openCreateDialog}
            variant="primary"
          >
            Add transaction
          </Button>
        </div>
      </header>

      {resourceError && (
        <div className="form-message form-message--error" role="alert">
          {resourceError}
        </div>
      )}

      {loadError && (
        <div className="form-message form-message--error" role="alert">
          {loadError}
        </div>
      )}

      {pageMessage && (
        <div className="form-message form-message--success" role="status">
          {pageMessage}
        </div>
      )}

      <section className="content-card transaction-filter-card">
        <header className="transaction-filter-card__header">
          <Filter size={18} />
          <div>
            <h2>Filter transactions</h2>
            <p>Use any combination of the available filters.</p>
          </div>
        </header>

        <form
          className="transaction-filters"
          onSubmit={handleApplyFilters}
        >
          <label>
            Account
            <select
              onChange={(event) =>
                setFilterForm((current) => ({
                  ...current,
                  accountId: event.target.value,
                }))
              }
              value={filterForm.accountId}
            >
              <option value="">All accounts</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Category
            <select
              onChange={(event) =>
                setFilterForm((current) => ({
                  ...current,
                  categoryId: event.target.value,
                }))
              }
              value={filterForm.categoryId}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Type
            <select
              onChange={(event) =>
                setFilterForm((current) => ({
                  ...current,
                  transactionType:
                    event.target.value as '' | TransactionType,
                }))
              }
              value={filterForm.transactionType}
            >
              <option value="">All types</option>
              {TRANSACTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {formatLabel(type)}
                </option>
              ))}
            </select>
          </label>

          <label>
            Status
            <select
              onChange={(event) =>
                setFilterForm((current) => ({
                  ...current,
                  processingStatus:
                    event.target.value as '' | ProcessingStatus,
                }))
              }
              value={filterForm.processingStatus}
            >
              <option value="">All statuses</option>
              {PROCESSING_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {formatLabel(status)}
                </option>
              ))}
            </select>
          </label>

          <label>
            From
            <input
              onChange={(event) =>
                setFilterForm((current) => ({
                  ...current,
                  fromDate: event.target.value,
                }))
              }
              type="date"
              value={filterForm.fromDate}
            />
          </label>

          <label>
            To
            <input
              onChange={(event) =>
                setFilterForm((current) => ({
                  ...current,
                  toDate: event.target.value,
                }))
              }
              type="date"
              value={filterForm.toDate}
            />
          </label>

          <div className="transaction-filters__actions">
            <Button onClick={clearFilters} variant="secondary">
              Clear
            </Button>
            <Button type="submit" variant="primary">
              Apply filters
            </Button>
          </div>
        </form>
      </section>

      <GlassCard
        className="transactions-card"
        subtitle={`${transactionsPage.totalElements} transaction${transactionsPage.totalElements === 1 ? '' : 's'} found.`}
        title="Transaction history"
      >
        {loading ? (
          <div className="accounts-loading">
            <span className="accounts-loading__spinner" />
            <p>Loading transactions…</p>
          </div>
        ) : transactionsPage.content.length === 0 ? (
          <EmptyState
            action={
              activeAccounts.length > 0 ? (
                <Button
                  icon={<Plus size={18} />}
                  onClick={openCreateDialog}
                  variant="primary"
                >
                  Add transaction
                </Button>
              ) : undefined
            }
            description="Add a transaction or adjust your filters to see financial activity."
            icon={<ReceiptText size={27} />}
            title="No transactions found"
          />
        ) : (
          <DataTable<FinancialTransaction>
            caption="Transaction history"
            columns={
              [
                {
                  key: 'transaction',
                  header: 'Transaction',
                  render: (transaction) => {
                    const TypeIcon =
                      transaction.transactionType === 'INCOME'
                        ? ArrowDownLeft
                        : ArrowUpRight

                    return (
                      <div className="transaction-row__identity">
                        <span
                          className={`transaction-row__icon transaction-row__icon--${transaction.transactionType.toLowerCase()}`}
                        >
                          <TypeIcon size={20} />
                        </span>
                        <div>
                          <strong>
                            {transaction.merchant ||
                              transaction.description ||
                              'Transaction'}
                          </strong>
                          <span>{formatDate(transaction.transactionDate)}</span>
                        </div>
                      </div>
                    )
                  },
                },
                {
                  key: 'account',
                  header: 'Account & Category',
                  render: (transaction) => (
                    <div className="transaction-row__metadata">
                      <span>{transaction.accountName}</span>
                      <small>
                        {transaction.categoryName || 'Uncategorized'}
                      </small>
                    </div>
                  ),
                },
                {
                  key: 'amount',
                  header: 'Amount',
                  align: 'right',
                  render: (transaction) => (
                    <strong
                      className={`transaction-amount transaction-amount--${transaction.transactionType.toLowerCase()}`}
                    >
                      {formatCurrency(
                        transaction.amount,
                        currency,
                        transaction.transactionType,
                      )}
                    </strong>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (transaction) => (
                    <StatusBadge
                      tone={getProcessingStatusTone(
                        transaction.processingStatus,
                      )}
                    >
                      {formatLabel(transaction.processingStatus)}
                    </StatusBadge>
                  ),
                },
                {
                  key: 'actions',
                  header: 'Actions',
                  align: 'right',
                  render: (transaction) => (
                    <Button
                      className="transaction-row__action"
                      onClick={() =>
                        void openTransactionDetails(transaction.id)
                      }
                      variant="secondary"
                    >
                      Details
                    </Button>
                  ),
                },
              ] satisfies DataTableColumn<FinancialTransaction>[]
            }
            pagination={{
              page: transactionsPage.page,
              totalPages: transactionsPage.totalPages,
              first: transactionsPage.first,
              last: transactionsPage.last,
              onPageChange: changePage,
            }}
            rowKey={(transaction) => transaction.id}
            rows={transactionsPage.content}
          />
        )}
      </GlassCard>

      <Modal
        dialogClassName="transaction-dialog"
        eyebrow="Manual transaction"
        onClose={closeCreateDialog}
        open={createDialogOpen}
        title="Add transaction"
        titleId="create-transaction-title"
      >

            <form
              className="transaction-dialog__form"
              onSubmit={handleCreateTransaction}
            >
              {createMessage && (
                <div
                  className="form-message form-message--error"
                  role="alert"
                >
                  {createMessage}
                </div>
              )}

              <div className="transaction-form-grid">
                <label className="form-field">
                  Account
                  <div className="form-control">
                    <Landmark size={18} />
                    <select
                      onChange={(event) =>
                        setCreateForm((current) => ({
                          ...current,
                          accountId: event.target.value,
                        }))
                      }
                      required
                      value={createForm.accountId}
                    >
                      <option value="">Select an account</option>
                      {activeAccounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {createErrors.accountId && (
                    <span className="field-error">
                      {createErrors.accountId}
                    </span>
                  )}
                </label>

                <label className="form-field">
                  Type
                  <div className="form-control">
                    <ReceiptText size={18} />
                    <select
                      onChange={(event) =>
                        setCreateForm((current) => ({
                          ...current,
                          transactionType:
                            event.target.value as TransactionType,
                        }))
                      }
                      value={createForm.transactionType}
                    >
                      {TRANSACTION_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {formatLabel(type)}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>

                <label className="form-field">
                  Amount
                  <div className="form-control">
                    <CircleDollarSign size={18} />
                    <input
                      min="0.01"
                      onChange={(event) =>
                        setCreateForm((current) => ({
                          ...current,
                          amount: event.target.value,
                        }))
                      }
                      placeholder="0.00"
                      required
                      step="0.01"
                      type="number"
                      value={createForm.amount}
                    />
                  </div>
                  {createErrors.amount && (
                    <span className="field-error">
                      {createErrors.amount}
                    </span>
                  )}
                </label>

                <label className="form-field">
                  Date
                  <div className="form-control">
                    <CalendarDays size={18} />
                    <input
                      max={getToday()}
                      onChange={(event) =>
                        setCreateForm((current) => ({
                          ...current,
                          transactionDate: event.target.value,
                        }))
                      }
                      required
                      type="date"
                      value={createForm.transactionDate}
                    />
                  </div>
                  {createErrors.transactionDate && (
                    <span className="field-error">
                      {createErrors.transactionDate}
                    </span>
                  )}
                </label>
              </div>

              <label className="form-field">
                Merchant
                <div className="form-control">
                  <Store size={18} />
                  <input
                    maxLength={200}
                    onChange={(event) =>
                      setCreateForm((current) => ({
                        ...current,
                        merchant: event.target.value,
                      }))
                    }
                    placeholder="Optional merchant"
                    type="text"
                    value={createForm.merchant}
                  />
                </div>
                {createErrors.merchant && (
                  <span className="field-error">
                    {createErrors.merchant}
                  </span>
                )}
              </label>

              <label className="form-field">
                Description
                <textarea
                  className="transaction-textarea"
                  maxLength={500}
                  onChange={(event) =>
                    setCreateForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  placeholder="Optional transaction description"
                  rows={3}
                  value={createForm.description}
                />
                {createErrors.description && (
                  <span className="field-error">
                    {createErrors.description}
                  </span>
                )}
              </label>

              <footer className="transaction-dialog__actions">
                <Button
                  disabled={submitting}
                  onClick={closeCreateDialog}
                  variant="secondary"
                >
                  Cancel
                </Button>
                <Button
                  disabled={submitting}
                  type="submit"
                  variant="primary"
                >
                  {submitting ? 'Creating…' : 'Create transaction'}
                </Button>
              </footer>
            </form>
      </Modal>

      <Modal
        dialogClassName="transaction-dialog"
        eyebrow="Transaction details"
        onClose={closeDetailsDialog}
        open={detailsDialogOpen}
        title={
          selectedTransaction?.merchant ||
          selectedTransaction?.description ||
          'Transaction'
        }
        titleId="transaction-details-title"
      >

            {detailsLoading ? (
              <div className="accounts-loading accounts-loading--dialog">
                <span className="accounts-loading__spinner" />
                <p>Loading transaction…</p>
              </div>
            ) : (
              selectedTransaction && (
                <div className="transaction-dialog__form">
                  {detailsMessage && (
                    <div
                      className="form-message form-message--success"
                      role="status"
                    >
                      {detailsMessage}
                    </div>
                  )}

                  <div className="transaction-detail-grid">
                    <div>
                      <span>Amount</span>
                      <strong>
                        {formatCurrency(
                          selectedTransaction.amount,
                          currency,
                          selectedTransaction.transactionType,
                        )}
                      </strong>
                    </div>
                    <div>
                      <span>Date</span>
                      <strong>
                        {formatDate(
                          selectedTransaction.transactionDate,
                        )}
                      </strong>
                    </div>
                    <div>
                      <span>Account</span>
                      <strong>{selectedTransaction.accountName}</strong>
                    </div>
                    <div>
                      <span>Status</span>
                      <strong>
                        {formatLabel(
                          selectedTransaction.processingStatus,
                        )}
                      </strong>
                    </div>
                    <div>
                      <span>Source</span>
                      <strong>
                        {formatLabel(selectedTransaction.source)}
                      </strong>
                    </div>
                    <div>
                      <span>Category source</span>
                      <strong>
                        {selectedTransaction.manualCategoryOverride
                          ? 'Manual override'
                          : 'Automatic'}
                      </strong>
                    </div>
                  </div>

                  {selectedTransaction.description && (
                    <div className="transaction-description">
                      <span>Description</span>
                      <p>{selectedTransaction.description}</p>
                    </div>
                  )}

                  <form
                    className="category-override-form"
                    onSubmit={handleCategoryOverride}
                  >
                    <label className="form-field">
                      Category
                      <div className="form-control">
                        <Tag size={18} />
                        <select
                          onChange={(event) =>
                            setSelectedCategoryId(event.target.value)
                          }
                          required
                          value={selectedCategoryId}
                        >
                          <option value="">Select category</option>
                          {categories.map((category) => (
                            <option
                              key={category.id}
                              value={category.id}
                            >
                              {category.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <span className="field-hint">
                        Saving this selection prevents automatic
                        categorization from overwriting it.
                      </span>
                    </label>

                    <footer className="transaction-dialog__actions">
                      <Button
                        disabled={submitting}
                        onClick={closeDetailsDialog}
                        variant="secondary"
                      >
                        Close
                      </Button>
                      <Button
                        disabled={!selectedCategoryId || submitting}
                        type="submit"
                        variant="primary"
                      >
                        {submitting ? 'Updating…' : 'Update category'}
                      </Button>
                    </footer>
                  </form>
                </div>
              )
            )}
      </Modal>
    </div>
  )
}

export default TransactionsPage