import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  HandCoins,
  ShieldAlert,
  TrendingUp,
  Users,
  Webhook,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
} from '@/components/ui'
import { SparkArea } from '@/components/Charts'
import { DataTable, SectionCard, TableRow, TableScroll, TableShell, Td, Th } from '@/components/DataTable'
import { api } from '@/lib/api'
import { formatDate, formatIdr, formatNumber, timeAgo } from '@/lib/utils'

type AdminStats = {
  totalUsers: number
  totalCreators: number
  totalDonations: number
  totalDonationCount: number
  totalPayments: number
  failedPayments: number
  totalPayout: number
  totalPayoutCount: number
  platformRevenue: number
  pendingWithdrawals: number
  pendingWithdrawalAmount: number
  pendingMedia: number
  openReports: number
  webhookFailures: number
  donationsToday: number
}

type AdminOverviewResponse = {
  stats: AdminStats
  chart: Array<{ date: string; amount: number }>
  recentPayments: Array<{
    id: string
    provider: string
    providerRef: string
    grossAmount: number
    platformFee: number
    status: string
    settlementStatus: string
    createdAt: string
    donor: string
    donorEmail: string
    reference: string
    creator: { username: string; displayName: string }
  }>
  recentUsers: Array<{ id: string; name: string; email: string; role: string; createdAt: string; emailVerifiedAt: string | null }>
  recentDonations: Array<{
    id: string
    reference: string
    donorName: string
    amountIdr: number
    status: string
    createdAt: string
    creator: { username: string; displayName: string }
  }>
}

export function AdminOverviewPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: () => api.get<AdminOverviewResponse>('/admin/stats'),
    refetchInterval: 60_000,
  })

  const stats = data?.stats
  const chartPoints = (data?.chart ?? []).map((point) => ({
    label: new Date(point.date).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
    value: point.amount,
  }))

  const alerts = [
    stats?.pendingWithdrawals ? { label: 'Pending payouts', value: `${stats.pendingWithdrawals} · ${formatIdr(stats.pendingWithdrawalAmount)}`, to: '/admin/payouts', icon: Banknote, tone: 'text-amber-300' } : null,
    stats?.pendingMedia ? { label: 'Media awaiting moderation', value: `${stats.pendingMedia} requests`, to: '/admin/media', icon: ShieldAlert, tone: 'text-ink' } : null,
    stats?.openReports ? { label: 'Open reports', value: `${stats.openReports} reports`, to: '/admin/reports', icon: AlertTriangle, tone: 'text-coral' } : null,
    stats?.webhookFailures ? { label: 'Failed webhooks', value: `${stats.webhookFailures} events`, to: '/admin/webhooks', icon: Webhook, tone: 'text-ink' } : null,
  ].filter(Boolean) as Array<{ label: string; value: string; to: string; icon: typeof Banknote; tone: string }>

  return (
    <div>
      <PageHeader
        eyebrow="Admin workspace"
        title="Platform operations"
        description="Monitor donation volume, payment health, moderation queues, and creator payouts."
        actions={
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Reload
          </Button>
        }
      />

      {error ? (
        <div className="surface mb-4 p-4 text-xs text-muted">Failed to load admin data: {error instanceof Error ? error.message : 'Try again.'}</div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading ? (
          [0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-28 w-full rounded-2xl" />)
        ) : (
          <>
            <StatCard label="Total donations" value={formatIdr(stats?.totalDonations ?? 0)} hint={`${formatNumber(stats?.totalDonationCount ?? 0)} successful transactions`} icon={<HandCoins className="h-4 w-4" />} />
            <StatCard label="Platform revenue" value={formatIdr(stats?.platformRevenue ?? 0)} hint="Accumulated platform fees" tone="mint" icon={<TrendingUp className="h-4 w-4" />} />
            <StatCard label="Donations today" value={formatIdr(stats?.donationsToday ?? 0)} hint="Since 00:00 server time" tone="brand" icon={<CreditCard className="h-4 w-4" />} />
            <StatCard label="Users" value={formatNumber(stats?.totalUsers ?? 0)} hint={`${formatNumber(stats?.totalCreators ?? 0)} registered creators`} tone="brand" icon={<Users className="h-4 w-4" />} />
          </>
        )}
      </div>

      {alerts.length ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {alerts.map((alert) => {
            const Icon = alert.icon
            return (
              <Link key={alert.to} to={alert.to} className="surface flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-white/[0.03]">
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.05] ${alert.tone}`}><Icon className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[10px] text-muted">{alert.label}</p>
                  <p className="truncate text-[11px] font-semibold text-ink">{alert.value}</p>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-muted" />
              </Link>
            )
          })}
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.45fr_.85fr]">
        <SectionCard
          title="30-day donation volume"
          description="Successful donations, grouped by day."
          action={<Badge tone="brand">{formatIdr(stats?.totalDonations ?? 0, true)} total</Badge>}
          contentClassName="pt-4"
        >
          {isLoading ? <Skeleton className="h-56 w-full rounded-xl" /> : <SparkArea points={chartPoints} height={230} />}
        </SectionCard>

        <SectionCard
          title="Financial summary"
          description="Payouts and payments that need attention."
          contentClassName="space-y-2 pt-3"
        >
          <SummaryRow label="Total completed payouts" value={formatIdr(stats?.totalPayout ?? 0)} hint={`${stats?.totalPayoutCount ?? 0} payouts`} />
          <SummaryRow label="Awaiting payout" value={String(stats?.pendingWithdrawals ?? 0)} hint={formatIdr(stats?.pendingWithdrawalAmount ?? 0)} tone="text-amber-300" />
          <SummaryRow label="Total payments" value={String(stats?.totalPayments ?? 0)} hint={`${stats?.failedPayments ?? 0} failed/expired`} />
          <SummaryRow label="Pending media" value={String(stats?.pendingMedia ?? 0)} hint="Needs moderation" tone="text-ink" />
          <SummaryRow label="Open reports" value={String(stats?.openReports ?? 0)} hint="Open or under review" tone="text-coral" />
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Link to="/admin/payments" className="rounded-xl border border-white/[0.08] px-3 py-2 text-center text-[10px] font-semibold text-ink hover:bg-white/[0.04]">Payments</Link>
            <Link to="/admin/payouts" className="rounded-xl border border-white/[0.08] px-3 py-2 text-center text-[10px] font-semibold text-ink hover:bg-white/[0.04]">Payouts</Link>
          </div>
        </SectionCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.45fr_.85fr]">
        <SectionCard
          title="Recent payments"
          description="Latest gateway transactions, including settlement status."
          action={<Link to="/admin/payments" className="text-[10px] font-semibold text-ink hover:underline">View all</Link>}
          contentClassName="p-0"
        >
          {isLoading ? (
            <div className="space-y-2 p-4">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-10 w-full" />)}</div>
          ) : !data?.recentPayments.length ? (
            <EmptyState icon={<CreditCard className="h-5 w-5" />} title="No payments yet" description="Transactions will appear after a donor starts checkout." />
          ) : (
            <TableShell className="rounded-none border-0 bg-transparent">
              <TableScroll>
                <DataTable>
                  <thead>
                    <tr>
                      <Th>Donor</Th>
                      <Th>Creator</Th>
                      <Th className="text-right">Amount</Th>
                      <Th>Status</Th>
                      <Th>Settlement</Th>
                      <Th>Time</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentPayments.map((payment) => (
                      <TableRow key={payment.id}>
                        <Td>
                          <p className="text-[11px] font-semibold text-ink">{payment.donor}</p>
                          <p className="text-[9px] text-muted">{payment.donorEmail}</p>
                        </Td>
                        <Td>
                          <Link to={`/@${payment.creator.username}`} target="_blank" className="text-[10px] text-ink hover:underline">@{payment.creator.username}</Link>
                          <p className="font-mono text-[8px] text-muted">{payment.reference}</p>
                        </Td>
                        <Td className="text-right font-mono text-[10px] font-semibold text-ink">{formatIdr(payment.grossAmount)}</Td>
                        <Td><StatusBadge status={payment.status} /></Td>
                        <Td><Badge tone={payment.settlementStatus === 'SETTLED' ? 'success' : 'warning'} className="text-[8px]">{payment.settlementStatus}</Badge></Td>
                        <Td className="whitespace-nowrap text-[9px] text-muted">{timeAgo(payment.createdAt)}</Td>
                      </TableRow>
                    ))}
                  </tbody>
                </DataTable>
              </TableScroll>
            </TableShell>
          )}
        </SectionCard>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5"><Users className="h-4 w-4 text-muted" /> New users</CardTitle>
              <Link to="/admin/users" className="text-[10px] font-semibold text-ink hover:underline">All</Link>
            </CardHeader>
            <CardContent className="pt-2">
              {isLoading ? (
                <div className="space-y-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-10 w-full" />)}</div>
              ) : !data?.recentUsers.length ? (
                <p className="py-3 text-[10px] text-muted">No users yet.</p>
              ) : (
                <div className="divide-y divide-white/[0.055]">
                  {data.recentUsers.map((user) => (
                    <div key={user.id} className="flex items-center gap-2.5 py-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.08] text-[9px] font-bold text-ink">{user.name.slice(0, 2).toUpperCase()}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-semibold text-ink">{user.name}</p>
                        <p className="truncate text-[9px] text-muted">{user.email}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <Badge tone={user.role === 'ADMIN' ? 'coral' : 'brand'} className="text-[8px]">{user.role}</Badge>
                        <p className="mt-1 text-[8px] text-muted">{formatDate(user.createdAt, { month: 'short', day: '2-digit' })}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-mint" /> Latest donations</CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              {isLoading ? (
                <div className="space-y-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-10 w-full" />)}</div>
              ) : !data?.recentDonations.length ? (
                <p className="py-3 text-[10px] text-muted">No donations yet.</p>
              ) : (
                <div className="divide-y divide-white/[0.055]">
                  {data.recentDonations.map((donation) => (
                    <div key={donation.id} className="flex items-center gap-2 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-[10px] font-semibold text-ink">{donation.donorName}</p>
                          <StatusBadge status={donation.status} className="text-[7px]" />
                        </div>
                        <p className="truncate text-[9px] text-muted">@{donation.creator.username} · {timeAgo(donation.createdAt)}</p>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] font-semibold text-mint">{formatIdr(donation.amountIdr)}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

function SummaryRow({ label, value, hint, tone = 'text-ink' }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
      <div className="min-w-0">
        <p className="text-[10px] text-muted">{label}</p>
        {hint ? <p className="text-[8px] text-muted/70">{hint}</p> : null}
      </div>
      <span className={`shrink-0 text-[11px] font-bold ${tone}`}>{value}</span>
    </div>
  )
}
