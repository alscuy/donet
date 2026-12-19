import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { AuthUser } from '@/lib/types'
import { useAuthStore } from '@/stores/auth'

export function useSessionBootstrap() {
  const hydrated = useAuthStore((state) => state.hydrated)
  const token = useAuthStore((state) => state.token)
  const setUser = useAuthStore((state) => state.setUser)
  const clearSession = useAuthStore((state) => state.clearSession)
  const queryClient = useQueryClient()
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    if (!hydrated) return
    if (!token) {
      setChecking(false)
      return
    }
    let active = true
    api
      .get<{ user: AuthUser }>('/auth/me')
      .then((data) => {
        if (active) setUser(data.user)
      })
      .catch(() => {
        if (!active) return
        clearSession()
        queryClient.clear()
        void import('@/lib/socket').then(({ disconnectSocket }) => disconnectSocket())
      })
      .finally(() => {
        if (active) setChecking(false)
      })
    return () => {
      active = false
    }
  }, [hydrated, token, setUser, clearSession, queryClient])

  return { ready: hydrated && !checking }
}
