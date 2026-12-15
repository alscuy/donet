import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Activity,
  CheckCircle2,
  Clock3,
  Copy,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  Webhook,
  XCircle,
  Zap,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Skeleton,
  Switch,
  Textarea,
} from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { cn, copyToClipboard, formatDateTime, timeAgo } from '@/lib/utils'

const WEBHOOK_EVENTS = [
  'donation.created',
  'donation.paid',
  'donation.refunded',
  'goal.updated',
  'goal.completed',
  'achievement.unlocked',
  'media.requested',
  'media.approved',
  'media.played',
  'payout.requested',
  'payout.completed',
] as const

type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]

type RecentEvent = {
  id: string
  type: string
  status: string
  attempts: number
  createdAt: string
  deliveredAt: string | null
  lastDelivery: { responseStatus: number | null; success: boolean; durationMs: number | null } | null
}

type Endpoint = {
  id: string
  url: string
  description: string | null
  secret: string
  events: string[]
  isActive: boolean
  failureCount: number
  lastDeliveryAt: string | null
  createdAt: string
  recentEvents: RecentEvent[]
}

type DeliveryEvent = {
  id: string
  type: string
  status: string
  attempts: number
  createdAt: string
  deliveredAt: string | null
  deliveries: Array<{
    id: string
    attempt: number
    responseStatus: number | null
    responseBody: string | null
    durationMs: number | null
    success: boolean
    createdAt: string
  }>
}

type WebhooksResponse = {
  events: readonly string[]
  endpoints: Endpoint[]
  documentation: { signature: string; retries: string }
}

type EndpointForm = {
  id?: string
  url: string
  description: string
  events: string[]
  isActive: boolean
}

const emptyForm: EndpointForm = { url: '', description: '', events: ['donation.paid'], isActive: true }

export function WebhooksPage() {
  const queryClient = useQueryClient()
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<EndpointForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Endpoint | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [rotateTarget, setRotateTarget] = useState<Endpoint | null>(null)
  const [rotating, setRotating] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [revealed, setRevealed] = useState<string | null>(null)
  const [historyTarget, setHistoryTarget] = useState<Endpoint | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['webhooks'],
    queryFn: () => api.get<WebhooksResponse>('/creator/webhooks'),
    refetchInterval: 30_000,
  })

  const endpoints = data?.endpoints ?? []
  const events = data?.events?.length ? data.events : [...WEBHOOK_EVENTS]

  const openCreate = () => {
    setForm(emptyForm)
    setFormError(null)
    setFormOpen(true)
  }

  const openEdit = (endpoint: Endpoint) => {
    setForm({ id: endpoint.id, url: endpoint.url, description: endpoint.description ?? '', events: [...endpoint.events], isActive: endpoint.isActive })
    setFormError(null)
    setFormOpen(true)
  }

  const toggleEvent = (event: string) => {
    setForm((current) => ({
      ...current,
      events: current.events.includes(event) ? current.events.filter((item) => item !== event) : [...current.events, event],
    }))
  }

  const submit = async () => {
    setFormError(null)
    if (!/^https?:\/\//i.test(form.url.trim())) return setFormError('URL must start with http:// or https://')
    if (!form.events.length) return setFormError('Select at least one event.')
    setSaving(true)
    try {
      const payload = { url: form.url.trim(), description: form.description.trim(), events: form.events, isActive: form.isActive }
      if (form.id) {
        await api.patch(`/creator/webhooks/${form.id}`, payload)
        toast.success('Webhook endpoint updated.')
      } else {
        await api.post('/creator/webhooks', payload)
        toast.success('Webhook endpoint created. Copy the signing secret for verification.')
      }
      setFormOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['webhooks'] })
    } catch (caught) {
      setFormError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (endpoint: Endpoint) => {
    setBusyId(endpoint.id)
    try {
      await api.patch(`/creator/webhooks/${endpoint.id}`, { isActive: !endpoint.isActive })
      await queryClient.invalidateQueries({ queryKey: ['webhooks'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setBusyId(null)
    }
  }

  const test = async (endpoint: Endpoint) => {
    setBusyId(endpoint.id)
    try {
      await api.post(`/creator/webhooks/${endpoint.id}/test`)
      toast.success('Test webhook scheduled. Check delivery history in a few seconds.')
      window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: ['webhooks'] }), 2500)
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setBusyId(null)
    }
  }

  const rotate = async () => {
    if (!rotateTarget) return
    setRotating(true)
    try {
      const result = await api.post<{ secret: string; message: string }>(`/creator/webhooks/${rotateTarget.id}/rotate-secret`)
      setRevealed(result.secret)
      setRotateTarget(null)
      toast.success('Signing secret rotated.')
      await queryClient.invalidateQueries({ queryKey: ['webhooks'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setRotating(false)
    }
  }

  const remove = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/creator/webhooks/${deleteTarget.id}`)
      toast.success('Webhook endpoint deleted.')
      setDeleteTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['webhooks'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setDeleting(false)
    }
  }

  const copySecret = async (secret: string) => {
    try {
      await copyToClipboard(secret)
      toast.success('Signing secret copied.')
    } catch {
      toast.error('Failed to copy. Copy it manually from the field.')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Integrations"
        title="Webhook API"
        description="DONET sends HMAC-SHA256 signed events to your endpoint. Verify the signature before processing events."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Reload
            </Button>
            <Button size="sm" onClick={openCreate} leftIcon={<Webhook className="h-3.5 w-3.5" />}>
              New endpoint
            </Button>
          </>
        }
      />

      <Alert tone="info" className="mb-4" icon={<KeyRound className="h-4 w-4" />}>
        The signature is sent in the <code className="rounded bg-black/30 px-1">X-Donet-Signature</code> header. Format: <code className="break-all rounded bg-black/30 px-1">{data?.documentation.signature ?? 't=<timestamp>,v1=<hex HMAC-SHA256(`${timestamp}.${rawBody}`, secret)>'}</code>.
        {' '}{data?.documentation.retries ?? 'Retries up to 5 times with exponential backoff.'}
      </Alert>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((item) => <Skeleton key={item} className="h-48 w-full rounded-2xl" />)}
        </div>
      ) : error ? (
        <div className="surface">
          <EmptyState
            icon={<Webhook className="h-5 w-5" />}
            title="Failed to load webhooks"
            description={error instanceof Error ? error.message : 'Try again.'}
            action={<Button size="sm" variant="outline" onClick={() => void refetch()}>Reload</Button>}
          />
        </div>
      ) : !endpoints.length ? (
        <div className="surface">
          <EmptyState
            icon={<Webhook className="h-5 w-5" />}
            title="No webhook endpoints yet"
            description="Connect DONET to your Discord bot, automation, or backend to receive donation events in real time."
            action={<Button size="sm" onClick={openCreate} leftIcon={<Webhook className="h-3.5 w-3.5" />}>Create endpoint</Button>}
          />
        </div>
      ) : (
        <div className="space-y-3">
          {endpoints.map((endpoint) => {
            const secretVisible = revealed === endpoint.secret
            return (
              <article key={endpoint.id} className={cn('surface overflow-hidden', !endpoint.isActive && 'opacity-70')}>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cn('h-1.5 w-1.5 rounded-full', endpoint.isActive ? 'bg-mint' : 'bg-muted')} />
                      <code className="break-all text-[11px] font-semibold text-ink">{endpoint.url}</code>
                      <Badge tone={endpoint.isActive ? 'success' : 'neutral'} className="text-[8px]">{endpoint.isActive ? 'Active' : 'Inactive'}</Badge>
                      {endpoint.failureCount > 0 ? <Badge tone="danger" className="text-[8px]">{endpoint.failureCount} failed</Badge> : null}
                    </div>
                    {endpoint.description ? <p className="mt-1 text-[10px] text-muted">{endpoint.description}</p> : null}
                    <p className="mt-1 text-[9px] text-muted">
                      {endpoint.events.length} events · created {formatDateTime(endpoint.createdAt)} · {endpoint.lastDeliveryAt ? `last delivery ${timeAgo(endpoint.lastDeliveryAt)}` : 'no deliveries yet'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Switch checked={endpoint.isActive} disabled={busyId === endpoint.id} onChange={() => void toggleActive(endpoint)} />
                    <Button size="xs" variant="outline" loading={busyId === endpoint.id} onClick={() => void test(endpoint)} leftIcon={<Send className="h-3 w-3" />}>Test</Button>
                    <Button size="xs" variant="ghost" onClick={() => setHistoryTarget(endpoint)} leftIcon={<Clock3 className="h-3 w-3" />}>History</Button>
                    <Button size="xs" variant="ghost" onClick={() => openEdit(endpoint)}>Edit</Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setRotateTarget(endpoint)} aria-label="Rotate secret">
                      <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setDeleteTarget(endpoint)} aria-label="Delete endpoint">
                      <Trash2 className="h-3.5 w-3.5 text-coral" />
                    </Button>
                  </div>
                </div>

                <div className="grid gap-3 p-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted">
                      <KeyRound className="h-3 w-3" />
                      Signing secret
                    </p>
                    <div className="flex items-center gap-2">
                      <code className="min-w-0 flex-1 truncate text-[10px] text-ink">
                        {secretVisible ? endpoint.secret : `${endpoint.secret.slice(0, 12)}${'•'.repeat(16)}`}
                      </code>
                      <button
                        type="button"
                        onClick={() => setRevealed(secretVisible ? null : endpoint.secret)}
                        className="rounded-md px-1.5 py-1 text-[9px] font-semibold text-muted hover:bg-white/[0.06] hover:text-ink"
                      >
                        {secretVisible ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void copySecret(endpoint.secret)}
                        className="rounded-md p-1 text-muted hover:bg-white/[0.06] hover:text-ink"
                        aria-label="Copy secret"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1.5 text-[9px] leading-relaxed text-muted/80">Never put the secret in frontend code or a public repository.</p>
                  </div>

                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted">
                      <Zap className="h-3 w-3" />
                      Subscribed events
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {endpoint.events.map((event) => <Badge key={event} tone="brand" className="text-[8px] normal-case tracking-normal">{event}</Badge>)}
                      {!endpoint.events.length ? <span className="text-[10px] text-muted">No events.</span> : null}
                    </div>
                  </div>
                </div>

                {endpoint.recentEvents.length ? (
                  <div className="border-t border-white/[0.06] px-4 py-3">
                    <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.12em] text-muted">Recent deliveries</p>
                    <div className="space-y-1">
                      {endpoint.recentEvents.map((event) => (
                        <div key={event.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.05] bg-white/[0.015] px-2.5 py-1.5 text-[9px]">
                          {event.lastDelivery?.success ? <CheckCircle2 className="h-3 w-3 text-mint" /> : <XCircle className="h-3 w-3 text-coral" />}
                          <span className="font-mono text-ink">{event.type}</span>
                          <Badge tone={event.status === 'DELIVERED' ? 'success' : event.status === 'FAILED' ? 'danger' : 'warning'} className="text-[8px]">{event.status}</Badge>
                          <span className="text-muted">{event.attempts} {event.attempts === 1 ? 'attempt' : 'attempts'}</span>
                          {event.lastDelivery?.responseStatus ? <span className="text-muted">HTTP {event.lastDelivery.responseStatus}</span> : null}
                          {event.lastDelivery?.durationMs ? <span className="text-muted">{event.lastDelivery.durationMs} ms</span> : null}
                          <span className="ml-auto text-muted">{timeAgo(event.createdAt)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}

      <Modal
        open={formOpen}
        onOpenChange={setFormOpen}
        title={form.id ? 'Edit webhook endpoint' : 'New webhook endpoint'}
        description="Endpoints must use HTTPS and respond with 2xx within 10 seconds. The signing secret is generated automatically."
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button size="sm" loading={saving} onClick={() => void submit()}>{form.id ? 'Save' : 'Create endpoint'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          <Field label="Endpoint URL" required hint="Example: https://api.yoursite.com/donet/webhook">
            <Input value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} placeholder="https://…" maxLength={1000} />
          </Field>
          <Field label="Description">
            <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength={255} placeholder="Discord notification bot" className="min-h-[64px]" />
          </Field>
          <div>
            <p className="mb-2 text-xs font-semibold text-ink/90">Events</p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {events.map((event) => {
                const checked = form.events.includes(event)
                return (
                  <button
                    key={event}
                    type="button"
                    onClick={() => toggleEvent(event)}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[10px] transition-colors',
                      checked ? 'border-white/[0.24] bg-white/[0.08] text-ink' : 'border-white/[0.07] bg-white/[0.02] text-muted hover:border-white/[0.15]',
                    )}
                  >
                    <span className={cn('flex h-3.5 w-3.5 items-center justify-center rounded border', checked ? 'border-[#F4F4F2] bg-[#F4F4F2] text-[#0B0B0B]' : 'border-white/25')}>
                      {checked ? <CheckCircle2 className="h-2.5 w-2.5" /> : null}
                    </span>
                    <span className="font-mono">{event}</span>
                  </button>
                )
              })}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
            <Switch checked={form.isActive} onChange={(value) => setForm({ ...form, isActive: value })} label="Active" description="Inactive endpoints do not receive new events." />
          </div>
        </div>
      </Modal>

      <DeliveryHistoryModal endpoint={historyTarget} onClose={() => setHistoryTarget(null)} />

      <Modal
        open={Boolean(revealed)}
        onOpenChange={(open) => !open && setRevealed(null)}
        title="New signing secret"
        description="The old secret is immediately invalid. Update signature verification on your server now."
        footer={<Button size="sm" onClick={() => setRevealed(null)}>Done</Button>}
      >
        {revealed ? (
          <div className="space-y-3">
            <Alert tone="warning">The secret is only shown once in this dialog after rotation.</Alert>
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/30 p-3">
              <code className="min-w-0 flex-1 break-all text-[10px] text-ink">{revealed}</code>
              <Button size="xs" variant="outline" onClick={() => void copySecret(revealed)} leftIcon={<Copy className="h-3 w-3" />}>Copy</Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(rotateTarget)}
        onOpenChange={(open) => !open && setRotateTarget(null)}
        title="Rotate signing secret?"
        description="The old secret stops being valid immediately. In-flight deliveries will fail verification on your side until the secret is updated."
        confirmLabel="Rotate secret"
        tone="primary"
        loading={rotating}
        onConfirm={() => void rotate()}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete webhook endpoint?"
        description="The endpoint and its delivery history will be permanently deleted. New events will no longer be sent."
        confirmLabel="Delete endpoint"
        loading={deleting}
        onConfirm={() => void remove()}
      />
    </div>
  )
}

function DeliveryHistoryModal({ endpoint, onClose }: { endpoint: Endpoint | null; onClose: () => void }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['webhook-deliveries', endpoint?.id],
    queryFn: () => api.get<{ events: DeliveryEvent[] }>(`/creator/webhooks/${endpoint!.id}/deliveries`),
    enabled: Boolean(endpoint),
  })

  return (
    <Modal
      open={Boolean(endpoint)}
      onOpenChange={(open) => !open && onClose()}
      title="Delivery history"
      description={endpoint?.url}
      size="xl"
    >
      {isLoading ? (
        <div className="space-y-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-20 w-full rounded-xl" />)}</div>
      ) : error ? (
        <EmptyState icon={<Webhook className="h-5 w-5" />} title="Failed to load deliveries" description={error instanceof Error ? error.message : 'Try again.'} />
      ) : !data?.events.length ? (
        <EmptyState icon={<Activity className="h-5 w-5" />} title="No deliveries yet" description="Send a test webhook to see delivery attempts." />
      ) : (
        <div className="space-y-2">
          {data.events.map((event) => (
            <div key={event.id} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-semibold text-ink">{event.type}</span>
                <Badge tone={event.status === 'DELIVERED' ? 'success' : event.status === 'FAILED' ? 'danger' : 'warning'} className="text-[8px]">{event.status}</Badge>
                <span className="text-[9px] text-muted">{event.attempts} {event.attempts === 1 ? 'attempt' : 'attempts'} · {formatDateTime(event.createdAt)}</span>
                {event.deliveredAt ? <span className="text-[9px] text-mint">delivered {formatDateTime(event.deliveredAt)}</span> : null}
              </div>
              <div className="mt-2 space-y-1">
                {event.deliveries.map((delivery) => (
                  <div key={delivery.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-black/20 px-2.5 py-1.5 text-[9px]">
                    {delivery.success ? <CheckCircle2 className="h-3 w-3 text-mint" /> : <XCircle className="h-3 w-3 text-coral" />}
                    <span className="text-muted">Attempt {delivery.attempt}</span>
                    <span className={cn('font-mono', delivery.success ? 'text-mint' : 'text-coral')}>{delivery.responseStatus ?? 'no response'}</span>
                    {delivery.durationMs ? <span className="text-muted">{delivery.durationMs} ms</span> : null}
                    <span className="ml-auto text-muted">{timeAgo(delivery.createdAt)}</span>
                    {delivery.responseBody ? <p className="w-full truncate font-mono text-[8px] text-muted/80">{delivery.responseBody}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}
