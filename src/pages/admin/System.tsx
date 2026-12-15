import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Filter,
  RefreshCw,
  Save,
  ScrollText,
  Search,
  Settings2,
  Webhook,
  XCircle,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Pagination,
  Segmented,
  Skeleton,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import { DataTable, QueryState, TableRow, TableScroll, TableShell, Td, Th } from '@/components/DataTable'
import { api, errorMessage, qs } from '@/lib/api'
import { formatDateTime, timeAgo } from '@/lib/utils'

type PaginationShape = { page: number; pageSize: number; total: number; pages: number }

/* ----------------------------------------------------------------- webhooks */

type AdminWebhook = {
  id: string
  url: string
  creator: { username: string; displayName: string }
  events: string[]
  isActive: boolean
  failureCount: number
  lastDeliveryAt: string | null
  eventCount: number
  recentEvents: Array<{ id: string; type: string; status: string; attempts: number; createdAt: string }>
}

type PaymentWebhookError = {
  id: string
  provider: string
  eventId: string
  error: string
  verified: boolean
  createdAt: string
}

type AdminWebhooksResponse = { endpoints: AdminWebhook[]; paymentWebhookErrors: PaymentWebhookError[] }

export function AdminWebhooksPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-webhooks'],
    queryFn: () => api.get<AdminWebhooksResponse>('/admin/webhooks'),
    refetchInterval: 60_000,
  })

  const endpoints = data?.endpoints ?? []
  const failures = endpoints.reduce((sum, endpoint) => sum + endpoint.failureCount, 0)

  return (
    <div>
      <PageHeader
        eyebrow="System"
        title="Platform webhooks"
        description="Creator webhook endpoints and payment webhook errors from the gateway. All deliveries use HMAC signatures."
        actions={<Button variant="outline" size="sm" onClick={() => void refetch()}><RefreshCw className="h-3.5 w-3.5" />Reload</Button>}
      />

      <div className="mb-4 grid gap-2.5 sm:grid-cols-3">
        <div className="surface flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.07] text-ink"><Webhook className="h-4 w-4" /></span>
          <div><p className="text-lg font-extrabold leading-none text-ink">{endpoints.length}</p><p className="mt-0.5 text-[9px] text-muted">creator endpoints</p></div>
        </div>
        <div className="surface flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-mint/12 text-[#8cebcc]"><CheckCircle2 className="h-4 w-4" /></span>
          <div><p className="text-lg font-extrabold leading-none text-ink">{endpoints.filter((endpoint) => endpoint.isActive).length}</p><p className="mt-0.5 text-[9px] text-muted">active endpoints</p></div>
        </div>
        <div className="surface flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-coral/12 text-[#ffb4a8]"><AlertTriangle className="h-4 w-4" /></span>
          <div><p className="text-lg font-extrabold leading-none text-ink">{failures}</p><p className="mt-0.5 text-[9px] text-muted">cumulative failures</p></div>
        </div>
      </div>

      <div className="space-y-4">
        <Section title="Creator endpoints" description="List of endpoints that receive events from creators.">
          <TableShell>
            <TableScroll>
              <DataTable>
                <thead>
                  <tr>
                    <Th>Endpoint</Th>
                    <Th>Creator</Th>
                    <Th>Event</Th>
                    <Th>Status</Th>
                    <Th>Delivery</Th>
                    <Th>Last activity</Th>
                  </tr>
                </thead>
                <tbody>
                  <QueryState
                    loading={isLoading}
                    error={error}
                    empty={!endpoints.length}
                    emptyTitle="No endpoints yet"
                    emptyDescription="Creators who add webhooks will appear here."
                    onRetry={() => void refetch()}
                    columns={6}
                  >
                    {endpoints.map((endpoint) => (
                      <TableRow key={endpoint.id}>
                        <Td>
                          <code className="break-all text-[10px] font-semibold text-ink">{endpoint.url}</code>
                          <p className="mt-0.5 font-mono text-[8px] text-muted">{endpoint.id}</p>
                        </Td>
                        <Td>
                          <a href={`/@${endpoint.creator.username}`} target="_blank" rel="noreferrer" className="text-[10px] font-semibold text-ink hover:underline">@{endpoint.creator.username}</a>
                          <p className="text-[9px] text-muted">{endpoint.creator.displayName}</p>
                        </Td>
                        <Td>
                          <div className="flex max-w-[220px] flex-wrap gap-1">
                            {endpoint.events.slice(0, 3).map((event) => <Badge key={event} tone="brand" className="text-[7px] normal-case tracking-normal">{event}</Badge>)}
                            {endpoint.events.length > 3 ? <Badge tone="neutral" className="text-[7px]">+{endpoint.events.length - 3}</Badge> : null}
                          </div>
                        </Td>
                        <Td>
                          <Badge tone={endpoint.isActive ? 'success' : 'neutral'} className="text-[8px]">{endpoint.isActive ? 'Active' : 'Inactive'}</Badge>
                          {endpoint.failureCount ? <p className="mt-1 text-[8px] text-coral">{endpoint.failureCount} failed</p> : null}
                        </Td>
                        <Td className="text-[10px] text-ink">{endpoint.eventCount}</Td>
                        <Td className="max-w-[240px]">
                          {endpoint.recentEvents.length ? (
                            <div className="space-y-0.5">
                              {endpoint.recentEvents.slice(0, 2).map((event) => (
                                <div key={event.id} className="flex items-center gap-1.5 text-[8px]">
                                  {event.status === 'DELIVERED' ? <CheckCircle2 className="h-2.5 w-2.5 text-mint" /> : <XCircle className="h-2.5 w-2.5 text-coral" />}
                                  <span className="font-mono text-muted">{event.type}</span>
                                  <span className="text-muted/70">{timeAgo(event.createdAt)}</span>
                                </div>
                              ))}
                            </div>
                          ) : <span className="text-[9px] text-muted">-</span>}
                          {endpoint.lastDeliveryAt ? <p className="mt-1 text-[8px] text-muted">last {timeAgo(endpoint.lastDeliveryAt)}</p> : null}
                        </Td>
                      </TableRow>
                    ))}
                  </QueryState>
                </tbody>
              </DataTable>
            </TableScroll>
          </TableShell>
        </Section>

        <Section title="Payment webhook errors" description="Gateway payloads that failed verification or processing. Check the signing secret configuration.">
          {isLoading ? (
            <div className="space-y-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-12 w-full" />)}</div>
          ) : !data?.paymentWebhookErrors.length ? (
            <EmptyState icon={<CheckCircle2 className="h-5 w-5 text-mint" />} title="No webhook errors" description="All payment webhooks are verified and processed successfully." />
          ) : (
            <div className="space-y-2">
              {data.paymentWebhookErrors.map((webhook) => (
                <div key={webhook.id} className="rounded-xl border border-coral/20 bg-coral/[0.04] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="danger" className="text-[8px]">{webhook.provider}</Badge>
                    <span className="font-mono text-[9px] text-ink">{webhook.eventId}</span>
                    <Badge tone={webhook.verified ? 'success' : 'warning'} className="text-[8px]">{webhook.verified ? 'Verified' : 'Unverified'}</Badge>
                    <span className="ml-auto text-[8px] text-muted">{formatDateTime(webhook.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 break-all font-mono text-[9px] text-[#ffc0b7]">{webhook.error}</p>
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>
    </div>
  )
}

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2">
        <h2 className="text-sm font-bold text-ink">{title}</h2>
        <p className="text-[10px] text-muted">{description}</p>
      </div>
      {children}
    </section>
  )
}

/* ----------------------------------------------------------------- settings */

type SystemSetting = { key: string; value: unknown; description: string | null }

type SettingsResponse = { settings: SystemSetting[] }

function displayValue(value: unknown) {
  if (typeof value === 'string') return value
  return JSON.stringify(value, null, 2)
}

function parseValue(raw: string): { ok: true; value: unknown } | { ok: false } {
  const trimmed = raw.trim()
  if (!trimmed) return { ok: true, value: '' }
  try {
    return { ok: true, value: JSON.parse(trimmed) as unknown }
  } catch {
    return { ok: true, value: raw }
  }
}

export function AdminSettingsPage() {
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => api.get<SettingsResponse>('/admin/settings'),
  })

  useEffect(() => {
    if (!data) return
    const next: Record<string, string> = {}
    data.settings.forEach((setting) => { next[setting.key] = displayValue(setting.value) })
    setDrafts(next)
  }, [data])

  const dirty = useMemo(() => {
    if (!data) return false
    return data.settings.some((setting) => drafts[setting.key] !== undefined && drafts[setting.key] !== displayValue(setting.value))
  }, [data, drafts])

  const save = async () => {
    if (!data) return
    setFormError(null)
    const payload: Record<string, unknown> = {}
    for (const setting of data.settings) {
      const raw = drafts[setting.key]
      if (raw === undefined) continue
      const parsed = parseValue(raw)
      if (!parsed.ok) {
        setFormError(`The value for ${setting.key} is invalid.`)
        return
      }
      payload[setting.key] = parsed.value
    }
    setSaving(true)
    try {
      await api.put('/admin/settings', payload)
      toast.success('System settings saved.')
      await queryClient.invalidateQueries({ queryKey: ['admin-settings'] })
    } catch (caught) {
      setFormError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="System"
        title="Platform settings"
        description="Global DONET configuration. JSON/boolean/number values must be valid. Changes are recorded in the activity log."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>Reload</Button>
            <Button size="sm" loading={saving} disabled={!dirty} onClick={() => void save()} leftIcon={<Save className="h-3.5 w-3.5" />}>Save all</Button>
          </>
        }
      />

      {formError ? <Alert tone="danger" className="mb-4">{formError}</Alert> : null}
      {dirty ? <Alert tone="warning" className="mb-4" icon={<Settings2 className="h-4 w-4" />}>You have unsaved changes.</Alert> : null}

      {isLoading ? (
        <div className="space-y-2">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-24 w-full rounded-2xl" />)}</div>
      ) : error ? (
        <div className="surface p-4 text-xs text-muted">Failed to load settings: {error instanceof Error ? error.message : 'Try again.'}</div>
      ) : !data?.settings.length ? (
        <EmptyState icon={<Settings2 className="h-5 w-5" />} title="No settings yet" description="Run the seed to populate the default settings." />
      ) : (
        <div className="space-y-2">
          {data.settings.map((setting) => {
            const raw = drafts[setting.key] ?? ''
            const original = displayValue(setting.value)
            const changed = raw !== original
            const isLong = raw.length > 60 || raw.includes('\n')
            return (
              <div key={setting.key} className={`surface p-4 ${changed ? 'border-white/[0.22]' : ''}`}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <code className="text-[11px] font-semibold text-ink">{setting.key}</code>
                      <Badge tone="neutral" className="text-[8px]">{typeof setting.value}</Badge>
                      {changed ? <Badge tone="brand" className="text-[8px]">Changed</Badge> : null}
                    </div>
                    {setting.description ? <p className="mt-0.5 text-[9px] text-muted">{setting.description}</p> : null}
                  </div>
                  <span className="text-[8px] text-muted">JSON value</span>
                </div>
                {isLong ? (
                  <Textarea
                    value={raw}
                    onChange={(event) => setDrafts({ ...drafts, [setting.key]: event.target.value })}
                    className="font-mono text-[10px]"
                    rows={3}
                  />
                ) : (
                  <Input
                    value={raw}
                    onChange={(event) => setDrafts({ ...drafts, [setting.key]: event.target.value })}
                    className="font-mono text-[11px]"
                  />
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* --------------------------------------------------------------------- logs */

type AdminLog = {
  id: string
  action: string
  entityType: string | null
  entityId: string | null
  metadata: Record<string, unknown> | null
  ip: string | null
  createdAt: string
  actor: { id: string; name: string; email: string; role: string } | null
}

type LogsResponse = { logs: AdminLog[]; pagination: PaginationShape }

export function AdminLogsPage() {
  const [page, setPage] = useState(1)
  const [action, setAction] = useState('')
  const [search, setSearch] = useState('')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-logs', page, action],
    queryFn: () => api.get<LogsResponse>(`/admin/logs${qs({ page, pageSize: 25, action })}`),
  })

  const logs = (data?.logs ?? []).filter((log) => {
    if (!search.trim()) return true
    const needle = search.trim().toLowerCase()
    return log.action.toLowerCase().includes(needle) || (log.actor?.name ?? '').toLowerCase().includes(needle) || (log.entityType ?? '').toLowerCase().includes(needle)
  })

  return (
    <div>
      <PageHeader
        eyebrow="System"
        title="Activity log"
        description="Audit trail for admin, creator, and system actions. Metadata is stored for investigation."
        actions={<Button variant="outline" size="sm" onClick={() => void refetch()}><RefreshCw className="h-3.5 w-3.5" />Reload</Button>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input value={action} onChange={(event) => { setAction(event.target.value); setPage(1) }} placeholder="Filter action, e.g. admin.payout" className="h-9 pl-8 text-xs" />
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search actor / entity on this page" className="h-9 pl-8 text-xs" />
        </div>
      </div>

      <TableShell>
        <TableScroll>
          <DataTable>
            <thead>
              <tr>
                <Th>Time</Th>
                <Th>Actor</Th>
                <Th>Action</Th>
                <Th>Entity</Th>
                <Th>Metadata</Th>
                <Th>IP</Th>
              </tr>
            </thead>
            <tbody>
              <QueryState
                loading={isLoading}
                error={error}
                empty={!logs.length}
                emptyTitle="No logs"
                emptyDescription="Activity will be recorded after an admin or creator action."
                onRetry={() => void refetch()}
                columns={6}
              >
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <Td className="whitespace-nowrap text-[9px] text-muted">
                      <p>{formatDateTime(log.createdAt)}</p>
                      <p>{timeAgo(log.createdAt)}</p>
                    </Td>
                    <Td>
                      {log.actor ? (
                        <>
                          <p className="text-[10px] font-semibold text-ink">{log.actor.name}</p>
                          <p className="text-[8px] text-muted">{log.actor.email} · {log.actor.role}</p>
                        </>
                      ) : <span className="text-[9px] text-muted">System</span>}
                    </Td>
                    <Td><code className="text-[10px] font-semibold text-ink">{log.action}</code></Td>
                    <Td>
                      <p className="text-[9px] text-muted">{log.entityType ?? '-'}</p>
                      {log.entityId ? <p className="font-mono text-[8px] text-muted/70">{log.entityId}</p> : null}
                    </Td>
                    <Td className="max-w-[280px]">
                      {log.metadata ? (
                        <pre className="max-h-20 overflow-auto whitespace-pre-wrap break-all rounded bg-black/20 px-2 py-1 font-mono text-[8px] text-muted">
                          {JSON.stringify(log.metadata, null, 1)}
                        </pre>
                      ) : <span className="text-[9px] text-muted">-</span>}
                    </Td>
                    <Td className="font-mono text-[8px] text-muted">{log.ip ?? '-'}</Td>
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
