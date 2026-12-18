import { useOutletContext } from 'react-router-dom'

export interface AppShellContext {
  unreadNotificationCount: number
  refreshUnreadNotificationCount: () => Promise<void>
  transactionVersion: number
  openQuickAddTransaction: () => void
}

export function useAppShell() {
  return useOutletContext<AppShellContext>()
}
