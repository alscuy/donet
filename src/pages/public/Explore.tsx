import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, BadgeCheck, Search, Users } from 'lucide-react'
import { PublicContainer } from '@/components/PublicLayout'
import { AmbientBackground } from '@/components/AmbientBackground'
import { Avatar, Badge, buttonClasses, EmptyState, Input, Progress, Select, Skeleton } from '@/components/ui'
import { api } from '@/lib/api'
import type { CreatorPublic } from '@/lib/types'
import { cn, formatCompactMoney, percent } from '@/lib/utils'

type CreatorDirectoryItem = CreatorPublic & {
  totalRaised: number
  donationCount: number
  supporterCount: number
  activeGoal: { id: string; title: string; currentAmount: number; targetAmount: number; endDate: string | null } | null
}

type Sort = 'featured' | 'raised' | 'supporters' | 'newest'

export function ExplorePage() {
  const { data, isLoading } = useQuery({
    queryKey: ['creators', 'directory'],
    queryFn: () => api.get<{ creators: CreatorDirectoryItem[] }>('/creators'),
  })
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('ALL')
  const [sort, setSort] = useState<Sort>('featured')

  const creators = data?.creators ?? []
  const categories = useMemo(() => {
    const set = new Set(creators.map((creator) => creator.category).filter((value): value is string => Boolean(value)))
    return ['ALL', ...Array.from(set).slice(0, 8)]
  }, [creators])

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase()
    const list = creators.filter((creator) => {
      if (category !== 'ALL' && creator.category !== category) return false
      if (!search) return true
      return (
        creator.displayName.toLowerCase().includes(search) ||
        creator.username.toLowerCase().includes(search) ||
        (creator.category ?? '').toLowerCase().includes(search)
      )
    })
    return [...list].sort((a, b) => {
      if (sort === 'raised') return b.totalRaised - a.totalRaised
      if (sort === 'supporters') return b.supporterCount - a.supporterCount
      if (sort === 'newest') return new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
      return Number(b.isFeatured) - Number(a.isFeatured) || b.totalRaised - a.totalRaised
    })
  }, [creators, query, category, sort])

  return (
    <div className="pb-20">
      <section className="relative overflow-hidden border-b border-white/[0.06] py-14">
        <AmbientBackground intensity={1} light={1} fadeBottom={false} />
        <PublicContainer className="relative">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-muted">Creator directory</p>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.04em] text-ink sm:text-[42px]">
              Find creators worth supporting.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Browse public donation pages, see active goals, and send support directly. Every checkout runs securely over
              QRIS and settles in Indonesian Rupiah.
            </p>
          </div>

          <div className="mx-auto mt-8 flex max-w-2xl flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by name, username, or category…"
                className="h-11 pl-10"
                aria-label="Search creators"
              />
            </div>
            <Select
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              className="h-11 sm:w-[190px]"
              aria-label="Sort creators"
            >
              <option value="featured">Most relevant</option>
              <option value="raised">Most raised</option>
              <option value="supporters">Most supporters</option>
              <option value="newest">Newest</option>
            </Select>
          </div>

          {categories.length > 1 ? (
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {categories.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-[10px] font-semibold transition-colors',
                    category === item
                      ? 'border-white/60 bg-[#F4F4F2] text-[#0B0B0B]'
                      : 'border-white/[0.08] bg-white/[0.02] text-muted hover:border-white/[0.16] hover:text-ink',
                  )}
                >
                  {item === 'ALL' ? 'All categories' : item}
                </button>
              ))}
            </div>
          ) : null}
        </PublicContainer>
      </section>

      <PublicContainer className="pt-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-muted">
            Showing <strong className="font-semibold text-ink">{filtered.length}</strong>{' '}
            {filtered.length === 1 ? 'creator' : 'creators'}
          </p>
          <p className="flex items-center gap-1.5 text-[10px] font-semibold text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-mint" />
            Public pages are active and accepting support
          </p>
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div key={item} className="rounded-2xl border border-white/[0.07] bg-surface p-4">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="mt-4 h-4 w-1/2" />
                <Skeleton className="mt-2 h-3 w-1/3" />
                <Skeleton className="mt-4 h-10 w-full" />
              </div>
            ))}
          </div>
        ) : !filtered.length ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No creators match that search"
            description="Try another keyword or category. Creator pages only appear here when they are public and accepting support."
            action={
              <button
                type="button"
                className={buttonClasses('outline', 'sm')}
                onClick={() => {
                  setQuery('')
                  setCategory('ALL')
                }}
              >
                Clear filters
              </button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((creator) => (
              <Link
                key={creator.id}
                to={`/@${creator.username}`}
                className="group overflow-hidden rounded-2xl border border-white/[0.07] bg-surface transition-all duration-300 hover:-translate-y-0.5 hover:border-white/[0.2] hover:shadow-card"
              >
                <div className="relative h-28 overflow-hidden bg-[#111]">
                  {creator.bannerUrl ? (
                    <img
                      src={creator.bannerUrl}
                      alt=""
                      className="h-full w-full object-cover opacity-55 grayscale transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="dot-grid h-full w-full opacity-40" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/25 to-transparent" />
                  <div className="absolute right-3 top-3 flex gap-1.5">
                    {creator.isFeatured ? <Badge tone="brand">Featured</Badge> : null}
                    {creator.isVerified ? (
                      <Badge tone="neutral">
                        <BadgeCheck className="h-3 w-3" />
                        Verified
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <div className="relative px-4 pb-4">
                  <div className="-mt-8 mb-3 flex items-end justify-between">
                    <Avatar src={creator.avatarUrl} name={creator.displayName} size={58} className="border-4 border-surface" />
                    <span className="rounded-full border border-white/[0.07] bg-white/[0.04] px-2.5 py-1 text-[9px] font-semibold text-muted">
                      {creator.category ?? 'Creator'}
                    </span>
                  </div>
                  <p className="truncate font-display text-sm font-bold text-ink">{creator.displayName}</p>
                  <p className="text-[10px] text-muted">@{creator.username}</p>
                  <p className="mt-2 line-clamp-2 min-h-[32px] text-[11px] leading-relaxed text-muted">
                    {creator.bio ?? 'Support this creator through their DONET page.'}
                  </p>

                  {creator.activeGoal ? (
                    <div className="mt-3 rounded-xl border border-white/[0.06] bg-white/[0.025] p-2.5">
                      <div className="flex items-center justify-between gap-2 text-[9px]">
                        <span className="truncate text-muted">{creator.activeGoal.title}</span>
                        <span className="shrink-0 font-semibold text-ink">
                          {Math.round(percent(creator.activeGoal.currentAmount, creator.activeGoal.targetAmount))}%
                        </span>
                      </div>
                      <Progress
                        value={percent(creator.activeGoal.currentAmount, creator.activeGoal.targetAmount)}
                        size="sm"
                        className="mt-1.5"
                      />
                    </div>
                  ) : (
                    <div className="mt-3 rounded-xl border border-dashed border-white/[0.07] p-2.5 text-center text-[9px] text-muted">
                      Accepts general donations
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3">
                    <div className="flex gap-4 text-[9px] text-muted">
                      <span>
                        <strong className="block text-[11px] font-bold text-ink">{formatCompactMoney(creator.totalRaised)}</strong>
                        raised
                      </span>
                      <span>
                        <strong className="flex items-center gap-1 text-[11px] font-bold text-ink">
                          <Users className="h-3 w-3" />
                          {creator.supporterCount}
                        </strong>
                        supporters
                      </span>
                    </div>
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-muted transition-colors group-hover:bg-[#F4F4F2] group-hover:text-[#0B0B0B]">
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </PublicContainer>
    </div>
  )
}
