import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { BadgeCheck, Check, ExternalLink, Landmark, Search, ShieldCheck, ShieldX, Users, Wallet } from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  Field,
  Input,
  PageHeader,
  Pagination,
  Segmented,
  StatusBadge,
} from '@/components/ui'
import { DataTable, QueryState, TableRow, TableScroll, TableShell, Td, Th } from '@/components/DataTable'
import { api, errorMessage, qs } from '@/lib/api'
import { formatDate, formatIdr, formatNumber, timeAgo } from '@/lib/utils'

type PaginationShape = { page: number; pageSize: number; total: number; pages: number }

type AdminUser = {
  id: string
  name: string
  email: string
  role: 'ADMIN' | 'USER'
  avatarUrl: string | null
  isSuspended: boolean
  emailVerifiedAt: string | null
  lastLoginAt: string | null
  createdAt: string
  creatorProfile: {
    username: string
    displayName: string
    isVerified: boolean
    donationCount: number
    supporterCount: number
    wallet: { availableBalance: number; pendingBalance: number } | null
  } | null
}

type UsersResponse = { users: AdminUser[]; pagination: PaginationShape }

export function AdminUsersPage() {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('ALL')
  const [target, setTarget] = useState<AdminUser | null>(null)
  const [working, setWorking] = useState(false)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-users', page, search, role],
    queryFn: () => api.get<UsersResponse>(`/admin/users${qs({ page, pageSize: 15, q: search, role })}`),
  })

  const changeSuspension = async () => {
    if (!target) return
    setWorking(true)
    try {
      await api.patch(`/admin/users/${target.id}/suspension`, { isSuspended: !target.isSuspended })
      toast.success(target.isSuspended ? 'Account reactivated.' : 'Account suspended and sessions revoked.')
      setTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setWorking(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Platform users"
        description="Manage admin and creator accounts. Suspension revokes all active refresh tokens for the user."
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Segmented
          size="sm"
          value={role}
          onChange={(value) => { setRole(value); setPage(1) }}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'USER', label: 'Creator' },
            { value: 'ADMIN', label: 'Admin' },
          ]}
        />
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search name, email, or username" className="h-9 pl-8 text-xs" />
        </div>
      </div>

      <TableShell>
        <TableScroll>
          <DataTable>
            <thead>
              <tr>
                <Th>User</Th>
                <Th>Role</Th>
                <Th>Creator</Th>
                <Th className="text-right">Donations / supporters</Th>
                <Th className="text-right">Balance</Th>
                <Th>Status</Th>
                <Th>Joined</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              <QueryState
                loading={isLoading}
                error={error}
                empty={!data?.users.length}
                emptyTitle="No users"
                emptyDescription="Try changing the filter or search query."
                onRetry={() => void refetch()}
                columns={8}
              >
                {data?.users.map((user) => (
                  <TableRow key={user.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar src={user.avatarUrl} name={user.name} size={32} />
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-semibold text-ink">{user.name}</p>
                          <p className="truncate text-[9px] text-muted">{user.email}</p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={user.role === 'ADMIN' ? 'coral' : 'brand'}>{user.role}</Badge>
                    </Td>
                    <Td>
                      {user.creatorProfile ? (
                        <div>
                          <a href={`/@${user.creatorProfile.username}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink hover:underline">
                            @{user.creatorProfile.username}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                          <p className="text-[9px] text-muted">{user.creatorProfile.isVerified ? 'Verified' : 'Unverified'}</p>
                        </div>
                      ) : (
                        <span className="text-[10px] text-muted">-</span>
                      )}
                    </Td>
                    <Td className="text-right">
                      {user.creatorProfile ? (
                        <>
                          <p className="text-[10px] font-semibold text-ink">{formatNumber(user.creatorProfile.donationCount)}</p>
                          <p className="text-[9px] text-muted">{formatNumber(user.creatorProfile.supporterCount)} supporter</p>
                        </>
                      ) : <span className="text-[10px] text-muted">-</span>}
                    </Td>
                    <Td className="text-right">
                      {user.creatorProfile?.wallet ? (
                        <>
                          <p className="font-mono text-[10px] font-semibold text-mint">{formatIdr(user.creatorProfile.wallet.availableBalance)}</p>
                          <p className="font-mono text-[9px] text-muted">pending {formatIdr(user.creatorProfile.wallet.pendingBalance)}</p>
                        </>
                      ) : <span className="text-[10px] text-muted">-</span>}
                    </Td>
                    <Td>
                      <div className="flex flex-col gap-1">
                        <Badge tone={user.isSuspended ? 'danger' : 'success'} className="w-fit text-[8px]">{user.isSuspended ? 'Suspended' : 'Active'}</Badge>
                        <span className={`text-[8px] ${user.emailVerifiedAt ? 'text-mint' : 'text-amber-300'}`}>{user.emailVerifiedAt ? 'Email verified' : 'Email not verified'}</span>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap text-[9px] text-muted">
                      <p>{formatDate(user.createdAt)}</p>
                      <p>{user.lastLoginAt ? `signed in ${timeAgo(user.lastLoginAt)}` : 'never signed in'}</p>
                    </Td>
                    <Td>
                      {user.role !== 'ADMIN' ? (
                        <Button
                          variant={user.isSuspended ? 'success' : 'ghost'}
                          size="xs"
                          onClick={() => setTarget(user)}
                          leftIcon={user.isSuspended ? <ShieldCheck className="h-3 w-3" /> : <ShieldX className="h-3 w-3 text-coral" />}
                          className={user.isSuspended ? '' : 'text-coral hover:text-coral'}
                        >
                          {user.isSuspended ? 'Reactivate' : 'Suspend'}
                        </Button>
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

      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(open) => !open && setTarget(null)}
        title={target?.isSuspended ? 'Reactivate account?' : 'Suspend account?'}
        description={
          target?.isSuspended
            ? 'The user can sign in again and access the dashboard as usual.'
            : 'The user will not be able to sign in, and all active refresh tokens are revoked immediately. Donation and ledger data remain intact.'
        }
        confirmLabel={target?.isSuspended ? 'Reactivate account' : 'Suspend account'}
        tone={target?.isSuspended ? 'primary' : 'danger'}
        loading={working}
        onConfirm={() => void changeSuspension()}
      />
    </div>
  )
}

/* ----------------------------------------------------------------- creators */

type AdminCreator = {
  id: string
  username: string
  displayName: string
  email: string
  category: string | null
  isVerified: boolean
  isFeatured: boolean
  isSuspended: boolean
  donationPageEnabled: boolean
  createdAt: string
  donationCount: number
  totalDonations: number
  supporterCount: number
  wallet: { availableBalance: number; pendingBalance: number; totalEarned: number } | null
}

type CreatorsResponse = { creators: AdminCreator[]; pagination: PaginationShape }

export function AdminCreatorsPage() {
  const [page, setPage] = useState(1)
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-creators', page],
    queryFn: () => api.get<CreatorsResponse>(`/admin/creators${qs({ page, pageSize: 15 })}`),
  })

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Creators"
        description="List of creators, donation performance, and wallet balances. Creator verification is managed through the internal flow."
      />

      <TableShell>
        <TableScroll>
          <DataTable>
            <thead>
              <tr>
                <Th>Creator</Th>
                <Th>Category</Th>
                <Th className="text-right">Donations</Th>
                <Th className="text-right">Supporters</Th>
                <Th className="text-right">Available balance</Th>
                <Th>Status</Th>
                <Th>Joined</Th>
              </tr>
            </thead>
            <tbody>
              <QueryState
                loading={isLoading}
                error={error}
                empty={!data?.creators.length}
                emptyTitle="No creators yet"
                onRetry={() => void refetch()}
                columns={7}
              >
                {data?.creators.map((creator) => (
                  <TableRow key={creator.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-[10px] font-bold text-ink">
                          {creator.displayName.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <a href={`/@${creator.username}`} target="_blank" rel="noreferrer" className="truncate text-[11px] font-semibold text-ink hover:underline">
                              @{creator.username}
                            </a>
                            {creator.isVerified ? <BadgeCheck className="h-3 w-3 shrink-0 text-ink" /> : null}
                            {creator.isFeatured ? <Badge tone="brand" className="text-[7px]">Featured</Badge> : null}
                          </div>
                          <p className="truncate text-[9px] text-muted">{creator.displayName} · {creator.email}</p>
                        </div>
                      </div>
                    </Td>
                    <Td><span className="text-[10px] text-muted">{creator.category ?? '-'}</span></Td>
                    <Td className="text-right">
                      <p className="font-mono text-[10px] font-semibold text-ink">{formatIdr(creator.totalDonations)}</p>
                      <p className="text-[9px] text-muted">{formatNumber(creator.donationCount)} transactions</p>
                    </Td>
                    <Td className="text-right text-[10px] text-ink">{formatNumber(creator.supporterCount)}</Td>
                    <Td className="text-right">
                      <p className="font-mono text-[10px] font-semibold text-mint">{formatIdr(creator.wallet?.availableBalance ?? 0)}</p>
                      <p className="font-mono text-[9px] text-muted">pending {formatIdr(creator.wallet?.pendingBalance ?? 0)}</p>
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={creator.isSuspended ? 'danger' : 'success'} className="text-[8px]">{creator.isSuspended ? 'Suspended' : 'Active'}</Badge>
                        <Badge tone={creator.donationPageEnabled ? 'info' : 'neutral'} className="text-[8px]">{creator.donationPageEnabled ? 'Donation page on' : 'Donation page off'}</Badge>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap text-[9px] text-muted">{formatDate(creator.createdAt)}</Td>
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

/* ----------------------------------------------------------------- accounts */

type AdminAccount = {
  id: string
  type: 'BANK' | 'EWALLET'
  provider: string
  accountNumber: string
  accountName: string
  isVerified: boolean
  isDefault: boolean
  createdAt: string
  creator: { username: string; displayName: string }
}

type AccountsResponse = { accounts: AdminAccount[] }

export function AdminAccountsPage() {
  const queryClient = useQueryClient()
  const [target, setTarget] = useState<AdminAccount | null>(null)
  const [working, setWorking] = useState(false)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-accounts'],
    queryFn: () => api.get<AccountsResponse>('/admin/payout-accounts'),
  })

  const toggleVerification = async () => {
    if (!target) return
    setWorking(true)
    try {
      await api.patch(`/admin/payout-accounts/${target.id}/verify`, { isVerified: !target.isVerified })
      toast.success(target.isVerified ? 'Account verification revoked.' : 'Account verified.')
      setTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['admin-accounts'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setWorking(false)
    }
  }

  const accounts = data?.accounts ?? []
  const unverified = accounts.filter((account) => !account.isVerified).length

  return (
    <div>
      <PageHeader
        eyebrow="Finance"
        title="Payout accounts"
        description="Verify creator accounts before payouts can be approved. Unverified accounts block approve and complete actions."
        actions={<Badge tone={unverified ? 'warning' : 'success'}>{unverified} unverified</Badge>}
      />

      <TableShell>
        <TableScroll>
          <DataTable>
            <thead>
              <tr>
                <Th>Creator</Th>
                <Th>Type</Th>
                <Th>Provider</Th>
                <Th>Account number</Th>
                <Th>Holder</Th>
                <Th>Status</Th>
                <Th>Added</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              <QueryState
                loading={isLoading}
                error={error}
                empty={!accounts.length}
                emptyTitle="No accounts yet"
                emptyDescription="Creators who add payout accounts will appear here for verification."
                onRetry={() => void refetch()}
                columns={8}
              >
                {accounts.map((account) => (
                  <TableRow key={account.id}>
                    <Td>
                      <a href={`/@${account.creator.username}`} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-ink hover:underline">@{account.creator.username}</a>
                      <p className="text-[9px] text-muted">{account.creator.displayName}</p>
                    </Td>
                    <Td><Badge tone={account.type === 'BANK' ? 'info' : 'brand'} className="text-[8px]">{account.type}</Badge></Td>
                    <Td className="text-[10px] font-semibold text-ink">{account.provider}</Td>
                    <Td className="font-mono text-[10px] text-ink">{account.accountNumber}</Td>
                    <Td className="text-[10px] text-ink">{account.accountName}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={account.isVerified ? 'success' : 'warning'} className="text-[8px]">{account.isVerified ? 'Verified' : 'Pending'}</Badge>
                        {account.isDefault ? <Badge tone="brand" className="text-[8px]">Primary</Badge> : null}
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap text-[9px] text-muted">{formatDate(account.createdAt)}</Td>
                    <Td>
                      <Button
                        variant={account.isVerified ? 'ghost' : 'success'}
                        size="xs"
                        onClick={() => setTarget(account)}
                        leftIcon={account.isVerified ? <ShieldX className="h-3 w-3 text-coral" /> : <Check className="h-3 w-3" />}
                        className={account.isVerified ? 'text-coral hover:text-coral' : ''}
                      >
                        {account.isVerified ? 'Revoke' : 'Verify'}
                      </Button>
                    </Td>
                  </TableRow>
                ))}
              </QueryState>
            </tbody>
          </DataTable>
        </TableScroll>
      </TableShell>

      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(open) => !open && setTarget(null)}
        title={target?.isVerified ? 'Revoke account verification?' : 'Verify account?'}
        description={
          target?.isVerified
            ? 'The creator cannot submit new payout requests to this account until it is verified again. Payouts already in progress will continue to be processed.'
            : `Make sure the number and account holder match: ${target?.provider} ${target?.accountNumber} · Holder: ${target?.accountName}.`
        }
        confirmLabel={target?.isVerified ? 'Revoke verification' : 'Verify account'}
        tone={target?.isVerified ? 'danger' : 'primary'}
        loading={working}
        onConfirm={() => void toggleVerification()}
      />
    </div>
  )
}
