import { ApiError } from '../services/apiClient'
import type { SupportedCurrency } from '../types/auth'

const CURRENCY_LOCALES: Record<SupportedCurrency, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'en-IE',
  GBP: 'en-GB',
  CAD: 'en-CA',
  AUD: 'en-AU',
}

export function formatCurrency(
  value: number,
  currency: SupportedCurrency | string = 'USD',
  options?: { signedType?: 'INCOME' | 'EXPENSE' },
) {
  const locale =
    CURRENCY_LOCALES[currency as SupportedCurrency] ?? undefined

  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value))

  if (options?.signedType === 'EXPENSE') {
    return `−${formatted}`
  }

  if (options?.signedType === 'INCOME') {
    return `+${formatted}`
  }

  return formatted
}

export function formatApiErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return (
        error.message ||
        'Rate limit reached. Please wait a moment before trying again.'
      )
    }

    return error.message ?? fallback
  }

  return fallback
}
