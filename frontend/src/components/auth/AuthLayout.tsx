import { Lock, ShieldCheck, WalletCards, Workflow } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import { ClearCentsLogo } from '../brand/ClearCentsLogo'

function AuthLayout() {
  return (
    <div className="auth-page">
      <section className="auth-panel">
        <Link className="auth-panel__brand" to="/">
          <ClearCentsLogo size={36} />
        </Link>

        <div className="auth-panel__content">
          <div className="auth-badge-row">
            <span className="auth-status-pill">
              <Lock size={12} />
              <span>Private Ledger</span>
            </span>
            <span className="auth-status-meta">
              USD · EUR · GBP · CAD · AUD · INR
            </span>
          </div>

          <h1>Clarity across every account, budget, and transaction.</h1>
          <p>
            ClearCents pairs an ACID PostgreSQL ledger with asynchronous worker
            categorization, real-time budget thresholds, and batch CSV imports.
          </p>

          <ul className="auth-benefits">
            <li>
              <WalletCards size={18} />
              <div>
                <strong>Unified account balances</strong>
                <span>Pessimistic locking on balances and atomic outbox commits.</span>
              </div>
            </li>
            <li>
              <Workflow size={18} />
              <div>
                <strong>Automated categorization &amp; batch imports</strong>
                <span>Restartable Spring Batch pipelines with rejected-row recovery.</span>
              </div>
            </li>
            <li>
              <ShieldCheck size={18} />
              <div>
                <strong>Institutional security controls</strong>
                <span>Rotating SHA-256 refresh tokens and Redis rate limiting.</span>
              </div>
            </li>
          </ul>
        </div>

        <p className="auth-panel__footer">
          ClearCents Financial Platform · Event-Driven Architecture
        </p>
      </section>

      <section className="auth-form-area">
        <Link className="auth-mobile-brand" to="/">
          <ClearCentsLogo size={32} />
        </Link>

        <Outlet />
      </section>
    </div>
  )
}

export default AuthLayout
