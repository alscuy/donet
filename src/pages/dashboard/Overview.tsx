import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Coins,
  ExternalLink,
  HandCoins,
  Heart,
  Layers,
  ListMusic,
  Radio,
  Sparkles,
  Target,
  Trophy,
  Users,
} from 'lucide-react'
import { PageHeader, StatCard, Progress, Avatar, EmptyState, Button, Segmented, Skeleton, StatusBadge } from '@/components/ui'
import { SparkArea } from '@/components/Charts'
import { SectionCard, QueryState } from '@/components/DataTable'
import { api } from '@/lib/api'
import type { DashboardData } from '@/lib/types'
import { formatDate, formatIdr, formatNumber, percent, timeAgo } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth'

const periods = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'month', label: 'This month' },
] as const

export function OverviewPage() {
  const [period, setPeriod] = useState<string>('30d')
  const user = useAuthStore((state) => state.user)
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard', period],
    queryFn: () => api.get<DashboardData>(`/creator/dashboard?period=${period}`),
  })

  const stats = data?.stats
  const chartPoints = (data?.income.series ?? []).map((point) => ({
    label: new Date(point.date).toLocaleDateString(undefined, { day: '2-digit', month: 'short' }),
    value: point.amount,
  }))

  return (
    <div>
      <PageHeader
        eyebrow="Creator workspace"
        title={`Welcome back, ${user?.creator?.displayName ?? user?.name ?? 'Creator'}`}
        description="A snapshot of donation performance, community activity, media queue, and wallet balance."
        actions={
          <>
            <Segmented size="sm" value={period} onChange={setPeriod} options={periods.map((item) => ({ value: item.value, label: item.label }))} />
            {user?.creator?.username ? (
              <Link
                to={`/@${user.creator.username}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] px-3.5 py-2 text-xs font-semibold text-ink hover:bg-white/[0.05]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Public creator page
              </Link>
            ) : null}
          </>
        }
      />

      {error ? (
        <div className="surface mb-5 p-4 text-xs text-muted">
          Could not load the dashboard: {error instanceof Error ? error.message : 'Please try again'}.
          <Button variant="ghost" size="sm" className="ml-2" onClick={() => void refetch()}>
            Refresh
          </Button>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading ? (
          [0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-28 w-full rounded-2xl" />)
        ) : (
          <>
            <StatCard
              label={`Donations · ${data?.period.label ?? 'Last 30 days'}`}
              value={formatIdr(stats?.rangeDonations ?? 0)}
              hint={`${stats?.rangeCount ?? 0} transactions`}
              trend={stats?.changePercent}
              icon={<HandCoins className="h-4 w-4" />}
            />
            <StatCard
              label="Donations today"
              value={formatIdr(stats?.todayDonations ?? 0)}
              hint={`${stats?.todayCount ?? 0} transactions`}
              tone="mint"
              icon={<Coins className="h-4 w-4" />}
            />
            <StatCard
              label="Active supporters"
              value={formatNumber(stats?.supporterCount ?? 0)}
              hint={`${stats?.newSupporters ?? 0} new in this period`}
              icon={<Users className="h-4 w-4" />}
            />
            <StatCard
              label="Average donation"
              value={formatIdr(stats?.averageDonation ?? 0)}
              hint={`${stats?.totalTransactions ?? 0} all-time transactions`}
              tone="coral"
              icon={<Sparkles className="h-4 w-4" />}
            />
          </>
        )}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_.75fr]">
        <SectionCard
          title="Support trend"
          description={data ? `${data.period.label} · ${formatDate(data.period.from)} – ${formatDate(data.period.to)}` : 'Loading data…'}
          action={<span className="rounded-full border border-white/[0.1] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-muted">IDR</span>}
          contentClassName="pt-4"
        >
          {isLoading ? <Skeleton className="h-[200px] w-full" /> : <SparkArea points={chartPoints} height={190} />}
          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-white/[0.06] pt-4 sm:grid-cols-4">
            <MiniStat label="All-time total" value={formatIdr(stats?.totalDonations ?? 0)} />
            <MiniStat label="This month" value={formatIdr(stats?.monthDonations ?? 0)} />
            <MiniStat label="Transactions in period" value={formatNumber(stats?.rangeCount ?? 0)} />
            <MiniStat label="Previous period" value={formatIdr(stats?.previousRangeDonations ?? 0)} />
          </div>
        </SectionCard>

        <SectionCard
          title="Wallet"
          description="Balances follow the append-only ledger."
          action={
            <Link to="/dashboard/wallet" className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink/80 hover:underline">
              Manage <ArrowRight className="h-3 w-3" />
            </Link>
          }
          contentClassName="pt-2"
        >
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5">
            <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">Available balance</p>
            <p className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{formatIdr(data?.wallet?.availableBalance ?? 0)}</p>
            <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
              <span>Pending {formatIdr(data?.wallet?.pendingBalance ?? 0)}</span>
              <span>Reserved {formatIdr(data?.wallet?.reservedBalance ?? 0)}</span>
            </div>
          </div>
          <div className="mt-2 space-y-1">
            <Row label="Total earned" value={formatIdr(data?.wallet?.totalEarned ?? 0)} />
            <Row label="Total withdrawn" value={formatIdr(data?.wallet?.totalWithdrawn ?? 0)} />
            <Row label="Pending payouts" value={`${data?.payout.pendingRequests ?? 0} requests`} />
          </div>
          <div className="mt-3 rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5 text-[9px] leading-relaxed text-muted">
            Pending funds settle to your available balance after the gateway confirms payment. Withdrawals start at Rp50,000 to a verified bank account.
          </div>
          {data?.payout.latest ? (
            <div className="mt-2 flex items-center justify-between rounded-lg border border-white/[0.07] px-2.5 py-2 text-[10px]">
              <span className="text-muted">Latest payout</span>
              <span className="flex items-center gap-1.5 font-semibold text-ink">
                {formatIdr(data.payout.latest.amount)}
                <StatusBadge status={data.payout.latest.status} />
              </span>
            </div>
          ) : null}
        </SectionCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_.9fr]">
        <SectionCard
          title="Recent donations"
          description="Confirmed transactions only."
          action={
            <Link to="/dashboard/donations" className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink/80 hover:underline">
              All donations <ArrowRight className="h-3 w-3" />
            </Link>
          }
          contentClassName="pt-2"
        >
          <QueryState loading={isLoading} error={error} empty={!data?.recentDonations.length} emptyTitle="No donations yet" emptyDescription="Share your donation page while you are live to start receiving support." onRetry={() => void refetch()} rows={4} columns={3}>
            <div className="divide-y divide-white/[0.055]">
              {data?.recentDonations.map((donation) => (
                <div key={donation.id} className="flex items-start gap-3 py-3">
                  <Avatar name={donation.isAnonymous ? 'Anonymous' : donation.donorName} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="text-[11px] font-semibold text-ink">{donation.isAnonymous ? 'Anonymous' : donation.donorName}</p>
                      {donation.supporterLevel ? <span className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-[8px] font-semibold text-muted">{donation.supporterLevel}</span> : null}
                      {donation.media ? <span className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-[8px] font-semibold text-muted">Media</span> : null}
                      <span className="text-[9px] text-muted">{timeAgo(donation.paidAt ?? donation.createdAt)}</span>
                    </div>
                    {donation.message ? <p className="mt-0.5 line-clamp-1 text-[10px] italic text-muted">“{donation.message}”</p> : null}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[11px] font-bold text-ink">{formatIdr(donation.amountIdr)}</p>
                    {donation.originalCurrency !== 'IDR' ? <p className="text-[8px] text-muted">{donation.originalCurrency}</p> : null}
                  </div>
                </div>
              ))}
            </div>
          </QueryState>
        </SectionCard>

        <div className="space-y-4">
          <SectionCard
            title="Live status"
            description="Overlays and the media queue."
            contentClassName="pt-3"
          >
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
              <div className="flex items-center gap-2.5">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${data?.overlay.online ? 'border border-mint/20 bg-mint/10 text-mint' : 'bg-white/[0.06] text-muted'}`}>
                  <Radio className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold text-ink">{data?.overlay.online ? 'Overlay connected' : 'Overlay offline'}</p>
                  <p className="text-[9px] text-muted">{data?.overlay.tokenCount ?? 0} active tokens</p>
                </div>
              </div>
              <Link to="/dashboard/overlays" className="text-[10px] font-semibold text-ink/80 hover:underline">Studio</Link>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <MediaCount label="Pending" value={data?.media.pending ?? 0} tone="text-amber-300" />
              <MediaCount label="Approved" value={data?.media.approved ?? 0} tone="text-mint" />
              <MediaCount label="Played" value={data?.media.played ?? 0} tone="text-ink" />
              <MediaCount label="Rejected" value={data?.media.rejected ?? 0} tone="text-coral" />
            </div>
            <div className="mt-2.5 space-y-1.5">
              {data?.media.queue.slice(0, 2).map((item) => (
                <div key={item.id} className="flex items-center gap-2 rounded-lg border border-white/[0.06] px-2 py-1.5">
                  <ListMusic className="h-3 w-3 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate text-[10px] text-ink">{item.media.title ?? 'Media request'}</span>
                  <StatusBadge status={item.status} />
                </div>
              ))}
            </div>
            <Link to="/dashboard/media" className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-ink/80 hover:underline">
              Manage media <ArrowRight className="h-3 w-3" />
            </Link>
          </SectionCard>

          <SectionCard
            title="Top supporters"
            description="Based on total support."
            action={<Link to="/dashboard/supporters" className="text-[10px] font-semibold text-ink/80 hover:underline">All</Link>}
            contentClassName="pt-2"
          >
            {data?.topSupporters.length ? (
              <div className="space-y-2.5">
                {data.topSupporters.map((supporter, index) => (
                  <div key={supporter.id} className="flex items-center gap-2.5">
                    <span className={`w-4 text-center text-[10px] font-bold ${index === 0 ? 'text-ink' : 'text-muted'}`}>{index + 1}</span>
                    <Avatar name={supporter.displayName} size={28} />
                    <div className="min-w-0 flex-1">
                      <Link to={`/passport/${supporter.id}`} className="block truncate text-[11px] font-semibold text-ink hover:underline">{supporter.displayName}</Link>
                      <p className="text-[9px] text-muted">{supporter.level?.name ?? 'Supporter'} · {supporter.donationCount} donations</p>
                    </div>
                    <span className="shrink-0 text-[10px] font-bold text-ink">{formatIdr(supporter.totalAmount, true)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon={<Users className="h-5 w-5" />} title="No supporters yet" />
            )}
          </SectionCard>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <SectionCard
          title="Active goals"
          description="Progress is calculated automatically from confirmed donations."
          action={<Link to="/dashboard/goals" className="text-[10px] font-semibold text-ink/80 hover:underline">Manage</Link>}
          contentClassName="pt-3"
        >
          {data?.goals.length ? (
            <div className="space-y-3">
              {data.goals.map((goal) => {
                const progress = percent(goal.currentAmount, goal.targetAmount)
                return (
                  <div key={goal.id} className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[11px] font-semibold text-ink">{goal.title}</p>
                      <span className="text-[10px] font-bold text-ink">{Math.round(progress)}%</span>
                    </div>
                    <Progress value={progress} className="mt-1.5" size="sm" />
                    <div className="mt-1 flex justify-between text-[9px] text-muted">
                      <span>{formatIdr(goal.currentAmount)}</span>
                      <span>of {formatIdr(goal.targetAmount)}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState icon={<Target className="h-5 w-5" />} title="No active goals" description="Create a goal to give supporters a clear target." />
          )}
        </SectionCard>

        <SectionCard
          title="Community achievements"
          description={`${data?.achievements.totalUnlocked ?? 0} achievements unlocked by supporters.`}
          action={<Link to="/dashboard/achievements" className="text-[10px] font-semibold text-ink/80 hover:underline">Manage</Link>}
          contentClassName="pt-3"
        >
          {data?.achievements.showcase.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {data.achievements.showcase.map((achievement) => (
                <div key={achievement.id} className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-ink">
                    <Trophy className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-semibold text-ink">{achievement.name}</p>
                    <p className="mt-0.5 text-[9px] text-muted">{achievement.unlockCount} supporters unlocked</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={<Trophy className="h-5 w-5" />} title="No achievements yet" />
          )}
        </SectionCard>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <QuickLink to="/dashboard/overlays" icon={<Layers className="h-4 w-4" />} title="Overlay studio" description="Nine overlays ready for OBS." />
        <QuickLink to="/dashboard/wallet" icon={<Banknote className="h-4 w-4" />} title="Payouts" description="Request a withdrawal to a verified account." />
        <QuickLink to="/dashboard/engagement" icon={<Heart className="h-4 w-4" />} title="Engagement" description="Polls, challenges, and alerts." />
      </div>
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</p>
      <p className="mt-0.5 truncate text-[11px] font-bold text-ink">{value}</p>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-white/[0.055] py-2 text-[10px] last:border-0">
      <span className="text-muted">{label}</span>
      <span className="font-semibold text-ink">{value}</span>
    </div>
  )
}

function MediaCount({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
      <p className={`text-sm font-bold ${tone}`}>{value}</p>
      <p className="text-[9px] text-muted">{label}</p>
    </div>
  )
}

function QuickLink({ to, icon, title, description }: { to: string; icon: React.ReactNode; title: string; description: string }) {
  return (
    <Link to={to} className="group flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-surface p-4 transition-colors hover:border-white/[0.2]">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.04] text-ink">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-ink">{title}</p>
        <p className="text-[9px] text-muted">{description}</p>
      </div>
      <ArrowUpRight className="ml-auto h-3.5 w-3.5 shrink-0 text-muted transition-colors group-hover:text-ink" />
    </Link>
  )
}
