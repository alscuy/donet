import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ExternalLink, Search, Users } from 'lucide-react'
import { PageHeader, Avatar, Badge, Button, EmptyState, Input, Pagination, Skeleton } from '@/components/ui'
import { DataTable, QueryState, TableRow, TableScroll, TableShell, Td, Th } from '@/components/DataTable'
import { api, qs } from '@/lib/api'
import { formatDate, formatIdr, formatNumber, timeAgo } from '@/lib/utils'

type Supporter = {
  id: string
  displayName: string
  isAnonymous: boolean
  totalAmount: number
  donationCount: number
  firstSupportedAt: string
  lastSupportedAt: string
  achievements: number
  level: { name: string; color: string; icon: string | null } | null
}

type SupportersResponse = {
  supporters: Supporter[]
  pagination: { page: number; pageSize: number; total: number; pages: number }
}

export function SupportersPage() {
  const [page, setPage] = useState(1)
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['supporters', page],
    queryFn: () => api.get<SupportersResponse>(`/creator/supporters${qs({ page, pageSize: 20 })}`),
  })

  const totalAmount = (data?.supporters ?? []).reduce((sum, supporter) => sum + supporter.totalAmount, 0)

  return (
    <div>
      <PageHeader
        title="Supporters"
        description="Supporter leaderboard ranked by cumulative support. Click Passport to view the supporter's creator page."
      />

      <div className="mb-3 grid gap-2.5 sm:grid-cols-3">
        <Mini label="Total supporters" value={formatNumber(data?.pagination.total ?? 0)} />
        <Mini label="Value on this page" value={formatIdr(totalAmount)} />
        <Mini label="Average per supporter" value={formatIdr(data?.pagination.total ? totalAmount / Math.max(1, data.supporters.length) : 0)} />
      </div>

      <TableShell>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
          <div className="flex items-center gap-2 text-[11px] text-muted">
            <Users className="h-3.5 w-3.5 text-ink" />
            Sorted by highest total support
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Reload
          </Button>
        </div>

        <TableScroll>
          <DataTable>
            <thead>
              <tr>
                <Th>#</Th>
                <Th>Supporter</Th>
                <Th>Level</Th>
                <Th>Total</Th>
                <Th>Donations</Th>
                <Th>Achievements</Th>
                <Th>Last active</Th>
                <Th>Joined</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              <QueryState
                loading={isLoading}
                error={error}
                empty={!data?.supporters.length}
                emptyTitle="No supporters yet"
                emptyDescription="Supporters appear after their first donation is confirmed."
                onRetry={() => void refetch()}
                columns={9}
                rows={6}
              >
                {data?.supporters.map((supporter, index) => (
                  <TableRow key={supporter.id}>
                    <Td><span className="text-[10px] font-bold text-muted">{(page - 1) * 20 + index + 1}</span></Td>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={supporter.isAnonymous ? 'Anonymous' : supporter.displayName} size={30} />
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-semibold text-ink">{supporter.isAnonymous ? 'Anonymous' : supporter.displayName}</p>
                          <p className="text-[9px] text-muted">{supporter.isAnonymous ? 'Private supporter' : 'Public leaderboard'}</p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      {supporter.level ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2 py-0.5 text-[9px] font-semibold text-ink ring-1 ring-inset ring-white/[0.14]">
                          {supporter.level.name}
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted">-</span>
                      )}
                    </Td>
                    <Td><span className="font-bold text-ink">{formatIdr(supporter.totalAmount)}</span></Td>
                    <Td><span className="text-[10px] text-ink">{supporter.donationCount}</span></Td>
                    <Td>
                      <Badge tone={supporter.achievements ? 'brand' : 'neutral'}>{supporter.achievements}</Badge>
                    </Td>
                    <Td><span className="text-[10px] text-muted">{timeAgo(supporter.lastSupportedAt)}</span></Td>
                    <Td><span className="text-[10px] text-muted">{formatDate(supporter.firstSupportedAt)}</span></Td>
                    <Td>
                      <Link
                        to={`/passport/${supporter.id}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink hover:underline"
                      >
                        Passport <ExternalLink className="h-3 w-3" />
                      </Link>
                    </Td>
                  </TableRow>
                ))}
              </QueryState>
            </tbody>
          </DataTable>
        </TableScroll>

        <div className="border-t border-white/[0.06] px-4 py-3">
          <Pagination page={data?.pagination.page ?? 1} pages={data?.pagination.pages ?? 1} total={data?.pagination.total} onChange={setPage} />
        </div>
      </TableShell>
    </div>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="surface px-4 py-3">
      <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className="mt-0.5 text-base font-extrabold text-ink">{value}</p>
    </div>
  )
}
