import {
  useState } from 'react'
import { useQuery,
  useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Bell,
  Edit2,
  Plus,
  Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Skeleton,
} from '@/components/ui'
import { Modal, ConfirmDialog } from '@/components/Modal'
import { api, errorMessage } from '@/lib/api'

type StreamAlert = {
  id: string
  type: string
  name: string
  soundUrl: string | null
  imageUrl: string | null
  durationSec: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

type AlertResponse = { alerts: StreamAlert[] }

const typeGuide = [
  { type: 'FOLLOW', description: 'New follower' },
  { type: 'SUBSCRIBE', description: 'Channel subscription' },
  { type: 'DONATION', description: 'Extra alert layered on top of the main donation alert' },
  { type: 'HOST', description: 'Host or raid from another creator' },
  { type: 'CHEER', description: 'Bits or cheer event' },
]

export function StreamAlertsPage() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<StreamAlert | null>(null)
  const [type, setType] = useState('DONATION')
  const [name, setName] = useState('')
  const [soundUrl, setSoundUrl] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [durationSec, setDurationSec] = useState('8')
  const [isActive, setIsActive] = useState(true)
  const [delId, setDelId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const { data, isLoading } = useQuery<AlertResponse>({
    queryKey: ['stream-alerts'],
    queryFn: () => api.get<AlertResponse>('/creator/stream-alerts'),
  })
  const items = data?.alerts ?? []

  const reset = () => {
    setEditing(null)
    setType('DONATION')
    setName('')
    setSoundUrl('')
    setImageUrl('')
    setDurationSec('8')
    setIsActive(true)
  }

  const openCreate = () => {
    reset()
    setOpen(true)
  }

  const openEdit = (item: StreamAlert) => {
    setEditing(item)
    setType(item.type)
    setName(item.name)
    setSoundUrl(item.soundUrl ?? '')
    setImageUrl(item.imageUrl ?? '')
    setDurationSec(String(item.durationSec))
    setIsActive(item.isActive)
    setOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const payload = {
        type,
        name,
        soundUrl: soundUrl || null,
        imageUrl: imageUrl || null,
        durationSec: Number(durationSec),
        isActive,
      }
      if (editing) {
        await api.patch(`/creator/stream-alerts/${editing.id}`, payload)
        toast.success('Alert updated.')
      } else {
        await api.post('/creator/stream-alerts', payload)
        toast.success('Stream alert created.')
      }
      setOpen(false)
      reset()
      await queryClient.invalidateQueries({ queryKey: ['stream-alerts'] })
    } catch (err: unknown) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (!delId) return
    setLoading(true)
    try {
      await api.delete(`/creator/stream-alerts/${delId}`)
      toast.success('Alert deleted.')
      setDelId(null)
      await queryClient.invalidateQueries({ queryKey: ['stream-alerts'] })
    } catch (err: unknown) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Live studio"
        title="Stream alerts"
        description="Non-donation alerts for follows, subscriptions, hosts, and cheers, with optional custom sound and image for OBS."
        actions={
          <Button onClick={openCreate} size="sm" leftIcon={<Plus className="h-4 w-4" />}>
            Add alert
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Configured alerts</CardTitle>
              <p className="mt-1 text-[13px] text-muted">Alerts are available to overlay widgets by type.</p>
            </div>
            <Badge tone="neutral">{items.length}</Badge>
          </CardHeader>
          <CardContent className="pt-4">
            {isLoading ? (
              <div className="space-y-3">
                {[0, 1].map((item) => (
                  <Skeleton key={item} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                icon={<Bell className="h-5 w-5" />}
                title="No stream alerts yet"
                description="Create an alert to show a custom message, sound, or image when an event happens on stream."
                action={
                  <Button size="sm" variant="outline" onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
                    Add alert
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {items.map((item) => (
                  <div key={item.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="neutral">{item.type}</Badge>
                        <Badge tone={item.isActive ? 'success' : 'neutral'}>{item.isActive ? 'Active' : 'Inactive'}</Badge>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-ink">{item.name}</p>
                      <p className="mt-1 text-xs text-muted">
                        {item.durationSec}s duration
                        {item.soundUrl ? ' · custom sound' : ''}
                        {item.imageUrl ? ' · custom image' : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(item)} aria-label={`Edit ${item.name}`} title="Edit">
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDelId(item.id)}
                        aria-label={`Delete ${item.name}`}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4 text-coral" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="self-start">
          <CardHeader>
            <CardTitle>Alert types</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {typeGuide.map((item) => (
              <div key={item.type} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-muted">
                <Badge tone="neutral" className="mt-0.5 shrink-0">
                  {item.type}
                </Badge>
                <span>{item.description}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Modal
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) reset()
        }}
        title={editing ? 'Edit alert' : 'Add a stream alert'}
        description="Choose when the alert fires and what plays on stream."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" form="stream-alert-form" size="sm" loading={loading}>
              {editing ? 'Save changes' : 'Add alert'}
            </Button>
          </>
        }
      >
        <form id="stream-alert-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Event type" hint="For example FOLLOW, SUBSCRIBE, HOST, or CHEER.">
              <Input value={type} onChange={(e) => setType(e.target.value)} placeholder="DONATION" required />
            </Field>
            <Field label="Display name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. New follower" required />
            </Field>
          </div>
          <Field label="Duration (seconds)" hint="How long the alert stays on the overlay.">
            <Input type="number" min={1} value={durationSec} onChange={(e) => setDurationSec(e.target.value)} placeholder="8" required />
          </Field>
          <Field label="Sound URL (MP3 or WAV)" hint="Leave blank to show the alert without sound.">
            <div className="space-y-2">
              <Input value={soundUrl} onChange={(e) => setSoundUrl(e.target.value)} placeholder="https://cdn.example.com/alert.mp3" />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!soundUrl.trim()}
                onClick={() => { const a = new Audio(soundUrl.trim()); void a.play().catch(() => { /* ignore */ }); }}
              >
                Play sound
              </Button>
            </div>
          </Field>
          <Field label="Image URL" hint="Optional image shown with the alert.">
            <Input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://cdn.example.com/image.png" />
          </Field>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
            <Checkbox checked={isActive} onChange={setIsActive} label="Enable this alert" />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={delId !== null}
        onOpenChange={(next) => {
          if (!next) setDelId(null)
        }}
        confirmLabel="Delete alert"
        loading={loading}
        onConfirm={() => void handleDelete()}
        title="Delete this alert?"
        description="It will be removed from the list and will no longer fire on your overlay."
      />
    </div>
  )
}
