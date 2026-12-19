import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth'
import { Logo } from '@/components/Logo'

export function FullPageLoader(_props: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-charcoal">
      <div className="animate-pulse-soft opacity-80">
        <Logo />
      </div>
    </div>
  )
}

export function RequireAuth({ children, role }: { children: ReactNode; role?: 'ADMIN' | 'USER' }) {
  const location = useLocation()
  const token = useAuthStore((state) => state.token)
  const user = useAuthStore((state) => state.user)
  const hydrated = useAuthStore((state) => state.hydrated)

  if (!hydrated) return <FullPageLoader />
  if (!token || !user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (role === 'ADMIN' && user.role !== 'ADMIN') return <Navigate to="/dashboard" replace />
  if (role === 'USER' && user.role === 'ADMIN') return <Navigate to="/admin" replace />
  return <>{children}</>
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const token = useAuthStore((state) => state.token)
  const user = useAuthStore((state) => state.user)
  if (token && user) return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/dashboard'} replace />
  return <>{children}</>
}
