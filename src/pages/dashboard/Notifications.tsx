import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Bell,
  BellRing,
  CheckCheck,
  Coins,
  CreditCard,
  HandCoins,
  Inbox,
  Mail,
  ShieldAlert,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react'
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Pagination,
  Skeleton,
} from '@/components/ui'
import { api, errorMessage, qs } from '@/lib/api'
import type { NotificationItem } from '@/lib/types'
import { useAuthStore } from '@/stores/auth'
import { cn, formatDateTime, timeAgo } from '@/lib/utils'

type NotificationResponse = {
  notifications: NotificationItem[]
  unread: number
  pagination: { page: number; pageSize: number; total: number; pages: number }
}

const typeMeta: Record<string, { icon: typeof Bell; tone: string }> = {
  DONATION: { icon: HandCoins, tone: 'bg-mint/12 text-[#8cebcc]' },
  PAYOUT: { icon: CreditCard, tone: 'bg-white/[0.06] text-ink' },
  MEDIA: { icon: BellRing, tone: 'bg-white/[0.06] text-ink' },
  ACHIEVEMENT: { icon: Trophy, tone: 'bg-amber-400/12 text-amber-300' },
  MODERATION: { icon: ShieldAlert, tone: 'bg-coral/12 text-[#ffb4a8]' },
  SYSTEM: { icon: Bell, tone: 'bg-white/[0.06] text-muted' },
  SUPPORTER: { icon: Users, tone: 'bg-white/[0.06] text-ink' },
  ACCOUNT: { icon: Mail, tone: 'bg-white/[0.06] text-ink' },
}

export function NotificationsPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((state) => state.user)
  const isAdmin = user?.role === 'ADMIN'
  const base = isAdmin ? '/admin' : '/creator'
  const [page, setPage] = useState(1)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [markingAll, setMarkingAll] = useState(false)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['notifications-page', isAdmin, page],
    queryFn: () => api.get<NotificationResponse>(`${base}/notifications${qs({ page, pageSize: 20 })}`),
  })

  const notifications = data?.notifications ?? []
  const unread = data?.unread ?? 0

  const markRead = async (notification: NotificationItem) => {
    if (notification.readAt || isAdmin) return
    setBusyId(notification.id)
    try {
      await api.patch(`/creator/notifications/${notification.id}/read`)
      await queryClient.invalidateQueries({ queryKey: ['notifications-page'] })
      await queryClient.invalidateQueries({ queryKey: ['notifications'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setBusyId(null)
    }
  }

  const markAll = async () => {
    setMarkingAll(true)
    try {
      await api.post(`${base}/notifications/read-all`)
      toast.success('All notifications marked as read.')
      await queryClient.invalidateQueries({ queryKey: ['notifications-page'] })
      await queryClient.invalidateQueries({ queryKey: ['notifications'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setMarkingAll(false)
    }
  }

  const remove = async (notification: NotificationItem) => {
    if (isAdmin) return
    setBusyId(notification.id)
    try {
      await api.delete(`/creator/notifications/${notification.id}`)
      toast.success('Notification deleted.')
      await queryClient.invalidateQueries({ queryKey: ['notifications-page'] })
      await queryClient.invalidateQueries({ queryKey: ['notifications'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description={isAdmin ? 'Platform operations updates: payouts, moderation, and important activity.' : 'Updates about donations, payouts, media shares, achievements, and community activity.'}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>Reload</Button>
            <Button size="sm" loading={markingAll} disabled={!unread} onClick={() => void markAll()} leftIcon={<CheckCheck className="h-3.5 w-3.5" />}>
              Mark all as read
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={unread ? 'brand' : 'neutral'}>{unread} unread</Badge>
        <span className="text-[10px] text-muted">{data?.pagination.total ?? 0} total notifications</span>
        {isAdmin ? <span className="text-[10px] text-muted">· Admins can only mark all as read</span> : null}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((item) => <Skeleton key={item} className="h-20 w-full rounded-2xl" />)}
        </div>
      ) : error ? (
        <div className="surface">
          <EmptyState
            icon={<Bell className="h-5 w-5" />}
            title="Failed to load notifications"
            description={error instanceof Error ? error.message : 'Please try again.'}
            action={<Button size="sm" variant="outline" onClick={() => void refetch()}>Reload</Button>}
          />
        </div>
      ) : !notifications.length ? (
        <div className="surface">
          <EmptyState icon={<Inbox className="h-5 w-5" />} title="Your inbox is empty" description="New notifications will appear here and via the bell icon." />
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((notification) => {
            const meta = typeMeta[notification.type] ?? typeMeta.SYSTEM
            const Icon = meta.icon
            return (
              <article
                key={notification.id}
                className={cn(
                  'surface flex items-start gap-3 p-3.5 transition-colors',
                  !notification.readAt && 'border-white/[0.16] bg-white/[0.05]',
                )}
              >
                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', meta.tone)}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-[12px] font-semibold text-ink">{notification.title}</p>
                    {!notification.readAt ? <span className="h-1.5 w-1.5 rounded-full bg-ink" /> : null}
                    <Badge tone="neutral" className="text-[8px]">{notification.type}</Badge>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">{notification.body}</p>
                  <p className="mt-1 text-[9px] text-muted/70" title={formatDateTime(notification.createdAt)}>{timeAgo(notification.createdAt)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {!notification.readAt ? (
                    <Button
                      variant="ghost"
                      size="xs"
                      loading={busyId === notification.id}
                      onClick={() => void markRead(notification)}
                      disabled={isAdmin}
                      title={isAdmin ? 'Use mark all as read' : 'Mark as read'}
                    >
                      Mark read
                    </Button>
                  ) : null}
                  {!isAdmin ? (
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => void remove(notification)} aria-label="Delete notification">
                      <Trash2 className="h-3.5 w-3.5 text-coral" />
                    </Button>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {data?.pagination ? (
        <div className="mt-4">
          <Pagination page={data.pagination.page} pages={data.pagination.pages} total={data.pagination.total} onChange={setPage} />
        </div>
      ) : null}
    </div>
  )
}
