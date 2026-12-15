import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth'
import { Logo } from '@/components/Logo'
import { AmbientBackground } from '@/components/AmbientBackground'

export function FullPageLoader(_props: { label?: string }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-charcoal">
      <AmbientBackground fixed intensity={1.05} fadeBottom={false} />
      <div className="relative flex flex-col items-center">
        <span className="absolute -inset-10 -z-10 animate-pulse-soft rounded-full bg-white/10 blur-3xl" />
        <div className="animate-pulse-soft">
          <Logo />
        </div>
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
