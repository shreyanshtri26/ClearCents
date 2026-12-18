import { ShieldCheck, WalletCards, Workflow } from 'lucide-react'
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
          <h1>Clarity across every account, budget, and transaction.</h1>
          <p>
            Track balances across all your accounts, organize spending
            automatically, monitor monthly budgets, and stay ahead with timely
            alerts.
          </p>

          <ul className="auth-benefits">
            <li>
              <WalletCards size={18} />
              <div>
                <strong>Unified account tracking</strong>
                <span>
                  Monitor checking, savings, credit card, and cash balances in
                  one workspace.
                </span>
              </div>
            </li>
            <li>
              <Workflow size={18} />
              <div>
                <strong>Smart categorization &amp; CSV imports</strong>
                <span>
                  Upload bank statements in bulk and automatically classify
                  every transaction.
                </span>
              </div>
            </li>
            <li>
              <ShieldCheck size={18} />
              <div>
                <strong>Budgets &amp; spending alerts</strong>
                <span>
                  Set monthly category limits and receive instant warnings
                  before overspending.
                </span>
              </div>
            </li>
          </ul>
        </div>

        <p className="auth-panel__footer">
          ClearCents · Personal Finance &amp; Budgeting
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
