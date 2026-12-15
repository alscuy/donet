import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth'
import { LogoMark } from '@/components/Logo'
import { AmbientBackground } from '@/components/AmbientBackground'

export function FullPageLoader({ label = 'Preparing DONET…' }: { label?: string }) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-charcoal">
      <AmbientBackground fixed intensity={1.1} fadeBottom={false} />
      <div className="relative flex flex-col items-center gap-5">
        <div className="relative">
          <span className="absolute -inset-6 -z-10 animate-pulse-soft rounded-full bg-white/10 blur-2xl" />
          <LogoMark size={52} />
        </div>
        <div className="flex items-center gap-2.5 text-[11px] font-medium tracking-wide text-muted">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink" />
          {label}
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
