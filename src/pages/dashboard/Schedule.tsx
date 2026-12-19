import {
  useState } from 'react'
import { useQuery,
  useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CalendarDays,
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
  Textarea,
} from '@/components/ui'
import { Modal, ConfirmDialog } from '@/components/Modal'
import { api, errorMessage } from '@/lib/api'
import { formatDateTime } from '@/lib/utils'

type ScheduleItem = {
  id: string
  title: string
  description: string | null
  startsAt: string
  endsAt: string | null
  platform: string
  streamUrl: string | null
  isLive: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}

type ScheduleResponse = { schedule: ScheduleItem[] }

export function SchedulePage() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<ScheduleItem | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [platform, setPlatform] = useState('YouTube')
  const [streamUrl, setStreamUrl] = useState('')
  const [isLive, setIsLive] = useState(false)
  const [isActive, setIsActive] = useState(true)
  const [delId, setDelId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const { data, isLoading } = useQuery<ScheduleResponse>({
    queryKey: ['schedule'],
    queryFn: () => api.get<ScheduleResponse>('/creator/stream-schedule'),
  })
  const items = data?.schedule ?? []

  const reset = () => {
    setEditing(null)
    setTitle('')
    setDescription('')
    setStartsAt('')
    setEndsAt('')
    setPlatform('YouTube')
    setStreamUrl('')
    setIsLive(false)
    setIsActive(true)
  }

  const openCreate = () => {
    reset()
    setOpen(true)
  }

  const openEdit = (item: ScheduleItem) => {
    setEditing(item)
    setTitle(item.title)
    setDescription(item.description ?? '')
    const toLocal = (iso: string) => {
      const d = new Date(iso)
      const pad = (n: number) => String(n).padStart(2, '0')
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
    }
    setStartsAt(toLocal(item.startsAt))
    setEndsAt(item.endsAt ? toLocal(item.endsAt) : '')
    setPlatform(item.platform)
    setStreamUrl(item.streamUrl ?? '')
    setIsLive(item.isLive)
    setIsActive(item.isActive)
    setOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const payload = {
        title,
        description: description || null,
        startsAt: startsAt || new Date().toISOString(),
        endsAt: endsAt || null,
        platform,
        streamUrl: streamUrl || null,
        isLive,
        isActive,
      }
      if (editing) {
        await api.patch(`/creator/stream-schedule/${editing.id}`, payload)
        toast.success('Schedule updated.')
      } else {
        await api.post('/creator/stream-schedule', payload)
        toast.success('Stream added to your schedule.')
      }
      setOpen(false)
      reset()
      await queryClient.invalidateQueries({ queryKey: ['schedule'] })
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
      await api.delete(`/creator/stream-schedule/${delId}`)
      toast.success('Schedule entry deleted.')
      setDelId(null)
      await queryClient.invalidateQueries({ queryKey: ['schedule'] })
    } catch (err: unknown) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Growth"
        title="Stream schedule"
        description="Upcoming streams appear on your public page. Mark a stream as live when it starts."
        actions={
          <Button onClick={openCreate} size="sm" leftIcon={<Plus className="h-4 w-4" />}>
            Add stream
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Upcoming streams</CardTitle>
              <p className="mt-1 text-[13px] text-muted">Live and upcoming entries shown on your creator page.</p>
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
                icon={<CalendarDays className="h-5 w-5" />}
                title="No streams scheduled"
                description="Add your next stream so supporters know when to show up."
                action={
                  <Button size="sm" variant="outline" onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
                    Add stream
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {items.map((item) => (
                  <div key={item.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={item.isLive ? 'danger' : 'neutral'}>{item.isLive ? 'Live' : 'Upcoming'}</Badge>
                        {!item.isActive ? <Badge tone="neutral">Hidden</Badge> : null}
                        <span className="text-xs text-muted">{item.platform}</span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-ink">{item.title}</p>
                      <p className="mt-1 text-[13px] text-muted">
                        {formatDateTime(item.startsAt)}
                        {item.endsAt ? ` – ${formatDateTime(item.endsAt)}` : ''}
                      </p>
                      {item.description ? <p className="mt-1.5 text-[13px] leading-relaxed text-muted/85">{item.description}</p> : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(item)} aria-label={`Edit ${item.title}`} title="Edit">
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDelId(item.id)}
                        aria-label={`Delete ${item.title}`}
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
            <CardTitle>How it works</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {[
              'Add a stream with its platform, such as YouTube, Twitch, or TikTok.',
              'Include the stream URL so visitors can open it in one click.',
              'Active entries appear on your public page below the shop section.',
              'Mark a stream as live once it begins so it stands out.',
            ].map((step, index) => (
              <div key={step} className="flex gap-3 text-[13px] leading-relaxed text-muted">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] font-mono text-[11px] font-semibold text-ink">
                  {index + 1}
                </span>
                <span>{step}</span>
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
        title={editing ? 'Edit stream' : 'Add a stream'}
        description="Set the time and channel details for this stream."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" form="schedule-form" size="sm" loading={loading}>
              {editing ? 'Save changes' : 'Add stream'}
            </Button>
          </>
        }
      >
        <form id="schedule-form" onSubmit={handleSubmit} className="space-y-4">
          <Field label="Stream title" required>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Weekly gaming night" required />
          </Field>
          <Field label="Description" hint="Optional. Tell viewers what you plan to do.">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What are you streaming?" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Platform">
              <Input value={platform} onChange={(e) => setPlatform(e.target.value)} placeholder="YouTube" />
            </Field>
            <Field label="Stream URL">
              <Input value={streamUrl} onChange={(e) => setStreamUrl(e.target.value)} placeholder="https://youtube.com/live/..." />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts" required>
              <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
            </Field>
            <Field label="Ends" hint="Optional.">
              <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </Field>
          </div>
          <div className="space-y-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
            <Checkbox checked={isLive} onChange={setIsLive} label="Stream is live now" />
            <Checkbox checked={isActive} onChange={setIsActive} label="Show on public page" />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={delId !== null}
        onOpenChange={(next) => {
          if (!next) setDelId(null)
        }}
        confirmLabel="Delete stream"
        loading={loading}
        onConfirm={() => void handleDelete()}
        title="Delete this stream?"
        description="It will be removed from your public page. This cannot be undone."
      />
    </div>
  )
}
