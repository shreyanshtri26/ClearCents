import type { ReactNode } from 'react'

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

export interface StatusBadgeProps {
  tone?: StatusTone
  pulse?: boolean
  icon?: ReactNode
  className?: string
  children: ReactNode
}

export function StatusBadge({
  tone = 'neutral',
  pulse = false,
  icon,
  className,
  children,
}: StatusBadgeProps) {
  const classes = ['ui-status-badge', `ui-status-badge--${tone}`, className]
    .filter(Boolean)
    .join(' ')

  return (
    <span className={classes}>
      {pulse && <span aria-hidden="true" className="ui-status-badge__dot" />}
      {icon}
      <span>{children}</span>
    </span>
  )
}
