import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Info, LockKeyhole, UserRound } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { Button } from '../components/ui'
import { formatApiErrorMessage } from '../utils/formatters'

interface LoginLocationState {
  from?: string
  message?: string
}

function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = location.state as LoginLocationState | null

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage('')
    setSubmitting(true)

    try {
      await login({ username, password })
      navigate(locationState?.from ?? '/', { replace: true })
    } catch (error) {
      setErrorMessage(
        formatApiErrorMessage(
          error,
          'ClearCents could not complete the login request.',
        ),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-card">
      <header className="auth-card__header">
        <p className="eyebrow">Welcome back</p>
        <h1>
          Sign in to ClearCents
          <span className="demo-hint" tabIndex={0}>
            <Info size={18} />
            <span className="demo-hint__card" role="tooltip">
              <strong>Portfolio project — demo account</strong>
              Username: <code>demo</code> (or <code>demo@clearcents.app</code>)
              <br />
              Password: <code>ClearCents#2026</code>
              <button
                onClick={() => {
                  setUsername('demo')
                  setPassword('ClearCents#2026')
                }}
                type="button"
              >
                Fill demo credentials
              </button>
            </span>
          </span>
        </h1>
        <p>Enter your username and password to continue.</p>
      </header>

      {locationState?.message && (
        <div className="form-message form-message--success">
          {locationState.message}
        </div>
      )}

      {errorMessage && (
        <div className="form-message form-message--error">
          {errorMessage}
        </div>
      )}

      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="form-field">
          <span>Username</span>
          <span className="form-control">
            <UserRound size={18} />
            <input
              type="text"
              name="username"
              autoComplete="username"
              value={username}
              required
              onChange={(event) => setUsername(event.target.value)}
            />
          </span>
        </label>

        <label className="form-field">
          <span>Password</span>
          <span className="form-control">
            <LockKeyhole size={18} />
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              required
              onChange={(event) => setPassword(event.target.value)}
            />
          </span>
        </label>

        <Button
          className="auth-submit"
          disabled={submitting}
          trailingIcon={!submitting ? <ArrowRight size={18} /> : undefined}
          type="submit"
          variant="primary"
        >
          {submitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>

      <p className="auth-card__switch">
        Don’t have an account? <Link to="/register">Create one</Link>
      </p>
    </div>
  )
}

export default LoginPage