import type { ReactNode } from 'react'

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

export interface StatusBadgeProps {
  tone?: StatusTone
  className?: string
  children: ReactNode
}

export function StatusBadge({
  tone = 'neutral',
  className,
  children,
}: StatusBadgeProps) {
  const classes = ['ui-status-badge', `ui-status-badge--${tone}`, className]
    .filter(Boolean)
    .join(' ')

  return <span className={classes}>{children}</span>
}
