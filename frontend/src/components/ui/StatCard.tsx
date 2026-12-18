import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export type StatCardTone = 'blue' | 'green' | 'red' | 'purple'

export interface StatCardProps {
  label: string
  value: string
  helperText: string
  icon: LucideIcon
  tone: StatCardTone
  hero?: boolean
  badge?: ReactNode
  watermark?: ReactNode
  progressRingPercentage?: number
}

export function StatCard({
  label,
  value,
  helperText,
  icon: Icon,
  tone,
  hero = false,
  badge,
  watermark,
  progressRingPercentage,
}: StatCardProps) {
  const clampedRing =
    progressRingPercentage !== undefined
      ? Math.min(Math.max(progressRingPercentage, 0), 100)
      : null
  const radius = 18
  const circumference = 2 * Math.PI * radius
  const dashOffset =
    clampedRing !== null
      ? circumference - (clampedRing / 100) * circumference
      : 0

  return (
    <article className={`summary-card ${hero ? 'summary-card--hero' : ''}`}>
      {watermark && (
        <div aria-hidden="true" className="dashboard-hero-watermark">
          {watermark}
        </div>
      )}

      <div className="dashboard-kpi-header">
        <div className={`summary-card__icon summary-card__icon--${tone}`}>
          <Icon size={20} />
        </div>

        {badge}

        {clampedRing !== null && (
          <div
            aria-label={`Savings rate ${Math.round(clampedRing)}%`}
            className="dashboard-savings-ring"
          >
            <svg
              className="absolute inset-0 -rotate-90"
              height="44"
              viewBox="0 0 44 44"
              width="44"
            >
              <circle
                cx="22"
                cy="22"
                fill="none"
                r={radius}
                stroke="rgba(148, 163, 184, 0.22)"
                strokeWidth="4"
              />
              <circle
                cx="22"
                cy="22"
                fill="none"
                r={radius}
                stroke="#10B981"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
                strokeWidth="4"
              />
            </svg>
            <span>{Math.round(clampedRing)}%</span>
          </div>
        )}
      </div>

      <p className="summary-card__label">{label}</p>
      <strong className="summary-card__value">{value}</strong>
      <p className="summary-card__helper">{helperText}</p>
    </article>
  )
}
