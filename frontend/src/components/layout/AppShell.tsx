import { useCallback, useEffect, useState } from 'react'
import {
  Bell,
  ChartNoAxesCombined,
  CircleDollarSign,
  FileUp,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  ReceiptText,
  Sun,
  UserRoundCog,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { notificationApi } from '../../services/notificationApi'
import type { AppShellContext } from './useAppShell'

interface NavigationItem {
  label: string
  path: string
  icon: LucideIcon
}

const navigationItems: NavigationItem[] = [
  { label: 'Overview', path: '/', icon: LayoutDashboard },
  { label: 'Accounts', path: '/accounts', icon: Landmark },
  { label: 'Transactions', path: '/transactions', icon: ReceiptText },
  { label: 'Budgets', path: '/budgets', icon: PiggyBank },
  { label: 'Imports', path: '/imports', icon: FileUp },
  { label: 'Notifications', path: '/notifications', icon: Bell },
  { label: 'Profile', path: '/profile', icon: UserRoundCog },
]

function formatUnreadCount(unreadCount: number) {
  return unreadCount > 99 ? '99+' : String(unreadCount)
}

type ThemeMode = 'dark' | 'light'

const THEME_STORAGE_KEY = 'clearcents_theme'

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') {
    return 'dark'
  }

  const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
  return stored === 'light' ? 'light' : 'dark'
}

function AppShell() {
  const { user, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme)
  const [unreadNotificationCount, setUnreadNotificationCount] =
    useState(0)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  }, [theme])

  const toggleTheme = () => {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'))
  }

  const refreshUnreadNotificationCount = useCallback(async () => {
    try {
      const response = await notificationApi.getUnreadCount()
      setUnreadNotificationCount(response.unreadCount)
    } catch {
      // Keep the last successful count when a background refresh fails.
    }
  }, [])

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''

    return () => {
      document.body.style.overflow = ''
    }
  }, [menuOpen])

  useEffect(() => {
    let active = true

    notificationApi
      .getUnreadCount()
      .then((response) => {
        if (active) {
          setUnreadNotificationCount(response.unreadCount)
        }
      })
      .catch(() => {
        // Keep the last successful count when the initial request fails.
      })

    const intervalId = window.setInterval(() => {
      void refreshUnreadNotificationCount()
    }, 30_000)

    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [refreshUnreadNotificationCount])

  const closeMenu = () => {
    setMenuOpen(false)
  }

  const initials = user?.username.slice(0, 2).toUpperCase() ?? 'FT'

  const outletContext: AppShellContext = {
    unreadNotificationCount,
    refreshUnreadNotificationCount,
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar--open' : ''}`}>
        <div className="sidebar__header">
          <NavLink
            className="brand"
            to="/"
            aria-label="ClearCents overview"
            onClick={closeMenu}
          >
            <span className="brand__icon">
              <ChartNoAxesCombined size={22} strokeWidth={2.3} />
            </span>
            <span>ClearCents</span>
          </NavLink>

          <button
            className="icon-button sidebar__close"
            type="button"
            aria-label="Close navigation"
            onClick={closeMenu}
          >
            <X size={22} />
          </button>
        </div>

        <nav className="sidebar__navigation" aria-label="Primary navigation">
          <p className="sidebar__label">Workspace</p>

          {navigationItems.map(({ label, path, icon: Icon }) => (
            <NavLink
              key={path}
              className={({ isActive }) =>
                `navigation-link ${
                  isActive ? 'navigation-link--active' : ''
                }`
              }
              end={path === '/'}
              to={path}
              onClick={closeMenu}
            >
              <Icon size={20} strokeWidth={1.9} />
              <span>{label}</span>

              {path === '/notifications' &&
                unreadNotificationCount > 0 && (
                  <span
                    className="notification-navigation-badge"
                    aria-label={`${unreadNotificationCount} unread notifications`}
                  >
                    {formatUnreadCount(unreadNotificationCount)}
                  </span>
                )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__footer">
          <button
            className="theme-toggle"
            type="button"
            aria-label={
              theme === 'dark'
                ? 'Switch to Institutional Light theme'
                : 'Switch to Executive Dark theme'
            }
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            <span>
              {theme === 'dark' ? 'Institutional Light' : 'Executive Dark'}
            </span>
          </button>

          <div className="user-summary">
            <span className="user-summary__avatar">{initials}</span>

            <span className="user-summary__details">
              <strong>{user?.username}</strong>
              <small>{user?.currency} personal account</small>
            </span>

            <button
              className="icon-button sidebar-logout"
              type="button"
              aria-label="Sign out"
              title="Sign out"
              onClick={() => void logout()}
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      {menuOpen && (
        <button
          className="navigation-overlay"
          type="button"
          aria-label="Close navigation"
          onClick={closeMenu}
        />
      )}

      <div className="app-body">
        <header className="mobile-header">
          <button
            className="icon-button"
            type="button"
            aria-label="Open navigation"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={23} />
          </button>

          <NavLink className="mobile-brand" to="/">
            <CircleDollarSign size={23} />
            <span>ClearCents</span>
          </NavLink>

          <div className="mobile-header__actions">
            <button
              className="icon-button"
              type="button"
              aria-label={
                theme === 'dark'
                  ? 'Switch to Institutional Light theme'
                  : 'Switch to Executive Dark theme'
              }
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
            </button>

            <NavLink
              className="icon-button mobile-notification-link"
              to="/notifications"
              aria-label={
                unreadNotificationCount > 0
                  ? `Notifications, ${unreadNotificationCount} unread`
                  : 'Notifications'
              }
            >
              <Bell size={21} />

              {unreadNotificationCount > 0 && (
                <span className="mobile-notification-badge">
                  {formatUnreadCount(unreadNotificationCount)}
                </span>
              )}
            </NavLink>
          </div>
        </header>

        <main className="page-content">
          <Outlet context={outletContext} />
        </main>
      </div>
    </div>
  )
}

export default AppShell