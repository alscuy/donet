import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import type { AuthUser } from '@/lib/types'
import { useAuthStore } from '@/stores/auth'
import { connectSocket, disconnectSocket } from '@/lib/socket'

export function useSessionBootstrap() {
  const hydrated = useAuthStore((state) => state.hydrated)
  const token = useAuthStore((state) => state.token)
  const setUser = useAuthStore((state) => state.setUser)
  const clearSession = useAuthStore((state) => state.clearSession)
  const [checking, setChecking] = useState(true)
  const checkedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!hydrated) return
    if (!token) {
      setChecking(false)
      return
    }
    if (checkedRef.current === token) {
      setChecking(false)
      return
    }
    checkedRef.current = token
    let active = true
    api
      .get<{ user: AuthUser }>('/auth/me')
      .then((data) => {
        if (active) setUser(data.user)
      })
      .catch(() => {
        if (active) clearSession()
      })
      .finally(() => {
        if (active) setChecking(false)
      })
    return () => {
      active = false
    }
  }, [hydrated, token, setUser, clearSession])

  return { ready: hydrated && !checking }
}

export function useLogout() {
  const navigate = useNavigate()
  const clearSession = useAuthStore((state) => state.clearSession)
  const queryClient = useQueryClient()
  return async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      // Session is cleared locally regardless of network state.
    }
    clearSession()
    disconnectSocket()
    queryClient.clear()
    navigate('/login', { replace: true })
  }
}

export function useDashboardRealtime(enabled = true) {
  const token = useAuthStore((state) => state.token)
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!enabled || !token) return
    const invalidate = (...keys: string[]) => {
      keys.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    }
    const socket = connectSocket(token)
    if (!socket) {
      const timer = window.setInterval(() => {
        invalidate('notifications', 'dashboard')
      }, 30_000)
      return () => window.clearInterval(timer)
    }
    const onNotification = (notification: { title?: string; body?: string }) => {
      toast(notification.title ?? 'New notification', { description: notification.body })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
    }
    const onDonation = (payload: { donorName?: string; amountIdr?: number }) => {
      toast.success('New donation received', {
        description: `${payload.donorName ?? 'Supporter'} · Rp${Number(payload.amountIdr ?? 0).toLocaleString('id-ID')}`,
      })
      invalidate('dashboard', 'donations', 'supporters', 'wallet')
    }
    const onGoal = () => invalidate('dashboard', 'goals', 'donations')
    const onMedia = () => invalidate('media', 'playlist', 'dashboard')
    const onWallet = () => invalidate('wallet', 'dashboard')
    const onPayout = () => invalidate('wallet', 'payouts', 'dashboard')

    socket.on('notification:new', onNotification)
    socket.on('donation:new', onDonation)
    socket.on('goal:updated', onGoal)
    socket.on('media:queue', onMedia)
    socket.on('wallet:updated', onWallet)
    socket.on('payout:updated', onPayout)

    return () => {
      socket.off('notification:new', onNotification)
      socket.off('donation:new', onDonation)
      socket.off('goal:updated', onGoal)
      socket.off('media:queue', onMedia)
      socket.off('wallet:updated', onWallet)
      socket.off('payout:updated', onPayout)
      disconnectSocket()
    }
  }, [enabled, token, queryClient])
}
