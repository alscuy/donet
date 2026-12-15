import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCheck, Inbox } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import type { NotificationItem } from '@/lib/types'
import { useAuthStore } from '@/stores/auth'
import { cn, timeAgo } from '@/lib/utils'
import { EmptyState, Skeleton } from '@/components/ui'

type NotificationResponse = { notifications: NotificationItem[]; unread: number }

export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const user = useAuthStore((state) => state.user)
  const isAdmin = user?.role === 'ADMIN'
  const base = isAdmin ? '/admin' : '/creator'
  const listPath = isAdmin ? '/admin/notifications' : '/dashboard/notifications'
  const panelRef = useRef<HTMLDivElement>(null)
  const queryClient = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', 'bell', isAdmin],
    queryFn: () => api.get<NotificationResponse>(`${base}/notifications?pageSize=8`),
    refetchInterval: 60_000,
  })

  useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  const markAll = async () => {
    await api.post(`${base}/notifications/read-all`)
    queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }

  const markRead = async (notification: NotificationItem) => {
    if (notification.readAt) return
    if (isAdmin) return
    await api.patch(`${base}/notifications/${notification.id}/read`)
    queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }

  const unread = data?.unread ?? 0

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'relative flex h-9 w-9 items-center justify-center rounded-xl border text-muted transition-colors',
          open ? 'border-white/[0.18] bg-white/[0.08] text-ink' : 'border-white/[0.08] bg-white/[0.04] hover:text-ink',
        )}
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F4F4F2] px-1 text-[9px] font-bold text-[#0B0B0B]">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-11 z-50 w-[min(92vw,360px)] overflow-hidden rounded-2xl border border-white/[0.1] bg-[#111111] shadow-card">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
            <div>
              <p className="text-xs font-bold text-ink">Notifications</p>
              <p className="text-[10px] text-muted">{unread ? `${unread} unread` : 'All caught up'}</p>
            </div>
            <button
              type="button"
              onClick={markAll}
              disabled={!unread}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted hover:text-ink disabled:opacity-40"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          </div>
          <div className="max-h-[340px] overflow-y-auto">
            {isLoading ? (
              <div className="space-y-2 p-3">
                {[0, 1, 2].map((item) => (
                  <Skeleton key={item} className="h-16 w-full" />
                ))}
              </div>
            ) : !data?.notifications.length ? (
              <EmptyState icon={<Inbox className="h-5 w-5" />} title="No notifications yet" description="Donation and payout activity will appear here." />
            ) : (
              data.notifications.map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => void markRead(notification)}
                  className={cn(
                    'flex w-full gap-3 border-b border-white/[0.045] px-4 py-3 text-left transition-colors last:border-0 hover:bg-white/[0.03]',
                    !notification.readAt && 'bg-white/[0.05]',
                  )}
                >
                  <span className={cn('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', notification.readAt ? 'bg-white/15' : 'bg-[#F4F4F2]')} />
                  <span className="min-w-0">
                    <span className="block truncate text-[11px] font-semibold text-ink">{notification.title}</span>
                    <span className="mt-0.5 line-clamp-2 block text-[10px] leading-relaxed text-muted">{notification.body}</span>
                    <span className="mt-1 block text-[9px] text-muted/70">{timeAgo(notification.createdAt)}</span>
                  </span>
                </button>
              ))
            )}
          </div>
          <Link
            to={listPath}
            onClick={() => setOpen(false)}
            className="block border-t border-white/[0.07] py-2.5 text-center text-[10px] font-semibold text-ink hover:bg-white/[0.03]"
          >
            View all notifications
          </Link>
        </div>
      ) : null}
    </div>
  )
}
