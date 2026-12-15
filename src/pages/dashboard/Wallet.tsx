import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowDownToLine,
  Banknote,
  Check,
  CircleDollarSign,
  CreditCard,
  Landmark,
  Plus,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  StatCard,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import { DataTable, FilterRow, LoadingRows, QueryState, TableScroll, TableShell, Td, Th, TableRow } from '@/components/DataTable'
import { api, errorMessage } from '@/lib/api'
import type { WalletData } from '@/lib/types'
import { cn, formatDateTime, formatIdr, timeAgo } from '@/lib/utils'

type AccountForm = {
  type: 'BANK' | 'EWALLET'
  provider: string
  accountNumber: string
  accountName: string
}

type PayoutForm = {
  payoutAccountId: string
  amount: string
  note: string
}

const bankOptions = ['BCA', 'Mandiri', 'BNI', 'BRI', 'CIMB Niaga', 'Permata', 'BSI', 'Danamon', 'OCBC']
const walletOptions = ['GoPay', 'OVO', 'DANA', 'ShopeePay', 'LinkAja']

const emptyAccount: AccountForm = { type: 'BANK', provider: 'BCA', accountNumber: '', accountName: '' }

const transactionLabels: Record<string, string> = {
  DONATION_PENDING: 'Donation pending settlement',
  DONATION_AVAILABLE: 'Donation available',
  DONATION_REFUND: 'Donation refund',
  PAYOUT_HOLD: 'Payout on hold',
  PAYOUT_COMPLETED: 'Payout completed',
  PAYOUT_RELEASE: 'Payout balance returned',
  ADJUSTMENT: 'Admin adjustment',
}

export function WalletPage() {
  const queryClient = useQueryClient()
  const [accountOpen, setAccountOpen] = useState(false)
  const [accountForm, setAccountForm] = useState<AccountForm>(emptyAccount)
  const [accountError, setAccountError] = useState<string | null>(null)
  const [savingAccount, setSavingAccount] = useState(false)
  const [deleteAccount, setDeleteAccount] = useState<WalletData['payoutAccounts'][number] | null>(null)
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [payoutOpen, setPayoutOpen] = useState(false)
  const [payoutForm, setPayoutForm] = useState<PayoutForm>({ payoutAccountId: '', amount: '', note: '' })
  const [payoutError, setPayoutError] = useState<string | null>(null)
  const [savingPayout, setSavingPayout] = useState(false)
  const [busyAccount, setBusyAccount] = useState<string | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['wallet'],
    queryFn: () => api.get<WalletData>('/creator/wallet'),
  })

  const wallet = data?.wallet
  const accounts = data?.payoutAccounts ?? []
  const payouts = data?.payouts ?? []
  const verifiedAccounts = accounts.filter((account) => account.isVerified)
  const minimum = data?.minimumPayout ?? 50000

  const reservedTotal = useMemo(
    () => payouts.filter((payout) => ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING'].includes(payout.status)).reduce((sum, payout) => sum + payout.amount, 0),
    [payouts],
  )

  const openAccount = () => {
    setAccountForm(emptyAccount)
    setAccountError(null)
    setAccountOpen(true)
  }

  const submitAccount = async () => {
    setAccountError(null)
    if (accountForm.provider.trim().length < 2) return setAccountError('Select or enter a provider.')
    if (accountForm.accountNumber.trim().length < 3) return setAccountError('Account number must be at least 3 characters.')
    if (accountForm.accountName.trim().length < 2) return setAccountError('Account holder name is required.')
    setSavingAccount(true)
    try {
      await api.post('/creator/payout-accounts', {
        type: accountForm.type,
        provider: accountForm.provider.trim(),
        accountNumber: accountForm.accountNumber.trim(),
        accountName: accountForm.accountName.trim(),
      })
      toast.success('Account added. An admin needs to verify it before payouts.')
      setAccountOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['wallet'] })
    } catch (caught) {
      setAccountError(errorMessage(caught))
    } finally {
      setSavingAccount(false)
    }
  }

  const makeDefault = async (id: string) => {
    setBusyAccount(id)
    try {
      await api.patch(`/creator/payout-accounts/${id}/default`)
      toast.success('Primary account updated.')
      await queryClient.invalidateQueries({ queryKey: ['wallet'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setBusyAccount(null)
    }
  }

  const removeAccount = async () => {
    if (!deleteAccount) return
    setDeletingAccount(true)
    try {
      await api.delete(`/creator/payout-accounts/${deleteAccount.id}`)
      toast.success('Account deleted.')
      setDeleteAccount(null)
      await queryClient.invalidateQueries({ queryKey: ['wallet'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setDeletingAccount(false)
    }
  }

  const openPayout = () => {
    const preferred = verifiedAccounts.find((account) => account.isDefault) ?? verifiedAccounts[0]
    setPayoutForm({ payoutAccountId: preferred?.id ?? '', amount: String(Math.max(minimum, wallet?.availableBalance ?? 0)), note: '' })
    setPayoutError(null)
    setPayoutOpen(true)
  }

  const submitPayout = async () => {
    setPayoutError(null)
    const amount = Number(String(payoutForm.amount).replace(/\s/g, '').replace(',', '.'))
    if (!payoutForm.payoutAccountId) return setPayoutError('Select a verified destination account.')
    if (!Number.isFinite(amount) || amount < minimum) return setPayoutError(`Minimum payout is ${formatIdr(minimum)}.`)
    if (amount > (wallet?.availableBalance ?? 0)) return setPayoutError('Amount exceeds the available balance.')
    setSavingPayout(true)
    try {
      await api.post('/creator/payouts', {
        payoutAccountId: payoutForm.payoutAccountId,
        amount,
        note: payoutForm.note.trim(),
      })
      toast.success('Payout request sent to the admin.')
      setPayoutOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['wallet'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    } catch (caught) {
      setPayoutError(errorMessage(caught))
    } finally {
      setSavingPayout(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Finance"
        title="Wallet & payouts"
        description="Every balance change is recorded in the ledger. Available balance can be withdrawn to an account verified by an admin."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>Reload</Button>
            <Button size="sm" onClick={openPayout} disabled={!verifiedAccounts.length || (wallet?.availableBalance ?? 0) < minimum} leftIcon={<ArrowDownToLine className="h-3.5 w-3.5" />}>
              Request payout
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading ? (
          [0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-28 w-full rounded-2xl" />)
        ) : (
          <>
            <StatCard label="Available balance" value={formatIdr(wallet?.availableBalance ?? 0)} hint="Available for payout requests" icon={<Wallet className="h-4 w-4" />} tone="mint" />
            <StatCard label="Pending balance" value={formatIdr(wallet?.pendingBalance ?? 0)} hint="Awaiting gateway settlement" icon={<CircleDollarSign className="h-4 w-4" />} tone="blue" />
            <StatCard label="Reserved" value={formatIdr(wallet?.reservedBalance ?? 0)} hint={`${formatIdr(reservedTotal)} in payout processing`} icon={<ShieldCheck className="h-4 w-4" />} tone="coral" />
            <StatCard label="Total earned" value={formatIdr(wallet?.totalEarned ?? 0)} hint={`${formatIdr(wallet?.totalWithdrawn ?? 0)} withdrawn`} icon={<Banknote className="h-4 w-4" />} />
          </>
        )}
      </div>

      {!verifiedAccounts.length ? (
        <Alert tone="warning" className="mt-4" icon={<Landmark className="h-4 w-4" />}>
          No verified accounts yet. Add an account and wait for an admin to verify it before requesting a payout.
        </Alert>
      ) : null}

      <div className="mt-5 grid gap-4 xl:grid-cols-[1.35fr_.85fr]">
        <TableShell>
          <FilterRow>
            <div>
              <p className="text-sm font-bold text-ink">Ledger history</p>
              <p className="text-[10px] text-muted">Last 50 transactions. Each row links to a donation or payout.</p>
            </div>
            <Badge tone="neutral">{data?.transactions.length ?? 0} transactions</Badge>
          </FilterRow>
          <TableScroll>
            <DataTable>
              <thead>
                <tr>
                  <Th>Time</Th>
                  <Th>Type</Th>
                  <Th>Reference</Th>
                  <Th className="text-right">Amount</Th>
                  <Th className="text-right">Balance after</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                <QueryState
                  loading={isLoading}
                  error={error}
                  empty={!data?.transactions.length}
                  emptyTitle="No transactions yet"
                  emptyDescription="The ledger fills automatically when a donation is paid or a payout is processed."
                  onRetry={() => void refetch()}
                  rows={5}
                  columns={6}
                >
                  {data?.transactions.map((transaction) => (
                    <TableRow key={transaction.id}>
                      <Td className="whitespace-nowrap text-[10px] text-muted">{formatDateTime(transaction.createdAt)}</Td>
                      <Td>
                        <p className="text-[11px] font-semibold text-ink">{transactionLabels[transaction.type] ?? transaction.type}</p>
                        <p className="text-[9px] text-muted">{transaction.description}</p>
                      </Td>
                      <Td>
                        <p className="font-mono text-[9px] text-muted">{transaction.reference}</p>
                        {transaction.donation ? <p className="text-[9px] text-muted">{transaction.donation.donorName}</p> : null}
                      </Td>
                      <Td className={cn('text-right font-mono text-[10px] font-semibold', transaction.amount >= 0 ? 'text-mint' : 'text-coral')}>
                        {transaction.amount >= 0 ? '+' : ''}{formatIdr(transaction.amount)}
                      </Td>
                      <Td className="text-right font-mono text-[10px] text-muted">{formatIdr(transaction.balanceAfter)}</Td>
                      <Td><StatusBadge status={transaction.status} /></Td>
                    </TableRow>
                  ))}
                </QueryState>
              </tbody>
            </DataTable>
          </TableScroll>
        </TableShell>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <Landmark className="h-4 w-4 text-muted" />
                Payout accounts
              </CardTitle>
              <Button size="xs" variant="outline" onClick={openAccount} leftIcon={<Plus className="h-3 w-3" />}>Add</Button>
            </CardHeader>
            <CardContent className="space-y-2 pt-3">
              {isLoading ? (
                <Skeleton className="h-20 w-full rounded-xl" />
              ) : !accounts.length ? (
                <p className="py-3 text-center text-[10px] text-muted">No accounts yet. Add a bank account or e-wallet.</p>
              ) : (
                accounts.map((account) => (
                  <div key={account.id} className={cn('rounded-xl border p-3', account.isDefault ? 'border-white/[0.16] bg-white/[0.05]' : 'border-white/[0.06] bg-white/[0.02]')}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-[11px] font-semibold text-ink">{account.provider}</p>
                          <Badge tone={account.type === 'BANK' ? 'info' : 'brand'} className="text-[8px]">{account.type}</Badge>
                          {account.isDefault ? <Badge tone="success" className="text-[8px]">Primary</Badge> : null}
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-muted">{account.maskedNumber}</p>
                        <p className="text-[9px] text-muted">Account holder: {account.accountName}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {account.isVerified ? <Check className="h-3.5 w-3.5 text-mint" /> : <Badge tone="warning" className="text-[8px]">Unverified</Badge>}
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-white/[0.05] pt-2">
                      <p className="text-[8px] text-muted">{account.isVerified ? 'Ready to receive payouts' : 'Admin is verifying'}</p>
                      <div className="flex items-center gap-1">
                        {!account.isDefault ? (
                          <Button size="xs" variant="ghost" loading={busyAccount === account.id} onClick={() => void makeDefault(account.id)}>Set as primary</Button>
                        ) : null}
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setDeleteAccount(account)} aria-label="Delete account">
                          <Trash2 className="h-3 w-3 text-coral" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <CreditCard className="h-4 w-4 text-muted" />
                Payout info
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              <div className="space-y-1.5 text-[10px] text-muted">
                <p className="flex justify-between gap-3"><span>Minimum payout</span><span className="font-semibold text-ink">{formatIdr(minimum)}</span></p>
                <p className="flex justify-between gap-3"><span>Platform fee</span><span className="font-semibold text-ink">As configured</span></p>
                <p className="flex justify-between gap-3"><span>Verified accounts</span><span className="font-semibold text-ink">{verifiedAccounts.length}</span></p>
                <p className="flex justify-between gap-3"><span>Awaiting review</span><span className="font-semibold text-ink">{payouts.filter((payout) => payout.status === 'PENDING').length}</span></p>
              </div>
              <p className="mt-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[9px] leading-relaxed text-muted">
                {data?.disclaimer ?? 'Payouts are processed manually by an admin to a verified account.'}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-ink">Payout history</h2>
            <p className="text-[10px] text-muted">Status changes after an admin reviews and processes the request.</p>
          </div>
          <Badge tone="neutral">{payouts.length} requests</Badge>
        </div>
        <TableShell>
          <TableScroll>
            <DataTable>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Destination account</Th>
                  <Th className="text-right">Amount</Th>
                  <Th className="text-right">Net received</Th>
                  <Th>Status</Th>
                  <Th>Notes</Th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <LoadingRows rows={4} columns={6} />
                ) : !payouts.length ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState icon={<Banknote className="h-5 w-5" />} title="No payouts yet" description="Payout requests will appear here along with their admin review status." />
                    </td>
                  </tr>
                ) : (
                  payouts.map((payout) => (
                    <TableRow key={payout.id}>
                      <Td className="whitespace-nowrap text-[10px] text-muted">
                        <p>{formatDateTime(payout.requestedAt)}</p>
                        {payout.completedAt ? <p className="text-[9px] text-mint">Completed {timeAgo(payout.completedAt)}</p> : null}
                      </Td>
                      <Td>
                        <p className="text-[11px] font-semibold text-ink">{payout.account.provider}</p>
                        <p className="font-mono text-[9px] text-muted">{payout.account.maskedNumber} · {payout.account.accountName}</p>
                      </Td>
                      <Td className="text-right font-mono text-[10px] font-semibold text-ink">{formatIdr(payout.amount)}</Td>
                      <Td className="text-right font-mono text-[10px] text-mint">{formatIdr(payout.netAmount)}</Td>
                      <Td><StatusBadge status={payout.status} /></Td>
                      <Td className="max-w-[220px]">
                        {payout.rejectionReason ? <p className="text-[9px] text-coral">{payout.rejectionReason}</p> : null}
                        {payout.note ? <p className="text-[9px] text-muted">{payout.note}</p> : null}
                        {!payout.rejectionReason && !payout.note ? <span className="text-[9px] text-muted">-</span> : null}
                        {payout.providerRef ? <p className="font-mono text-[8px] text-muted">Ref: {payout.providerRef}</p> : null}
                      </Td>
                    </TableRow>
                  ))
                )}
              </tbody>
            </DataTable>
          </TableScroll>
        </TableShell>
      </div>

      <Modal
        open={accountOpen}
        onOpenChange={setAccountOpen}
        title="Add payout account"
        description="Account numbers are stored for manual payouts by an admin. Verification is required before your first payout."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setAccountOpen(false)}>Cancel</Button>
            <Button size="sm" loading={savingAccount} onClick={() => void submitAccount()}>Add account</Button>
          </>
        }
      >
        <div className="space-y-4">
          {accountError ? <Alert tone="danger">{accountError}</Alert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" required>
              <Select
                value={accountForm.type}
                onChange={(event) => setAccountForm({ ...accountForm, type: event.target.value as AccountForm['type'], provider: event.target.value === 'BANK' ? bankOptions[0] : walletOptions[0] })}
              >
                <option value="BANK">Bank</option>
                <option value="EWALLET">E-wallet</option>
              </Select>
            </Field>
            <Field label="Provider" required>
              <Select value={accountForm.provider} onChange={(event) => setAccountForm({ ...accountForm, provider: event.target.value })}>
                {(accountForm.type === 'BANK' ? bankOptions : walletOptions).map((provider) => (
                  <option key={provider} value={provider}>{provider}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Account number" required>
            <Input
              inputMode="numeric"
              value={accountForm.accountNumber}
              onChange={(event) => setAccountForm({ ...accountForm, accountNumber: event.target.value.replace(/\D/g, '') })}
              placeholder="1234567890"
              maxLength={30}
            />
          </Field>
          <Field label="Account holder name" required hint="Must match the name on the bank account or e-wallet.">
            <Input value={accountForm.accountName} onChange={(event) => setAccountForm({ ...accountForm, accountName: event.target.value })} placeholder="Full name" maxLength={120} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={payoutOpen}
        onOpenChange={setPayoutOpen}
        title="Request payout"
        description="The balance moves from available to reserved until an admin completes the payout."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setPayoutOpen(false)}>Cancel</Button>
            <Button size="sm" loading={savingPayout} onClick={() => void submitPayout()}>Send request</Button>
          </>
        }
      >
        <div className="space-y-4">
          {payoutError ? <Alert tone="danger">{payoutError}</Alert> : null}
          <div className="rounded-xl border border-mint/20 bg-mint/[0.05] p-3">
            <p className="text-[10px] text-muted">Available balance</p>
            <p className="text-lg font-extrabold text-mint">{formatIdr(wallet?.availableBalance ?? 0)}</p>
          </div>
          <Field label="Destination account" required>
            <Select value={payoutForm.payoutAccountId} onChange={(event) => setPayoutForm({ ...payoutForm, payoutAccountId: event.target.value })}>
              <option value="">Select a verified account</option>
              {verifiedAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.provider} {account.maskedNumber} = {account.accountName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Amount (IDR)" required hint={`Minimum ${formatIdr(minimum)}.`}>
            <Input
              type="text"
              inputMode="decimal"
              value={payoutForm.amount}
              onChange={(event) => setPayoutForm({ ...payoutForm, amount: event.target.value.replace(/[^\d.,]/g, '') })}
              placeholder="50000"
            />
          </Field>
          <Field label="Note for admin">
            <Textarea value={payoutForm.note} onChange={(event) => setPayoutForm({ ...payoutForm, note: event.target.value })} maxLength={300} placeholder="Optional" className="min-h-[64px]" />
          </Field>
          <Alert tone="info">Payouts are not instant. An admin verifies and processes the transfer manually. Status updates are sent via notifications and email.</Alert>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteAccount)}
        onOpenChange={(open) => !open && setDeleteAccount(null)}
        title="Delete account?"
        description="Accounts with payout history cannot be deleted. Accounts without history will be permanently deleted."
        confirmLabel="Delete account"
        loading={deletingAccount}
        onConfirm={() => void removeAccount()}
      />
    </div>
  )
}
