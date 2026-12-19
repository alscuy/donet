import {
  useState } from 'react'
import { useQuery,
  useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Activity,
  BarChart3,
  BellRing,
  Copy,
  Crown,
  ExternalLink,
  Eye,
  Heart,
  Layers,
  ListMusic,
  MessageSquareText,
  MonitorPlay,
  Play,
  RefreshCw,
  RotateCcw,
  Settings2,
  Sparkles,
  Trophy,
  Users,
  Radio,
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
  Select,
  Skeleton,
  Switch,
  Textarea,
} from '@/components/ui'
import { Modal, ConfirmDialog } from '@/components/Modal'
import { api, errorMessage } from '@/lib/api'
import { cn, copyToClipboard, timeAgo } from '@/lib/utils'

type OverlayType =
  | 'DONATION_ALERT'
  | 'GOAL'
  | 'MEDIA'
  | 'PLAYLIST'
  | 'TOP_SUPPORTER'
  | 'RECENT_DONOR'
  | 'ACHIEVEMENT'
  | 'CHALLENGE'
  | 'LEADERBOARD'
  | 'LIVE_CHAT'
  | 'QR_CODE'

type Overlay = {
  type: OverlayType
  name: string
  theme: Record<string, unknown>
  font: string
  colors: Record<string, unknown>
  animation: string
  sound: string | null
  durationSec: number
  width: number
  height: number
  alignment: 'left' | 'center' | 'right'
  isEnabled: boolean
  token: string | null
  url: string | null
  lastUsedAt: string | null
  connected: boolean
}

type OverlayResponse = { overlays: Overlay[] }

type OverlayForm = {
  font: string
  animation: string
  durationSec: string
  width: string
  height: string
  alignment: 'left' | 'center' | 'right'
  accent: string
  text: string
  sound: string
  isEnabled: boolean
  spotifyPlaylistUrl: string
  youtubeLiveUrl: string
  tiktokLiveUrl: string
  showDonationsInChat: boolean
}

const overlayMeta: Record<OverlayType, { label: string; description: string; icon: typeof Layers }> = {
  DONATION_ALERT: { label: 'Donation alert', description: 'Incoming donation alert with supporter name, amount, and message.', icon: BellRing },
  GOAL: { label: 'Goal progress', description: 'Progress for active goals and the nearest milestones.', icon: Activity },
  MEDIA: { label: 'Media share', description: 'Show supporter media share (video, music, image) in OBS.', icon: Play },
  PLAYLIST: { label: 'Sound / playlist', description: 'Play a sound or Spotify playlist as background in OBS.', icon: ListMusic },
  LIVE_CHAT: { label: 'Double-stream live chat', description: 'Merge YouTube Live & TikTok Live chat into one OBS feed.', icon: MessageSquareText },
  TOP_SUPPORTER: { label: 'Top supporters', description: 'Supporter ranking based on total support.', icon: Crown },
  RECENT_DONOR: { label: 'Recent donations', description: 'The latest confirmed donations.', icon: Heart },
  ACHIEVEMENT: { label: 'Achievement', description: 'The newest achievement unlocked by a supporter.', icon: Trophy },
  CHALLENGE: { label: 'Community challenge', description: 'Progress for the currently active community challenge.', icon: Users },
  LEADERBOARD: { label: 'Leaderboard', description: 'Full supporter ranking with levels.', icon: BarChart3 },
  QR_CODE: { label: 'Donation QR', description: 'QR code that links to your creator donation page.', icon: MonitorPlay },
}

const overlayOrder: OverlayType[] = [
  'DONATION_ALERT',
  'MEDIA',
  'PLAYLIST',
  'LIVE_CHAT',
  'GOAL',
  'TOP_SUPPORTER',
  'RECENT_DONOR',
  'ACHIEVEMENT',
  'CHALLENGE',
  'LEADERBOARD',
  'QR_CODE',
]

const fontOptions = ['Plus Jakarta Sans', 'Inter', 'Poppins', 'Montserrat', 'DM Sans', 'Nunito']
const animationOptions = ['slide-up', 'slide-down', 'fade', 'zoom', 'bounce', 'none']
const accentOptions = ['#F4F4F2', '#FFFFFF', '#B8B8B8', '#8B8B8B', '#42D6A4', '#FF806E']

const LEGACY_ACCENTS = new Set(['#8875FF', '#63A6FF', '#FFD166', '#F472B6', '#c9c1ff', '#d5ceff'])

function overlayForm(overlay: Overlay): OverlayForm {
  const theme = overlay.theme ?? {}
  const colors = overlay.colors ?? {}
  const rawAccent = String(theme.accent ?? colors.accent ?? '#F4F4F2')
  return {
    font: overlay.font,
    animation: overlay.animation,
    durationSec: String(overlay.durationSec),
    width: String(overlay.width),
    height: String(overlay.height),
    alignment: overlay.alignment,
    accent: LEGACY_ACCENTS.has(rawAccent.toLowerCase()) ? '#F4F4F2' : rawAccent,
    text: String(theme.text ?? colors.text ?? '#F5F5F3'),
    sound: overlay.sound ?? '',
    isEnabled: overlay.isEnabled,
    spotifyPlaylistUrl: String(theme.spotifyPlaylistUrl ?? ''),
    youtubeLiveUrl: String(theme.youtubeLiveUrl ?? ''),
    tiktokLiveUrl: String(theme.tiktokLiveUrl ?? ''),
    showDonationsInChat: theme.showDonationsInChat !== false,
  }
}

export function OverlaysPage() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Overlay | null>(null)
  const [form, setForm] = useState<OverlayForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [preview, setPreview] = useState<Overlay | null>(null)
  const [regenerateTarget, setRegenerateTarget] = useState<Overlay | null>(null)
  const [regenerating, setRegenerating] = useState(false)
  const [resetTarget, setResetTarget] = useState<Overlay | null>(null)
  const [resetting, setResetting] = useState(false)
  const [newUrl, setNewUrl] = useState<{ type: OverlayType; url: string } | null>(null)
  const [testingType, setTestingType] = useState<OverlayType | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['overlays'],
    queryFn: () => api.get<OverlayResponse>('/creator/overlays'),
    refetchInterval: 30_000,
  })

  const overlays = data?.overlays ?? []
  const connected = overlays.filter((overlay) => overlay.token && overlay.lastUsedAt && Date.now() - new Date(overlay.lastUsedAt).getTime() < 2 * 60 * 1000).length

  const openEdit = (overlay: Overlay) => {
    setEditing(overlay)
    setForm(overlayForm(overlay))
    setFormError(null)
  }

  const save = async () => {
    if (!editing || !form) return
    setFormError(null)
    const durationSec = Number(form.durationSec)
    const width = Number(form.width)
    const height = Number(form.height)
    if (!Number.isFinite(durationSec) || durationSec < 0 || durationSec > 60) return setFormError('Duration must be between 0 and 60 seconds.')
    if (!Number.isFinite(width) || width < 200 || width > 3840) return setFormError('Width must be between 200 and 3840 px.')
    if (!Number.isFinite(height) || height < 100 || height > 2160) return setFormError('Height must be between 100 and 2160 px.')
    setSaving(true)
    try {
      await api.patch(`/creator/overlays/${editing.type}`, {
        font: form.font,
        animation: form.animation,
        durationSec,
        width,
        height,
        alignment: form.alignment,
        sound: form.sound,
        isEnabled: form.isEnabled,
        theme: {
          accent: form.accent,
          text: form.text,
          background: 'rgba(11,11,11,0.88)',
          ...(form.spotifyPlaylistUrl.trim() ? { spotifyPlaylistUrl: form.spotifyPlaylistUrl.trim() } : {}),
          ...(form.youtubeLiveUrl.trim() ? { youtubeLiveUrl: form.youtubeLiveUrl.trim() } : {}),
          ...(form.tiktokLiveUrl.trim() ? { tiktokLiveUrl: form.tiktokLiveUrl.trim() } : {}),
          showDonationsInChat: form.showDonationsInChat,
        },
        colors: { accent: form.accent, text: form.text },
      })
      toast.success('Overlay configuration saved. OBS receives the update automatically.')
      setEditing(null)
      setForm(null)
      await queryClient.invalidateQueries({ queryKey: ['overlays'] })
    } catch (caught) {
      setFormError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  const toggleEnabled = async (overlay: Overlay, isEnabled: boolean) => {
    try {
      await api.patch(`/creator/overlays/${overlay.type}`, { isEnabled })
      await queryClient.invalidateQueries({ queryKey: ['overlays'] })
      toast.success(isEnabled ? 'Overlay enabled.' : 'Overlay disabled.')
    } catch (caught) {
      toast.error(errorMessage(caught))
    }
  }

  const regenerate = async () => {
    if (!regenerateTarget) return
    setRegenerating(true)
    try {
      const result = await api.post<{ token: string; url: string; message: string }>(`/creator/overlays/${regenerateTarget.type}/regenerate`)
      setNewUrl({ type: regenerateTarget.type, url: result.url })
      setRegenerateTarget(null)
      toast.success('Overlay token regenerated.')
      await queryClient.invalidateQueries({ queryKey: ['overlays'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setRegenerating(false)
    }
  }

  const reset = async () => {
    if (!resetTarget) return
    setResetting(true)
    try {
      await api.post(`/creator/overlays/${resetTarget.type}/reset`)
      toast.success('Overlay theme reset to default.')
      setResetTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['overlays'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setResetting(false)
    }
  }

  const copy = async (url: string) => {
    try {
      await copyToClipboard(url)
      toast.success('Overlay URL copied. Paste it into an OBS Browser Source.')
    } catch {
      toast.error('Could not copy the URL. Select and copy it manually.')
    }
  }

  const sendTest = async (type: OverlayType) => {
    const overlay = overlays.find((item) => item.type === type)
    if (overlay?.url) setPreview(overlay)
    setTestingType(type)
    void api.post(`/creator/overlays/${type}/test`, {}).catch((caught) => {
      toast.error(errorMessage(caught))
    }).finally(() => setTestingType(null))
    window.setTimeout(() => {
      void api.post(`/creator/overlays/${type}/test`, {}).catch(() => {})
    }, 900)
    toast.success('Test alert sent.')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Live studio"
        title="Overlay studio"
        description="Overlay URLs are private. The token inside grants live access. Do not share them with viewers."
        actions={
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      <div className="mb-4 grid gap-2.5 sm:grid-cols-3">
        <div className="surface flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-ink"><Layers className="h-4 w-4" /></span>
          <div>
            <p className="text-lg font-extrabold leading-none text-ink">{overlays.filter((overlay) => overlay.token).length}</p>
            <p className="mt-0.5 text-xs text-muted">active overlays out of {overlays.length} types</p>
          </div>
        </div>
        <div className="surface flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-mint/20 bg-mint/10 text-mint"><MonitorPlay className="h-4 w-4" /></span>
          <div>
            <p className="text-lg font-extrabold leading-none text-ink">{connected}</p>
            <p className="mt-0.5 text-xs text-muted">connected in the last 2 minutes</p>
          </div>
        </div>
        <div className="surface flex items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-ink"><Sparkles className="h-4 w-4" /></span>
          <div>
            <p className="text-lg font-extrabold leading-none text-ink">Socket.IO</p>
            <p className="mt-0.5 text-xs text-muted">realtime push, no OBS refresh needed</p>
          </div>
        </div>
      </div>

      <Alert tone="warning" className="mb-4" icon={<Settings2 className="h-4 w-4" />}>
        In OBS, add a Browser Source and paste the overlay URL. Match the source size to the overlay width and height. A transparent background is applied automatically.
      </Alert>

      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <Skeleton key={item} className="h-64 w-full rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <div className="surface">
          <EmptyState
            icon={<Layers className="h-5 w-5" />}
            title="Could not load overlays"
            description={error instanceof Error ? error.message : 'Please try again.'}
            action={<Button size="sm" variant="outline" onClick={() => void refetch()}>Refresh</Button>}
          />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {overlayOrder.map((type) => {
            const overlay = overlays.find((item) => item.type === type)
            const meta = overlayMeta[type]
            const Icon = meta.icon
            const online = Boolean(overlay?.lastUsedAt && Date.now() - new Date(overlay.lastUsedAt).getTime() < 2 * 60 * 1000)
            return (
              <article key={type} className={cn('surface flex flex-col p-4', overlay && !overlay.isEnabled && 'opacity-70')}>
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-ink">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-[13px] font-bold text-ink">{meta.label}</h3>
                      {online ? <Badge tone="success">Live</Badge> : null}
                      {overlay && !overlay.isEnabled ? <Badge tone="danger">Disabled</Badge> : null}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{meta.description}</p>
                  </div>
                </div>

                <div className="mt-3 rounded-xl border border-white/[0.06] bg-black/25 p-2.5">
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Browser source URL</p>
                  {overlay?.url ? (
                    <div className="mt-1 flex items-center gap-1.5">
                      <code className="min-w-0 flex-1 truncate font-mono text-xs text-ink/80" title={overlay.url}>{overlay.url}</code>
                      <button type="button" onClick={() => void copy(overlay.url!)} className="rounded-md p-1 text-muted hover:bg-white/[0.08] hover:text-ink" aria-label="Copy URL">
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-muted">No token yet. Regenerate to create a URL.</p>
                  )}
                  <p className="mt-1 text-xs text-muted/70">
                    {overlay?.lastUsedAt ? `Last opened ${timeAgo(overlay.lastUsedAt)}` : 'Never opened'}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-3">
                  <Button size="xs" variant="outline" disabled={!overlay?.url} onClick={() => setPreview(overlay ?? null)} leftIcon={<Eye className="h-3 w-3" />}>
                    Preview
                  </Button>
                  <Button size="xs" variant="ghost" disabled={!overlay?.url} onClick={() => overlay?.url && window.open(overlay.url, '_blank', 'noopener')} leftIcon={<ExternalLink className="h-3 w-3" />}>
                    Open
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => overlay && openEdit(overlay)} leftIcon={<Settings2 className="h-3 w-3" />}>
                    Configure
                  </Button>
                  <Button size="xs" variant="ghost" loading={testingType === type} onClick={() => void sendTest(type)} disabled={!overlay?.url || !overlay?.isEnabled}>
                    Test
                  </Button>
                  <div className="ml-auto flex items-center gap-1">
                    {overlay ? <Switch checked={overlay.isEnabled} onChange={(value) => void toggleEnabled(overlay, value)} /> : null}
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => overlay && setRegenerateTarget(overlay)} aria-label="Regenerate token">
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => overlay && setResetTarget(overlay)} aria-label="Reset theme">
                      <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <Modal
        open={Boolean(editing && form)}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null)
            setForm(null)
          }
        }}
        title={`Configure ${editing ? overlayMeta[editing.type].label : 'overlay'}`}
        description="Changes are pushed to OBS in realtime over Socket.IO. Save to apply."
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => { setEditing(null); setForm(null) }}>Cancel</Button>
            <Button size="sm" loading={saving} onClick={() => void save()}>Save configuration</Button>
          </>
        }
      >
        {form ? (
          <div className="space-y-4">
            {formError ? <Alert tone="danger">{formError}</Alert> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Font">
                <Select value={form.font} onChange={(event) => setForm({ ...form, font: event.target.value })}>
                  {fontOptions.map((font) => <option key={font} value={font}>{font}</option>)}
                </Select>
              </Field>
              <Field label="Entrance animation">
                <Select value={form.animation} onChange={(event) => setForm({ ...form, animation: event.target.value })}>
                  {animationOptions.map((animation) => <option key={animation} value={animation}>{animation}</option>)}
                </Select>
              </Field>
              <Field label="Display duration (seconds)" hint="0 keeps the overlay visible indefinitely.">
                <Input type="number" min={0} max={60} value={form.durationSec} onChange={(event) => setForm({ ...form, durationSec: event.target.value })} />
              </Field>
              <Field label="Alignment">
                <Select value={form.alignment} onChange={(event) => setForm({ ...form, alignment: event.target.value as OverlayForm['alignment'] })}>
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </Select>
              </Field>
              <Field label="Width (px)">
                <Input type="number" min={200} max={3840} value={form.width} onChange={(event) => setForm({ ...form, width: event.target.value })} />
              </Field>
              <Field label="Height (px)">
                <Input type="number" min={100} max={2160} value={form.height} onChange={(event) => setForm({ ...form, height: event.target.value })} />
              </Field>
            </div>
            <Field label="Accent color">
              <div className="flex flex-wrap items-center gap-2">
                {accentOptions.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setForm({ ...form, accent: color })}
                    className={cn('h-8 w-8 rounded-full border-2 transition-transform', form.accent.toLowerCase() === color.toLowerCase() ? 'scale-110 border-white' : 'border-white/20')}
                    style={{ backgroundColor: color }}
                    aria-label={`Accent color ${color}`}
                  />
                ))}
                <Input className="h-8 w-28 font-mono text-xs" value={form.accent} onChange={(event) => setForm({ ...form, accent: event.target.value })} />
              </div>
            </Field>
            <Field label="Text color">
              <Input className="h-9 w-36 font-mono" value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} />
            </Field>
            <Field label="Alert sound URL" hint="Optional. Used only by the donation alert overlay; make sure OBS allows audio on the browser source.">
              <div className="space-y-2">
                <Textarea value={form.sound} onChange={(event) => setForm({ ...form, sound: event.target.value })} placeholder="https://…/alert.mp3" className="min-h-[64px]" />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!form.sound.trim()}
                  onClick={() => { const a = new Audio(form.sound.trim()); void a.play().catch(() => { /* ignore */ }); }}
                >
                  Play sound
                </Button>
              </div>
            </Field>
            {editing?.type === 'PLAYLIST' ? (
              <Field
                label="Spotify Playlist / Track URL"
                hint="Paste a Spotify playlist, album, or track link to play directly inside your Playlist overlay."
              >
                <Input
                  value={form.spotifyPlaylistUrl}
                  onChange={(event) => setForm({ ...form, spotifyPlaylistUrl: event.target.value })}
                  placeholder="https://open.spotify.com/playlist/..."
                />
              </Field>
            ) : null}
            {editing?.type === 'LIVE_CHAT' ? (
              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink">Double-stream chat links</p>
                <Field label="YouTube Live URL" hint="Paste your live stream link (youtube.com/watch?v=... or youtube.com/live/...).">
                  <Input
                    value={form.youtubeLiveUrl}
                    onChange={(event) => setForm({ ...form, youtubeLiveUrl: event.target.value })}
                    placeholder="https://www.youtube.com/watch?v=..."
                  />
                </Field>
                <Field label="TikTok Live URL" hint="Paste your TikTok Live room URL (tiktok.com/@username/live).">
                  <Input
                    value={form.tiktokLiveUrl}
                    onChange={(event) => setForm({ ...form, tiktokLiveUrl: event.target.value })}
                    placeholder="https://www.tiktok.com/@username/live"
                  />
                </Field>
                <Switch
                  checked={form.showDonationsInChat}
                  onChange={(value) => setForm({ ...form, showDonationsInChat: value })}
                  label="Include DONET donation messages"
                  description="Merge supporter messages into the unified stream chat."
                />
              </div>
            ) : null}
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <Switch checked={form.isEnabled} onChange={(value) => setForm({ ...form, isEnabled: value })} label="Overlay enabled" description="Disabled overlays do not show new events." />
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(preview)}
        onOpenChange={(open) => !open && setPreview(null)}
        title={preview ? `Preview ${overlayMeta[preview.type].label}` : 'Preview overlay'}
        description="Rendered live from the overlay URL. Make sure the token is still active."
        size="xl"
        footer={preview?.url ? <Button size="sm" variant="outline" onClick={() => void copy(preview.url!)} leftIcon={<Copy className="h-3.5 w-3.5" />}>Copy URL</Button> : null}
      >
        {preview?.url ? (
          <div className="relative overflow-hidden rounded-xl border border-white/[0.08]" style={{ aspectRatio: `${preview.width} / ${preview.height}`, maxHeight: '60vh' }}>
            <iframe src={preview.url} title="Preview overlay" className="h-full w-full" />
          </div>
        ) : (
          <p className="text-xs text-muted">This overlay does not have an active URL yet.</p>
        )}
      </Modal>

      <Modal
        open={Boolean(newUrl)}
        onOpenChange={(open) => !open && setNewUrl(null)}
        title="New overlay URL"
        description="The previous URL stops working immediately. Update the Browser Source in OBS now."
        footer={<Button size="sm" onClick={() => setNewUrl(null)}>Done</Button>}
      >
        {newUrl ? (
          <div className="space-y-3">
            <Alert tone="warning">Save this URL now. The token is not shown again in history once you close this dialog.</Alert>
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/30 p-3">
              <code className="min-w-0 flex-1 break-all font-mono text-xs text-ink/80">{newUrl.url}</code>
              <Button size="xs" variant="outline" onClick={() => void copy(newUrl.url)} leftIcon={<Copy className="h-3 w-3" />}>Copy</Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(regenerateTarget)}
        onOpenChange={(open) => !open && setRegenerateTarget(null)}
        title="Regenerate overlay token?"
        description="The old URL stops working immediately. You will need to update the Browser Source in OBS with the new URL."
        confirmLabel="Regenerate token"
        tone="primary"
        loading={regenerating}
        onConfirm={() => void regenerate()}
      />

      <ConfirmDialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => !open && setResetTarget(null)}
        title="Reset overlay theme?"
        description="Colors, font, animation, and alignment return to their defaults. The token and URL stay the same."
        confirmLabel="Reset theme"
        tone="primary"
        loading={resetting}
        onConfirm={() => void reset()}
      />
    </div>
  )
}
