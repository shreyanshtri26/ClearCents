import { ShieldCheck, WalletCards, Workflow } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import { ClearCentsLogo } from '../brand/ClearCentsLogo'

function AuthLayout() {
  return (
    <div className="auth-page">
      <section className="auth-panel">
        <Link className="auth-panel__brand" to="/">
          <ClearCentsLogo size={42} />
        </Link>

        <div className="auth-panel__content">
          <p className="eyebrow auth-panel__eyebrow">
            Institutional Personal Finance
          </p>
          <h1>Understand where your money is going.</h1>
          <p>
            Track accounts, process transactions asynchronously, monitor monthly
            budgets, and receive persistent spending alerts.
          </p>

          <ul className="auth-benefits">
            <li>
              <WalletCards size={20} />
              <span>Keep account balances and transactions synchronized.</span>
            </li>
            <li>
              <Workflow size={20} />
              <span>Process manual entries and large CSV imports cleanly.</span>
            </li>
            <li>
              <ShieldCheck size={20} />
              <span>Secure access with rotating refresh tokens and rate limits.</span>
            </li>
          </ul>
        </div>

        <p className="auth-panel__footer">
          ClearCents · Event-driven personal finance platform.
        </p>
      </section>

      <section className="auth-form-area">
        <Link className="auth-mobile-brand" to="/">
          <ClearCentsLogo size={36} />
        </Link>

        <Outlet />
      </section>
    </div>
  )
}

export default AuthLayout
