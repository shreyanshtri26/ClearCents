import {
  CalendarDays,
  Landmark,
  ReceiptText,
  Store,
  Tag,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { accountApi } from '../../services/accountApi'
import { ApiError } from '../../services/apiClient'
import { categoryApi } from '../../services/categoryApi'
import { transactionApi } from '../../services/transactionApi'
import type { FinancialAccount } from '../../types/account'
import type { Category } from '../../types/category'
import {
  TRANSACTION_TYPES,
  type FinancialTransaction,
  type TransactionType,
} from '../../types/transaction'
import { useAuth } from '../../auth/useAuth'
import { currencyIconElement } from '../../utils/currencyIcon'
import { formatApiErrorMessage } from '../../utils/formatters'
import { Button, Modal } from '../ui'

interface CreateTransactionForm {
  accountId: string
  transactionType: TransactionType
  amount: string
  merchant: string
  description: string
  transactionDate: string
  categoryId: string
}

export interface AddTransactionModalProps {
  open: boolean
  onClose: () => void
  onCreated?: (transaction: FinancialTransaction) => void
  accounts?: FinancialAccount[]
  categories?: Category[]
}

function getToday() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function buildEmptyForm(defaultAccountId = ''): CreateTransactionForm {
  return {
    accountId: defaultAccountId,
    transactionType: 'EXPENSE',
    amount: '',
    merchant: '',
    description: '',
    transactionDate: getToday(),
    categoryId: '',
  }
}

function AddTransactionModalForm({
  onClose,
  onCreated,
  accounts: providedAccounts,
  categories: providedCategories,
}: Omit<AddTransactionModalProps, 'open'>) {
  const [fetchedAccounts, setFetchedAccounts] = useState<FinancialAccount[]>(
    [],
  )
  const [fetchedCategories, setFetchedCategories] = useState<Category[]>([])

  const accounts = providedAccounts ?? fetchedAccounts
  const categories = providedCategories ?? fetchedCategories
  const activeAccounts = accounts.filter(
    (account) => account.status === 'ACTIVE',
  )

  const [form, setForm] = useState<CreateTransactionForm>(() =>
    buildEmptyForm(
      activeAccounts[0] ? String(activeAccounts[0].id) : '',
    ),
  )
  const { user } = useAuth()
  // Icon follows the selected account's currency, falling back to the user's base currency.
  const selectedAccount = accounts.find((a) => String(a.id) === form.accountId)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true

    if (!providedAccounts) {
      accountApi
        .getAccounts(0, 100)
        .then((page: { content: FinancialAccount[] }) => {
          if (!active) {
            return
          }
          setFetchedAccounts(page.content)
          const firstActive = page.content.find(
            (account: FinancialAccount) => account.status === 'ACTIVE',
          )
          if (firstActive) {
            setForm((current) => ({
              ...current,
              accountId: current.accountId || String(firstActive.id),
            }))
          }
        })
        .catch(() => {
          // Handled by empty account list message
        })
    }

    if (!providedCategories) {
      categoryApi
        .getCategories()
        .then((loaded: Category[]) => {
          if (active) {
            setFetchedCategories(loaded)
          }
        })
        .catch(() => {
          // Optional field remains available as auto-categorize
        })
    }

    return () => {
      active = false
    }
  }, [providedAccounts, providedCategories])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setFieldErrors({})
    setErrorMessage(null)

    try {
      const created = await transactionApi.createTransaction({
        accountId: Number(form.accountId),
        transactionType: form.transactionType,
        amount: Number(form.amount),
        merchant: form.merchant.trim() || undefined,
        description: form.description.trim() || undefined,
        transactionDate: form.transactionDate,
      })

      let finalTransaction = created

      if (form.categoryId) {
        finalTransaction = await transactionApi.overrideCategory(
          created.id,
          Number(form.categoryId),
          created.version,
        )
      }

      onClose()
      onCreated?.(finalTransaction)
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fieldErrors)
      }
      setErrorMessage(
        formatApiErrorMessage(error, 'The transaction could not be created.'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="transaction-dialog__form" onSubmit={handleSubmit}>
      {errorMessage && (
        <div className="form-message form-message--error" role="alert">
          {errorMessage}
        </div>
      )}

      <div className="transaction-form-grid">
        <label className="form-field">
          Account
          <div className="form-control">
            <Landmark size={18} />
            <select
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  accountId: event.target.value,
                }))
              }
              required
              value={form.accountId}
            >
              <option value="">Select an account</option>
              {activeAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>
          {fieldErrors.accountId && (
            <span className="field-error">{fieldErrors.accountId}</span>
          )}
        </label>

        <label className="form-field">
          Type
          <div className="form-control">
            <ReceiptText size={18} />
            <select
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  transactionType: event.target.value as TransactionType,
                }))
              }
              value={form.transactionType}
            >
              {TRANSACTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type.charAt(0) + type.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </div>
        </label>

        <label className="form-field">
          Amount
          <div className="form-control">
            {currencyIconElement(selectedAccount?.currency ?? user?.currency)}
            <input
              min="0.01"
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  amount: event.target.value,
                }))
              }
              placeholder="0.00"
              required
              step="0.01"
              type="number"
              value={form.amount}
            />
          </div>
          {fieldErrors.amount && (
            <span className="field-error">{fieldErrors.amount}</span>
          )}
        </label>

        <label className="form-field">
          Date
          <div className="form-control">
            <CalendarDays size={18} />
            <input
              max={getToday()}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  transactionDate: event.target.value,
                }))
              }
              required
              type="date"
              value={form.transactionDate}
            />
          </div>
          {fieldErrors.transactionDate && (
            <span className="field-error">{fieldErrors.transactionDate}</span>
          )}
        </label>
      </div>

      <div className="transaction-form-grid">
        <label className="form-field">
          Merchant
          <div className="form-control">
            <Store size={18} />
            <input
              maxLength={200}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  merchant: event.target.value,
                }))
              }
              placeholder="Optional merchant"
              type="text"
              value={form.merchant}
            />
          </div>
          {fieldErrors.merchant && (
            <span className="field-error">{fieldErrors.merchant}</span>
          )}
        </label>

        <label className="form-field">
          Category (optional)
          <div className="form-control">
            <Tag size={18} />
            <select
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  categoryId: event.target.value,
                }))
              }
              value={form.categoryId}
            >
              <option value="">Auto-categorize via SQS worker</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        </label>
      </div>

      <label className="form-field">
        Description
        <textarea
          className="transaction-textarea"
          maxLength={500}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              description: event.target.value,
            }))
          }
          placeholder="Optional transaction description"
          rows={3}
          value={form.description}
        />
        {fieldErrors.description && (
          <span className="field-error">{fieldErrors.description}</span>
        )}
      </label>

      <footer className="transaction-dialog__actions">
        <Button disabled={submitting} onClick={onClose} variant="secondary">
          Cancel
        </Button>
        <Button
          disabled={submitting || activeAccounts.length === 0}
          type="submit"
          variant="primary"
        >
          {submitting ? 'Creating…' : 'Create transaction'}
        </Button>
      </footer>
    </form>
  )
}

export function AddTransactionModal({
  open,
  onClose,
  onCreated,
  accounts,
  categories,
}: AddTransactionModalProps) {
  return (
    <Modal
      dialogClassName="transaction-dialog"
      eyebrow="Manual transaction"
      onClose={onClose}
      open={open}
      title="Add transaction"
      titleId="global-create-transaction-title"
    >
      {open && (
        <AddTransactionModalForm
          accounts={accounts}
          categories={categories}
          onClose={onClose}
          onCreated={onCreated}
        />
      )}
    </Modal>
  )
}
