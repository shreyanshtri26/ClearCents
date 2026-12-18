import { createElement } from 'react'
import {
  CircleDollarSign,
  DollarSign,
  Euro,
  IndianRupee,
  PoundSterling,
  type LucideIcon,
} from 'lucide-react'

/** Currency symbol icon for a currency code (USD/CAD/AUD share the dollar sign). */
export function getCurrencyIcon(currency?: string | null): LucideIcon {
  switch (currency) {
    case 'INR':
      return IndianRupee
    case 'USD':
    case 'CAD':
    case 'AUD':
      return DollarSign
    case 'EUR':
      return Euro
    case 'GBP':
      return PoundSterling
    default:
      return CircleDollarSign
  }
}

export function currencyIconElement(currency: string | null | undefined, size = 18) {
  return createElement(getCurrencyIcon(currency), { size })
}
