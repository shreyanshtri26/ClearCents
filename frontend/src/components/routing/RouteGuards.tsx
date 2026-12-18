import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'

function LoadingScreen() {
  return (
    <div className="session-loading">
      <span className="session-loading__spinner" />
      <strong className="session-loading__brand">
        Clear<span>Cents</span>
      </strong>
      <span className="session-loading__bar" />
      <p>Preparing your finances...</p>
    </div>
  )
}

export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <LoadingScreen />
  }

  // Signed-out visitors get a blurred, read-only dashboard preview (see AppShell).
  if (!isAuthenticated && location.pathname !== '/dashboard') {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}

export function PublicOnlyRoute() {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return <LoadingScreen />
  }

  return isAuthenticated ? <Navigate to="/" replace /> : <Outlet />
}