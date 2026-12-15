import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Heart, ShieldCheck, Sparkles, Trophy } from 'lucide-react'
import { PublicContainer } from '@/components/PublicLayout'
import { AmbientBackground } from '@/components/AmbientBackground'
import { Avatar, Badge, Card, CardContent, EmptyState, Skeleton, buttonClasses } from '@/components/ui'
import { api } from '@/lib/api'
import type { CreatorPublic } from '@/lib/types'
import { formatDate, formatDateTime, formatIdr, timeAgo } from '@/lib/utils'

type PassportData = {
  passport: {
    id: string
    displayName: string
    isAnonymous: boolean
    totalAmount: number | null
    donationCount: number
    rank: number | null
    joinedAt: string
    lastSupportedAt: string
    level: { name: string; color: string; icon: string | null } | null
    achievements: Array<{ id: string; name: string; description: string; icon: string; color: string; unlockedAt: string }>
    recentSupport: Array<{ id: string; amountIdr: number; message: string | null; paidAt: string | null }>
  }
  creator: CreatorPublic
  privacyNote: string
}

export function PassportPage() {
  const { id = '' } = useParams()
  const { data, isLoading, error } = useQuery({
    queryKey: ['passport', id],
    queryFn: () => api.get<PassportData>(`/public/supporters/${id}`),
    enabled: Boolean(id),
  })

  if (isLoading) {
    return (
      <PublicContainer className="py-10">
        <Skeleton className="h-64 w-full rounded-3xl" />
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Skeleton className="h-52 w-full rounded-2xl" />
          <Skeleton className="h-52 w-full rounded-2xl" />
        </div>
      </PublicContainer>
    )
  }

  if (error || !data) {
    return (
      <PublicContainer className="py-24">
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" />}
          title="Passport unavailable"
          description="A supporter passport is created after the first confirmed donation. Private details are never published."
          action={
            <Link to="/explore" className={buttonClasses('primary', 'sm')}>
              Explore creators
            </Link>
          }
        />
      </PublicContainer>
    )
  }

  const { passport, creator } = data

  return (
    <div className="pb-20 pt-8">
      <PublicContainer>
        <Link
          to={`/@${creator.username}`}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to @{creator.username}
        </Link>

        <div className="relative mt-5 overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0E0E0E]/90 p-6 sm:p-8">
          <AmbientBackground intensity={1.15} light={1.1} fadeBottom={false} />
          <div className="relative flex flex-col items-start gap-6 sm:flex-row sm:items-center">
            <Avatar name={passport.displayName} size={84} ring className="border-4 border-charcoal" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Supporter passport</p>
                {passport.level ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.12] bg-white/[0.05] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-ink">
                    {passport.level.name}
                  </span>
                ) : null}
              </div>
              <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{passport.displayName}</h1>
              <p className="mt-1 text-[11px] text-muted">
                Supporting{' '}
                <Link to={`/@${creator.username}`} className="font-semibold text-ink underline-offset-2 hover:underline">
                  @{creator.username}
                </Link>{' '}
                since {formatDate(passport.joinedAt)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone="neutral">
                  <Heart className="h-3 w-3 text-coral" />
                  {passport.donationCount} donations
                </Badge>
                {passport.rank ? (
                  <Badge tone="brand">
                    <Trophy className="h-3 w-3" />
                    Rank #{passport.rank}
                  </Badge>
                ) : null}
                <Badge tone="success">
                  <Sparkles className="h-3 w-3" />
                  {passport.achievements.length} achievements
                </Badge>
              </div>
            </div>
            {passport.totalAmount !== null ? (
              <div className="w-full rounded-2xl border border-white/[0.08] bg-black/35 p-4 backdrop-blur sm:w-auto sm:min-w-[190px]">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">Total support</p>
                <p className="mt-1 font-display text-2xl font-extrabold tracking-tight text-ink">{formatIdr(passport.totalAmount)}</p>
                <p className="mt-1 text-[9px] text-muted">Last supported {timeAgo(passport.lastSupportedAt)}</p>
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_.72fr]">
          <div className="space-y-4">
            <Card>
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                    <Trophy className="h-4 w-4 text-muted" />
                    Achievements
                  </h2>
                  <p className="mt-1 text-[10px] text-muted">Unlocked automatically from total support, donation count, and milestones.</p>
                </div>
                <Badge tone="neutral">{passport.achievements.length}</Badge>
              </div>
              <CardContent className="pt-4">
                {passport.achievements.length ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {passport.achievements.map((achievement) => (
                      <div key={achievement.id} className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-ink">
                          <Trophy className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-semibold text-ink">{achievement.name}</p>
                          <p className="mt-0.5 line-clamp-2 text-[9px] leading-relaxed text-muted">{achievement.description}</p>
                          <p className="mt-1 text-[8px] text-muted/70">{formatDate(achievement.unlockedAt)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={<Trophy className="h-5 w-5" />}
                    title="No achievements yet"
                    description="The next donation could unlock the first badge."
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                    <Heart className="h-4 w-4 text-muted" />
                    Support history
                  </h2>
                  <p className="mt-1 text-[10px] text-muted">Only confirmed donations are shown.</p>
                </div>
              </div>
              <CardContent className="pt-2">
                {passport.recentSupport.length ? (
                  <div className="divide-y divide-white/[0.055]">
                    {passport.recentSupport.map((support) => (
                      <div key={support.id} className="flex items-start justify-between gap-3 py-3">
                        <div className="min-w-0">
                          {support.message ? (
                            <p className="text-[11px] leading-relaxed text-ink">“{support.message}”</p>
                          ) : (
                            <p className="text-[11px] text-muted">Support without a message</p>
                          )}
                          <p className="mt-1 text-[9px] text-muted">{support.paidAt ? formatDateTime(support.paidAt) : '—'}</p>
                        </div>
                        <p className="shrink-0 text-[11px] font-bold text-ink">{formatIdr(support.amountIdr)}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon={<Heart className="h-5 w-5" />} title="No history yet" />
                )}
              </CardContent>
            </Card>
          </div>

          <aside className="space-y-4">
            <Card>
              <CardContent>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Supporter level</p>
                {passport.level ? (
                  <div className="mt-3 flex items-center gap-2.5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.05] text-ink">
                      <Sparkles className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-ink">{passport.level.name}</p>
                      <p className="text-[10px] text-muted">Based on cumulative support</p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-[10px] leading-relaxed text-muted">
                    Supporter levels come from cumulative confirmed support.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent>
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                  <ShieldCheck className="h-3.5 w-3.5 text-mint" />
                  Privacy
                </p>
                <p className="mt-2 text-[10px] leading-relaxed text-muted">{data.privacyNote}</p>
              </CardContent>
            </Card>

            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">About passports</p>
              <p className="mt-2 text-[10px] leading-relaxed text-muted">
                A passport is a shareable public record of support. Emails, anonymous amounts, and payment details are never
                displayed.
              </p>
              <div className="mt-3 flex items-center gap-1.5 text-[9px] text-muted/70">
                <CalendarDays className="h-3 w-3" />
                Created {formatDate(passport.joinedAt)}
              </div>
            </div>
          </aside>
        </div>
      </PublicContainer>
    </div>
  )
}
