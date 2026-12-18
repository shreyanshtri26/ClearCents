import type { ReactNode } from 'react'

export interface GlassCardProps {
  title?: string
  subtitle?: string
  headerAction?: ReactNode
  className?: string
  children: ReactNode
}

export function GlassCard({
  title,
  subtitle,
  headerAction,
  className,
  children,
}: GlassCardProps) {
  const classes = ['content-card', className].filter(Boolean).join(' ')

  return (
    <section className={classes}>
      {(title || subtitle || headerAction) && (
        <header className="content-card__header">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {headerAction}
        </header>
      )}
      {children}
    </section>
  )
}
