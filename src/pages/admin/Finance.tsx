import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  Clock3,
  CreditCard,
  Landmark,
  RotateCcw,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Field,
  Input,
  Modal,
  PageHeader,
  Pagination,
  Segmented,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import { DataTable, QueryState, TableRow, TableScroll, TableShell, Td, Th } from '@/components/DataTable'
import { api, errorMessage, qs } from '@/lib/api'
import { formatDateTime, formatIdr, timeAgo } from '@/lib/utils'

type PaginationShape = { page: number; pageSize: number; total: number; pages: number }

type AdminPayment = {
  id: string
  provider: string
  providerRef: string
  providerTransactionId: string | null
  grossAmount: number
  gatewayFee: number
  platformFee: number
  netAmount: number
  status: string
  settlementStatus: string
  paidAt: string | null
  settledAt: string | null
  createdAt: string
  refundable: boolean
  donation: {
    reference: string
    donor: string
    donorEmail: string
    originalAmount: number
    originalCurrency: string
  }
  creator: { username: string; displayName: string }
}

type PaymentsResponse = {
  payments: AdminPayment[]
  pagination: PaginationShape
  totals: { platformRevenue: number; grossVolume: number }
}

const paymentStatuses = [
  { value: 'ALL', label: 'All' },
  { value: 'PAID', label: 'Paid' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'REFUNDED', label: 'Refunded' },
]

export function AdminPaymentsPage() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('ALL')
  const [page, setPage] = useState(1)
  const [busyId, setBusyId] = useState<string | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-payments', status, page],
    queryFn: () => api.get<PaymentsResponse>(`/admin/payments${qs({ status, page, pageSize: 15 })}`),
    refetchInterval: 45_000,
  })

  const settle = async (payment: AdminPayment) => {
    setBusyId(payment.id)
    try {
      const result = await api.post<{ alreadySettled: boolean; message: string }>(`/admin/payments/${payment.id}/settle`)
      toast.success(result.message)
      await queryClient.invalidateQueries({ queryKey: ['admin-payments'] })
      await queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Finance"
        title="Payments"
        description="QRIS gateway transactions. Non-sandbox settlement comes only from the official gateway status — there is no manual settlement."
        actions={<Button variant="outline" size="sm" onClick={() => void refetch()}>Reload</Button>}
      />

      <div className="mb-4 grid gap-2.5 sm:grid-cols-3">
        <div className="surface px-4 py-3">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">Gross volume</p>
          <p className="mt-1 text-lg font-extrabold text-ink">{formatIdr(data?.totals.grossVolume ?? 0)}</p>
          <p className="text-[9px] text-muted">Current status filter</p>
        </div>
        <div className="surface px-4 py-3">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">Platform revenue</p>
          <p className="mt-1 text-lg font-extrabold text-mint">{formatIdr(data?.totals.platformRevenue ?? 0)}</p>
          <p className="text-[9px] text-muted">Platform fee from successful transactions</p>
        </div>
        <div className="surface px-4 py-3">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">Total transactions</p>
          <p className="mt-1 text-lg font-extrabold text-ink">{data?.pagination.total ?? 0}</p>
          <p className="text-[9px] text-muted">Gateway fee 0.7%</p>
        </div>
      </div>

      <div className="mb-3">
        <Segmented size="sm" value={status} onChange={(value) => { setStatus(value); setPage(1) }} options={paymentStatuses} />
      </div>

      <TableShell>
        <TableScroll>
          <DataTable>
            <thead>
              <tr>
                <Th>Reference</Th>
                <Th>Donor</Th>
                <Th>Creator</Th>
                <Th className="text-right">Gross</Th>
                <Th className="text-right">Fee</Th>
                <Th className="text-right">Net</Th>
                <Th>Status</Th>
                <Th>Settlement</Th>
                <Th>Time</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              <QueryState
                loading={isLoading}
                error={error}
                empty={!data?.payments.length}
                emptyTitle="No payments"
                emptyDescription="No transactions with this status yet."
                onRetry={() => void refetch()}
                columns={10}
              >
                {data?.payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <Td>
                      <p className="font-mono text-[9px] font-semibold text-ink">{payment.donation.reference}</p>
                      <p className="text-[8px] text-muted">{payment.provider} · {payment.providerRef}</p>
                    </Td>
                    <Td>
                      <p className="text-[10px] font-semibold text-ink">{payment.donation.donor}</p>
                      <p className="text-[8px] text-muted">{payment.donation.donorEmail}</p>
                      <p className="text-[8px] text-muted">{payment.donation.originalCurrency} {payment.donation.originalAmount.toLocaleString('id-ID')}</p>
                    </Td>
                    <Td>
                      <a href={`/@${payment.creator.username}`} target="_blank" rel="noreferrer" className="text-[10px] font-semibold text-ink hover:underline">@{payment.creator.username}</a>
                    </Td>
                    <Td className="text-right font-mono text-[10px] font-semibold text-ink">{formatIdr(payment.grossAmount)}</Td>
                    <Td className="text-right font-mono text-[9px] text-muted">
                      <p>GW {formatIdr(payment.gatewayFee)}</p>
                      <p>PL {formatIdr(payment.platformFee)}</p>
                    </Td>
                    <Td className="text-right font-mono text-[10px] font-semibold text-mint">{formatIdr(payment.netAmount)}</Td>
                    <Td><StatusBadge status={payment.status} /></Td>
                    <Td>
                      <Badge tone={payment.settlementStatus === 'SETTLED' ? 'success' : payment.settlementStatus === 'FAILED' ? 'danger' : 'warning'} className="text-[8px]">
                        {payment.settlementStatus}
                      </Badge>
                      {payment.settledAt ? <p className="mt-1 text-[8px] text-muted">{timeAgo(payment.settledAt)}</p> : null}
                    </Td>
                    <Td className="whitespace-nowrap text-[9px] text-muted">{formatDateTime(payment.createdAt)}</Td>
                    <Td>
                      {payment.provider === 'SANDBOX' && payment.status === 'PAID' && payment.settlementStatus !== 'SETTLED' ? (
                        <Button size="xs" variant="outline" loading={busyId === payment.id} onClick={() => void settle(payment)} leftIcon={<RotateCcw className="h-3 w-3" />}>
                          Settle
                        </Button>
                      ) : payment.provider !== 'SANDBOX' ? (
                        <span className="text-[8px] text-muted">via gateway</span>
                      ) : null}
                    </Td>
                  </TableRow>
                ))}
              </QueryState>
            </tbody>
          </DataTable>
        </TableScroll>
      </TableShell>

      <div className="mt-3">
        <Pagination page={data?.pagination.page ?? 1} pages={data?.pagination.pages ?? 1} total={data?.pagination.total} onChange={setPage} />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ payouts */

type PayoutStatus = 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'PROCESSING' | 'COMPLETED' | 'REJECTED' | 'FAILED'

type AdminPayout = {
  id: string
  amount: number
  fee: number
  netAmount: number
  status: PayoutStatus
  note: string | null
  rejectionReason: string | null
  providerRef: string | null
  requestedAt: string
  reviewedAt: string | null
  completedAt: string | null
  reviewedBy: string | null
  creator: { id: string; username: string; displayName: string; email: string }
  account: { type: string; provider: string; accountNumber: string; accountName: string; isVerified: boolean }
}

type PayoutsResponse = { payouts: AdminPayout[]; pagination: PaginationShape }

type PayoutAction = 'REVIEW' | 'APPROVE' | 'PROCESS' | 'COMPLETE' | 'REJECT' | 'FAIL'

const payoutStatuses = [
  { value: 'ALL', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'UNDER_REVIEW', label: 'Under review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'REJECTED', label: 'Rejected' },
]

const actionLabels: Record<PayoutAction, string> = {
  REVIEW: 'Mark as reviewed',
  APPROVE: 'Approve',
  PROCESS: 'Start transfer',
  COMPLETE: 'Complete payout',
  REJECT: 'Reject & return balance',
  FAIL: 'Mark failed & return balance',
}

function actionsFor(status: PayoutStatus): PayoutAction[] {
  if (status === 'PENDING') return ['REVIEW', 'APPROVE', 'REJECT']
  if (status === 'UNDER_REVIEW') return ['APPROVE', 'REJECT']
  if (status === 'APPROVED') return ['PROCESS', 'COMPLETE', 'REJECT']
  if (status === 'PROCESSING') return ['COMPLETE', 'FAIL']
  return []
}

export function AdminPayoutsPage() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('ALL')
  const [page, setPage] = useState(1)
  const [target, setTarget] = useState<AdminPayout | null>(null)
  const [action, setAction] = useState<PayoutAction>('REVIEW')
  const [note, setNote] = useState('')
  const [rejectionReason, setRejectionReason] = useState('')
  const [providerRef, setProviderRef] = useState('')
  const [working, setWorking] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-payouts', status, page],
    queryFn: () => api.get<PayoutsResponse>(`/admin/payouts${qs({ status, page, pageSize: 15 })}`),
    refetchInterval: 45_000,
  })

  const totals = useMemo(() => {
    const list = data?.payouts ?? []
    return {
      pending: list.filter((payout) => payout.status === 'PENDING').length,
      amount: list.filter((payout) => ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING'].includes(payout.status)).reduce((sum, payout) => sum + payout.amount, 0),
    }
  }, [data?.payouts])

  const openAction = (payout: AdminPayout) => {
    setTarget(payout)
    setAction(actionsFor(payout.status)[0] ?? 'REVIEW')
    setNote('')
    setRejectionReason('')
    setProviderRef('')
    setFormError(null)
  }

  const submit = async () => {
    if (!target) return
    setFormError(null)
    if (action === 'REJECT' && !rejectionReason.trim()) return setFormError('A rejection reason is required.')
    if ((action === 'APPROVE' || action === 'COMPLETE') && !target.account.isVerified) {
      return setFormError('The destination account is not verified. Verify the account first.')
    }
    setWorking(true)
    try {
      await api.patch(`/admin/payouts/${target.id}`, {
        action,
        note: note.trim() || undefined,
        rejectionReason: rejectionReason.trim() || undefined,
        providerRef: providerRef.trim() || undefined,
      })
      toast.success('Payout status updated.')
      setTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['admin-payouts'] })
      await queryClient.invalidateQueries({ queryKey: ['admin-accounts'] })
      await queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
    } catch (caught) {
      setFormError(errorMessage(caught))
    } finally {
      setWorking(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Finance"
        title="Creator payouts"
        description="Review, approve, and complete payouts. Reserved balance is only deducted when a payout is completed, rejected, or failed."
        actions={<Button variant="outline" size="sm" onClick={() => void refetch()}>Reload</Button>}
      />

      <div className="mb-4 grid gap-2.5 sm:grid-cols-3">
        <div className="surface flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/12 text-amber-300"><Clock3 className="h-4 w-4" /></span>
          <div>
            <p className="text-lg font-extrabold leading-none text-ink">{totals.pending}</p>
            <p className="mt-0.5 text-[9px] text-muted">awaiting review in this filter</p>
          </div>
        </div>
        <div className="surface flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-coral/12 text-[#ffb4a8]"><Banknote className="h-4 w-4" /></span>
          <div>
            <p className="text-lg font-extrabold leading-none text-ink">{formatIdr(totals.amount)}</p>
            <p className="mt-0.5 text-[9px] text-muted">value currently in progress</p>
          </div>
        </div>
        <div className="surface flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-mint/12 text-[#8cebcc]"><ShieldCheck className="h-4 w-4" /></span>
          <div>
            <p className="text-lg font-extrabold leading-none text-ink">{data?.pagination.total ?? 0}</p>
            <p className="mt-0.5 text-[9px] text-muted">total requests in this filter</p>
          </div>
        </div>
      </div>

      <div className="mb-3">
        <Segmented size="sm" value={status} onChange={(value) => { setStatus(value); setPage(1) }} options={payoutStatuses} />
      </div>

      <TableShell>
        <TableScroll>
          <DataTable>
            <thead>
              <tr>
                <Th>Creator</Th>
                <Th>Destination account</Th>
                <Th className="text-right">Amount</Th>
                <Th>Status</Th>
                <Th>Requested</Th>
                <Th>Review</Th>
                <Th>Notes</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              <QueryState
                loading={isLoading}
                error={error}
                empty={!data?.payouts.length}
                emptyTitle="No payouts"
                emptyDescription="No requests with this status yet."
                onRetry={() => void refetch()}
                columns={8}
              >
                {data?.payouts.map((payout) => (
                  <TableRow key={payout.id}>
                    <Td>
                      <p className="text-[11px] font-semibold text-ink">@{payout.creator.username}</p>
                      <p className="text-[9px] text-muted">{payout.creator.email}</p>
                    </Td>
                    <Td>
                      <p className="text-[10px] font-semibold text-ink">{payout.account.provider} <span className="font-mono text-[9px] text-muted">{payout.account.accountNumber}</span></p>
                      <p className="text-[9px] text-muted">Holder: {payout.account.accountName}</p>
                      <Badge tone={payout.account.isVerified ? 'success' : 'warning'} className="mt-1 text-[8px]">{payout.account.isVerified ? 'Verified' : 'Unverified'}</Badge>
                    </Td>
                    <Td className="text-right">
                      <p className="font-mono text-[10px] font-semibold text-ink">{formatIdr(payout.amount)}</p>
                      <p className="font-mono text-[9px] text-mint">net {formatIdr(payout.netAmount)}</p>
                    </Td>
                    <Td><StatusBadge status={payout.status} /></Td>
                    <Td className="whitespace-nowrap text-[9px] text-muted">{timeAgo(payout.requestedAt)}</Td>
                    <Td className="text-[9px] text-muted">
                      {payout.reviewedBy ? <p>{payout.reviewedBy}</p> : <p>—</p>}
                      {payout.reviewedAt ? <p>{formatDateTime(payout.reviewedAt)}</p> : null}
                    </Td>
                    <Td className="max-w-[180px]">
                      {payout.rejectionReason ? <p className="text-[9px] text-coral">{payout.rejectionReason}</p> : null}
                      {payout.note ? <p className="truncate text-[9px] text-muted" title={payout.note}>{payout.note}</p> : null}
                      {payout.providerRef ? <p className="font-mono text-[8px] text-muted">Ref: {payout.providerRef}</p> : null}
                      {!payout.rejectionReason && !payout.note && !payout.providerRef ? <span className="text-[9px] text-muted">—</span> : null}
                    </Td>
                    <Td>
                      {actionsFor(payout.status).length ? (
                        <Button size="xs" variant="outline" onClick={() => openAction(payout)} leftIcon={<ArrowRight className="h-3 w-3" />}>
                          Process
                        </Button>
                      ) : (
                        <span className="text-[8px] text-muted">Final</span>
                      )}
                    </Td>
                  </TableRow>
                ))}
              </QueryState>
            </tbody>
          </DataTable>
        </TableScroll>
      </TableShell>

      <div className="mt-3">
        <Pagination page={data?.pagination.page ?? 1} pages={data?.pagination.pages ?? 1} total={data?.pagination.total} onChange={setPage} />
      </div>

      <Modal
        open={Boolean(target)}
        onOpenChange={(open) => !open && setTarget(null)}
        title={target ? `Payout ${formatIdr(target.amount)}` : 'Process payout'}
        description={target ? `@${target.creator.username} · ${target.account.provider} ${target.account.accountNumber} · Holder: ${target.account.accountName}` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setTarget(null)}>Cancel</Button>
            <Button size="sm" variant={action === 'REJECT' || action === 'FAIL' ? 'danger' : 'primary'} loading={working} onClick={() => void submit()}>
              {actionLabels[action]}
            </Button>
          </>
        }
      >
        {target ? (
          <div className="space-y-4">
            {formError ? <Alert tone="danger">{formError}</Alert> : null}
            {!target.account.isVerified ? <Alert tone="warning">This account is not verified. Approve/complete actions will be rejected until the account is verified on the Accounts page.</Alert> : null}
            <Field label="Action" required>
              <div className="grid gap-2 sm:grid-cols-2">
                {actionsFor(target.status).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setAction(option)}
                    className={`rounded-xl border px-3 py-2.5 text-left text-[11px] font-semibold transition-colors ${action === option ? 'border-white/[0.28] bg-white/[0.08] text-ink' : 'border-white/[0.07] bg-white/[0.02] text-muted hover:border-white/[0.15]'}`}
                  >
                    {actionLabels[option]}
                  </button>
                ))}
              </div>
            </Field>
            {action === 'REJECT' ? (
              <Field label="Rejection reason" required hint="Sent to the creator and saved to the activity log. The balance is returned to available.">
                <Textarea value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} maxLength={500} placeholder="Invalid account number…" />
              </Field>
            ) : (
              <Field label="Internal note">
                <Textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} placeholder="Optional" className="min-h-[72px]" />
              </Field>
            )}
            {(action === 'COMPLETE' || action === 'PROCESS') ? (
              <Field label="Transfer reference" hint="Bank/e-wallet reference number for auditing.">
                <Input value={providerRef} onChange={(event) => setProviderRef(event.target.value)} placeholder="TRX-…" maxLength={120} />
              </Field>
            ) : null}
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-[10px] text-muted">
              <div className="flex items-center justify-between border-b border-white/[0.055] py-1.5">
                <span>Current status</span>
                <StatusBadge status={target.status} />
              </div>
              <div className="flex items-center justify-between border-b border-white/[0.055] py-1.5">
                <span>Creator held balance</span>
                <span className="font-mono text-ink">{formatIdr(target.amount)}</span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span>Account holder</span>
                <span className="text-ink">{target.account.accountName}</span>
              </div>
            </div>
            <Alert tone="info" icon={<TriangleAlert className="h-4 w-4" />}>
              Final statuses (COMPLETED / REJECTED / FAILED) cannot be changed. Make sure the transfer has actually been made before completing.
            </Alert>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
