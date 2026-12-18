import { useCallback, useEffect, useState } from 'react'
import {
  Bell,
  FileUp,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PiggyBank,
  Plus,
  ReceiptText,
  Sun,
  UserRoundCog,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { notificationApi } from '../../services/notificationApi'
import { ClearCentsLogo } from '../brand/ClearCentsLogo'
import { AddTransactionModal } from '../transactions/AddTransactionModal'
import { Button } from '../ui'
import type { AppShellContext } from './useAppShell'

interface NavigationItem {
  label: string
  path: string
  icon: LucideIcon
}

const navigationItems: NavigationItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Accounts', path: '/accounts', icon: Landmark },
  { label: 'Transactions', path: '/transactions', icon: ReceiptText },
  { label: 'Budgets', path: '/budgets', icon: PiggyBank },
  { label: 'CSV Imports', path: '/imports', icon: FileUp },
  { label: 'Alerts', path: '/alerts', icon: Bell },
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

function getRouteTheme(pathname: string): 'volt' | 'cream' | 'berry' {
  if (
    pathname.startsWith('/accounts') ||
    pathname.startsWith('/transactions') ||
    pathname.startsWith('/imports')
  ) {
    return 'cream'
  }

  if (
    pathname.startsWith('/budgets') ||
    pathname.startsWith('/alerts') ||
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/profile')
  ) {
    return 'berry'
  }

  return 'volt'
}

function AppShell() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const routeTheme = getRouteTheme(location.pathname)
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [transactionVersion, setTransactionVersion] = useState(0)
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

  const initials = user?.username.slice(0, 2).toUpperCase() ?? 'CC'

  const outletContext: AppShellContext = {
    unreadNotificationCount,
    refreshUnreadNotificationCount,
    transactionVersion,
    openQuickAddTransaction: () => setQuickAddOpen(true),
  }

  return (
    <div
      className={`app-shell ${sidebarCollapsed ? 'app-shell--collapsed' : ''}`}
    >
      <aside className={`sidebar ${menuOpen ? 'sidebar--open' : ''}`}>
        <div className="sidebar__header">
          <NavLink
            aria-label="ClearCents dashboard"
            className="brand"
            onClick={closeMenu}
            to="/dashboard"
          >
            <ClearCentsLogo showWordmark={!sidebarCollapsed} size={38} />
          </NavLink>

          <button
            aria-label="Close navigation"
            className="icon-button sidebar__close"
            onClick={closeMenu}
            type="button"
          >
            <X size={22} />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="sidebar__navigation">
          <p className="sidebar__label">Workspace</p>

          {navigationItems.map(({ label, path, icon: Icon }) => (
            <NavLink
              className={({ isActive }) =>
                `navigation-link ${
                  isActive ? 'navigation-link--active' : ''
                }`
              }
              key={path}
              onClick={closeMenu}
              title={sidebarCollapsed ? label : undefined}
              to={path}
            >
              <Icon size={20} strokeWidth={1.9} />
              <span>{label}</span>

              {path === '/alerts' && unreadNotificationCount > 0 && (
                <span
                  aria-label={`${unreadNotificationCount} unread alerts`}
                  className="notification-navigation-badge"
                >
                  {formatUnreadCount(unreadNotificationCount)}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__footer">
          <button
            aria-label={
              theme === 'dark'
                ? 'Switch to Institutional Light theme'
                : 'Switch to Executive Dark theme'
            }
            className="theme-toggle"
            onClick={toggleTheme}
            type="button"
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
              <small>{user?.currency} base currency</small>
            </span>

            <button
              aria-label="Sign out"
              className="icon-button sidebar-logout"
              onClick={() => void logout()}
              title="Sign out"
              type="button"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      {menuOpen && (
        <button
          aria-label="Close navigation"
          className="navigation-overlay"
          onClick={closeMenu}
          type="button"
        />
      )}

      <div className="app-body" data-route-theme={routeTheme}>
        <header className="top-bar">
          <div className="top-bar__left">
            <button
              aria-label={
                sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'
              }
              className="icon-button"
              onClick={() => setSidebarCollapsed((current) => !current)}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              type="button"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen size={20} />
              ) : (
                <PanelLeftClose size={20} />
              )}
            </button>

            <span
              className="top-bar__currency-pill"
              title="Account base currency"
            >
              {user?.currency ?? 'USD'} BASE
            </span>
          </div>

          <div className="top-bar__right">
            <Button
              className="top-bar__cta"
              icon={<Plus size={16} />}
              onClick={() => setQuickAddOpen(true)}
              variant="primary"
            >
              Add Transaction
            </Button>

            <NavLink
              aria-label={
                unreadNotificationCount > 0
                  ? `Alerts, ${unreadNotificationCount} unread`
                  : 'Alerts'
              }
              className="icon-button top-bar__alerts-link"
              to="/alerts"
            >
              <Bell size={19} />
              {unreadNotificationCount > 0 && (
                <span className="mobile-notification-badge">
                  {formatUnreadCount(unreadNotificationCount)}
                </span>
              )}
            </NavLink>
          </div>
        </header>

        <header className="mobile-header">
          <button
            aria-label="Open navigation"
            className="icon-button"
            onClick={() => setMenuOpen(true)}
            type="button"
          >
            <Menu size={23} />
          </button>

          <NavLink className="mobile-brand" to="/dashboard">
            <ClearCentsLogo size={30} />
          </NavLink>

          <div className="mobile-header__actions">
            <button
              aria-label="Quick add transaction"
              className="icon-button"
              onClick={() => setQuickAddOpen(true)}
              type="button"
            >
              <Plus size={20} />
            </button>

            <button
              aria-label={
                theme === 'dark'
                  ? 'Switch to Institutional Light theme'
                  : 'Switch to Executive Dark theme'
              }
              className="icon-button"
              onClick={toggleTheme}
              type="button"
            >
              {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
            </button>

            <NavLink
              aria-label={
                unreadNotificationCount > 0
                  ? `Alerts, ${unreadNotificationCount} unread`
                  : 'Alerts'
              }
              className="icon-button mobile-notification-link"
              to="/alerts"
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

      <AddTransactionModal
        onClose={() => setQuickAddOpen(false)}
        onCreated={() => {
          setTransactionVersion((current) => current + 1)
          void refreshUnreadNotificationCount()
        }}
        open={quickAddOpen}
      />
    </div>
  )
}

export default AppShell
