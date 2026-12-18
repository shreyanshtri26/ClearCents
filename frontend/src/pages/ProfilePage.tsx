import { useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  Mail,
  ShieldCheck,
  UserRound,
  WalletCards,
} from 'lucide-react'
import type { FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { Button } from '../components/ui'
import { ApiError } from '../services/apiClient'

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'long',
  }).format(new Date(value))
}

function ProfilePage() {
  const { user, updateProfile } = useAuth()
  const [username, setUsername] = useState(user?.username ?? '')
  const [isSaving, setIsSaving] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSuccessMessage('')
    setErrorMessage('')
    setIsSaving(true)

    try {
      await updateProfile({ username: username.trim() })
      setSuccessMessage('Your name was updated successfully.')
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        setErrorMessage(
          error.fieldErrors.username ||
            error.message ||
            'Your profile could not be updated.',
        )
      } else {
        setErrorMessage('Your profile could not be updated.')
      }
    } finally {
      setIsSaving(false)
    }
  }

  if (!user) {
    return null
  }

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Account settings</p>
          <h1>Your profile</h1>
          <p className="page-heading__description">
            Review your ClearCents identity and change your display name.
          </p>
        </div>
      </header>

      <div className="profile-layout">
        <section className="profile-card profile-card--identity">
          <div className="profile-avatar">
            {user.username.slice(0, 2).toUpperCase()}
          </div>

          <div>
            <p className="profile-card__label">ClearCents member</p>
            <h2>{user.username}</h2>
            <p>{user.email}</p>
          </div>

          <span className="profile-role">
            <ShieldCheck size={16} />
            {user.role}
          </span>
        </section>

        <section className="profile-card">
          <div className="profile-card__header">
            <div>
              <p className="profile-card__label">Profile details</p>
              <h2>Personal information</h2>
            </div>

            <UserRound size={23} />
          </div>

          {successMessage && (
            <div className="form-message form-message--success">
              <CheckCircle2 size={17} />
              <span>{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="form-message form-message--error">
              {errorMessage}
            </div>
          )}

          <form className="profile-form" onSubmit={handleSubmit}>
            <label className="form-field">
              Name
              <span className="form-control">
                <UserRound size={18} />
                <input
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={100}
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value)
                    setSuccessMessage('')
                    setErrorMessage('')
                  }}
                />
              </span>
            </label>

            <label className="form-field">
              Email address
              <span className="form-control profile-control--read-only">
                <Mail size={18} />
                <input value={user.email} disabled />
              </span>
              <small>Email cannot be changed.</small>
            </label>

            <Button
              className="profile-submit"
              disabled={
                isSaving ||
                username.trim().length < 3 ||
                username.trim() === user.username
              }
              type="submit"
              variant="primary"
            >
              {isSaving ? 'Saving…' : 'Save name'}
            </Button>
          </form>
        </section>

        <section className="profile-card">
          <div className="profile-card__header">
            <div>
              <p className="profile-card__label">Account details</p>
              <h2>ClearCents configuration</h2>
            </div>

            <WalletCards size={23} />
          </div>

          <dl className="profile-details">
            <div>
              <dt>
                <WalletCards size={17} />
                Base currency
              </dt>
              <dd>{user.currency}</dd>
              <small>
                Your base currency is selected during registration and
                cannot be changed.
              </small>
            </div>

            <div>
              <dt>
                <ShieldCheck size={17} />
                Access role
              </dt>
              <dd>{user.role}</dd>
            </div>

            <div>
              <dt>
                <CalendarDays size={17} />
                Member since
              </dt>
              <dd>{formatDate(user.createdAt)}</dd>
            </div>
          </dl>
        </section>
      </div>
    </>
  )
}

export default ProfilePage