import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'

export type ButtonVariant = 'primary' | 'secondary' | 'danger'

interface SharedButtonProps {
  variant?: ButtonVariant
  icon?: ReactNode
  trailingIcon?: ReactNode
  className?: string
  children: ReactNode
}

export type ButtonProps = SharedButtonProps &
  ButtonHTMLAttributes<HTMLButtonElement>

export type ButtonLinkProps = SharedButtonProps & LinkProps

function buildButtonClassName(variant: ButtonVariant, className?: string) {
  return ['button', `button--${variant}`, className].filter(Boolean).join(' ')
}

export function Button({
  variant = 'primary',
  icon,
  trailingIcon,
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={buildButtonClassName(variant, className)}
      type={type}
      {...rest}
    >
      {icon}
      <span>{children}</span>
      {trailingIcon}
    </button>
  )
}

export function ButtonLink({
  variant = 'primary',
  icon,
  trailingIcon,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={buildButtonClassName(variant, className)} {...rest}>
      {icon}
      <span>{children}</span>
      {trailingIcon}
    </Link>
  )
}
