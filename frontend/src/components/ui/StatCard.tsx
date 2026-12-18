import type { LucideIcon } from 'lucide-react'

export type StatCardTone = 'blue' | 'green' | 'red' | 'purple'

export interface StatCardProps {
  label: string
  value: string
  helperText: string
  icon: LucideIcon
  tone: StatCardTone
  hero?: boolean
}

export function StatCard({
  label,
  value,
  helperText,
  icon: Icon,
  tone,
  hero = false,
}: StatCardProps) {
  return (
    <article className={`summary-card ${hero ? 'summary-card--hero' : ''}`}>
      <div className={`summary-card__icon summary-card__icon--${tone}`}>
        <Icon size={20} />
      </div>

      <p className="summary-card__label">{label}</p>
      <strong className="summary-card__value">{value}</strong>
      <p className="summary-card__helper">{helperText}</p>
    </article>
  )
}
