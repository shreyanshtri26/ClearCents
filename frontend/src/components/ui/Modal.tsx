import { X } from 'lucide-react'
import type { ReactNode } from 'react'

export interface ModalProps {
  open: boolean
  onClose: () => void
  titleId: string
  eyebrow?: string
  title: string
  dialogClassName?: string
  children: ReactNode
}

export function Modal({
  open,
  onClose,
  titleId,
  eyebrow,
  title,
  dialogClassName = 'account-dialog',
  children,
}: ModalProps) {
  if (!open) {
    return null
  }

  return (
    <div className="modal-backdrop">
      <section
        aria-labelledby={titleId}
        aria-modal="true"
        className={dialogClassName}
        role="dialog"
      >
        <header className="account-dialog__header">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h2 id={titleId}>{title}</h2>
          </div>

          <button
            aria-label="Close dialog"
            className="icon-button account-dialog__close"
            onClick={onClose}
            type="button"
          >
            <X size={21} />
          </button>
        </header>

        {children}
      </section>
    </div>
  )
}
