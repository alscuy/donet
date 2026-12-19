import {
  useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download,
  HandCoins,
  Search,
  SlidersHorizontal } from 'lucide-react'
import { PageHeader,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Segmented,
  StatusBadge,
  Avatar,
  Badge,
  InfoRow,
  Pagination,
  Skeleton,
} from '@/components/ui'
import { Modal } from '@/components/Modal'
import { DataTable, LoadingRows, QueryState, SectionCard, TableRow, TableScroll, TableShell, Td, Th } from '@/components/DataTable'
import { api, qs } from '@/lib/api'
import type { DonationSummary } from '@/lib/types'
import { CURRENCIES, cn, formatDateTime, formatIdr, formatMoney, timeAgo, type CurrencyCode } from '@/lib/utils'

type CreatorDonation = DonationSummary & {
  donorEmail: string | null
  paymentProvider: string | null
  settlementStatus: string | null
}

type DonationsResponse = {
  donations: CreatorDonation[]
  pagination: { page: number; pageSize: number; total: number; pages: number }
  filteredTotal: number
}

const statusOptions = [
  { value: 'ALL', label: 'All' },
  { value: 'PAID', label: 'Paid' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'REFUNDED', label: 'Refunded' },
]

export function DonationsPage() {
  const [status, setStatus] = useState('ALL')
  const [search, setSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<CreatorDonation | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['donations', status, appliedSearch, page],
    queryFn: () => api.get<DonationsResponse>(`/creator/donations${qs({ status, q: appliedSearch, page, pageSize: 20 })}`),
  })

  const changeStatus = (value: string) => {
    setStatus(value)
    setPage(1)
  }

  return (
    <div>
      <PageHeader
        title="Donations"
        description="All creator donation transactions, including payment status, settlement, and related media."
        actions={
          <Button variant="outline" size="sm" onClick={() => void refetch()} leftIcon={<Download className="h-3.5 w-3.5" />}>
            Reload
          </Button>
        }
      />

      <div className="mb-3 grid gap-2.5 sm:grid-cols-3">
        <Summary label="Filtered total" value={formatIdr(data?.filteredTotal ?? 0)} tone="text-mint" />
        <Summary label="Transactions" value={(data?.pagination.total ?? 0).toLocaleString('id-ID')} tone="text-ink" />
        <Summary label="Page" value={`${data?.pagination.page ?? 1} / ${data?.pagination.pages ?? 1}`} tone="text-ink" />
      </div>

      <TableShell>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
          <Segmented size="sm" value={status} onChange={changeStatus} options={statusOptions} />
          <form
            className="flex w-full max-w-xs items-center gap-2 sm:w-auto"
            onSubmit={(event) => {
              event.preventDefault()
              setAppliedSearch(search.trim())
              setPage(1)
            }}
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, reference, message"
                className="h-9 pl-8 text-xs"
              />
            </div>
            <Button type="submit" variant="outline" size="sm" leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}>
              Filter
            </Button>
          </form>
        </div>

        <TableScroll>
          <DataTable>
            <thead>
              <tr>
                <Th>Supporter</Th>
                <Th>Reference</Th>
                <Th>Amount</Th>
                <Th>Status</Th>
                <Th>Gateway</Th>
                <Th>Time</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              <QueryState
                loading={isLoading}
                error={error}
                empty={!data?.donations.length}
                emptyTitle="No donations yet"
                emptyDescription="Donations will appear once supporters complete a transaction."
                onRetry={() => void refetch()}
                columns={7}
                rows={6}
              >
                {data?.donations.map((donation) => (
                  <TableRow key={donation.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={donation.isAnonymous ? 'Anonymous' : donation.donorName} size={30} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-semibold text-ink">{donation.isAnonymous ? 'Anonymous' : donation.donorName}</p>
                            {donation.supporterLevel ? (
                              <span className="rounded-full border border-white/[0.12] bg-white/[0.06] px-1.5 py-0.5 text-xs font-bold text-ink">
                                {donation.supporterLevel}
                              </span>
                            ) : null}
                          </div>
                          <p className="truncate text-xs text-muted">{donation.message ? `“${donation.message}”` : 'No message'}</p>
                        </div>
                      </div>
                    </Td>
                    <Td><span className="font-mono text-xs text-muted">{donation.reference}</span></Td>
                    <Td>
                      <p className="font-bold text-ink">{formatIdr(donation.amountIdr)}</p>
                      {donation.originalCurrency !== 'IDR' ? (
                        <p className="text-xs text-muted">
                          {formatMoney(donation.originalAmount, donation.originalCurrency as CurrencyCode)} · {donation.originalCurrency}
                        </p>
                      ) : null}
                    </Td>
                    <Td><StatusBadge status={donation.status} /></Td>
                    <Td>
                      <p className="text-xs text-ink">{donation.paymentProvider ?? '-'}</p>
                      <p className="text-xs text-muted">{donation.settlementStatus ?? '-'}</p>
                    </Td>
                    <Td>
                      <p className="text-xs text-ink">{formatDateTime(donation.paidAt ?? donation.createdAt)}</p>
                      <p className="text-xs text-muted">{timeAgo(donation.paidAt ?? donation.createdAt)}</p>
                    </Td>
                    <Td>
                      <Button variant="ghost" size="xs" onClick={() => setSelected(donation)}>
                        Details
                      </Button>
                    </Td>
                  </TableRow>
                ))}
              </QueryState>
            </tbody>
          </DataTable>
        </TableScroll>

        <div className="border-t border-white/[0.06] px-4 py-3">
          <Pagination page={data?.pagination.page ?? 1} pages={data?.pagination.pages ?? 1} total={data?.pagination.total} onChange={(next) => setPage(next)} />
        </div>
      </TableShell>

      <Modal
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelected(null)}
        title="Donation details"
        description={selected ? `Reference ${selected.reference}` : undefined}
        size="lg"
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5">
              <div className="flex items-center gap-3">
                <Avatar name={selected.isAnonymous ? 'Anonymous' : selected.donorName} size={40} />
                <div>
                  <p className="text-sm font-bold text-ink">{selected.isAnonymous ? 'Anonymous' : selected.donorName}</p>
                  <p className="text-xs text-muted">{selected.donorEmail ?? 'No email provided'}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-lg font-extrabold text-ink">{formatIdr(selected.amountIdr)}</p>
                <StatusBadge status={selected.status} />
              </div>
            </div>
            <div>
              <InfoRow label="Reference" value={<span className="font-mono">{selected.reference}</span>} />
              <InfoRow label="Original amount" value={`${formatMoney(selected.originalAmount, selected.originalCurrency as CurrencyCode)} (${selected.originalCurrency})`} />
              <InfoRow label="Exchange rate to IDR" value={formatIdr(selected.exchangeRate)} />
              <InfoRow label="Gateway" value={selected.paymentProvider ?? '-'} />
              <InfoRow label="Settlement" value={<StatusBadge status={selected.settlementStatus} />} />
              <InfoRow label="Created" value={formatDateTime(selected.createdAt)} />
              <InfoRow label="Paid" value={selected.paidAt ? formatDateTime(selected.paidAt) : '-'} />
              <InfoRow label="Supporter level" value={selected.supporterLevel ?? '-'} />
            </div>
            {selected.message ? (
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Support message</p>
                <p className="mt-1.5 text-xs leading-relaxed text-ink">“{selected.message}”</p>
              </div>
            ) : null}
            {selected.media ? (
              <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <Badge tone="neutral">Media</Badge>
                <p className="min-w-0 flex-1 truncate text-xs text-ink">{selected.media.title ?? 'Media request'}</p>
                <StatusBadge status={selected.media.status} />
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

function Summary({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="surface px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className={cn('mt-0.5 text-base font-extrabold', tone)}>{value}</p>
    </div>
  )
}
