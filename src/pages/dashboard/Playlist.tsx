import {
  useQuery,
  useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowDown,
  ArrowUp,
  ExternalLink,
  ListMusic,
  Play,
  RefreshCw,
  Shuffle,
  Trash2,
  Wand2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  Skeleton,
  Switch,
} from '@/components/ui'
import { ConfirmDialog } from '@/components/Modal'
import { api, errorMessage } from '@/lib/api'
import { ProviderIcon } from '@/components/BrandIcons'
import { cn } from '@/lib/utils'
import { useState } from 'react'

type PlaylistMedia = {
  id: string
  provider: string
  title: string | null
  thumbnailUrl: string | null
  url: string
  videoId: string | null
  durationSec: number | null
  status: string
}

type PlaylistItem = {
  id: string
  position: number
  isPriority: boolean
  status: string
  media: PlaylistMedia | null
}

type PlayingItem = {
  id: string
  status: string
  position: number
  media: {
    id: string
    title: string | null
    thumbnailUrl: string | null
    provider: string
    durationSec: number | null
  }
} | null

type PlaylistResponse = {
  playlist: {
    id: string
    name: string
    shuffle: boolean
    autoNext: boolean
    items: PlaylistItem[]
  }
  playing: PlayingItem
}

export function PlaylistPage() {
  const queryClient = useQueryClient()
  const [deleteTarget, setDeleteTarget] = useState<PlaylistItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['playlist'],
    queryFn: () => api.get<PlaylistResponse>('/creator/playlist'),
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['playlist'] })

  const patch = async (payload: { shuffle?: boolean; autoNext?: boolean; name?: string }, message: string) => {
    try {
      await api.patch('/creator/playlist', payload)
      toast.success(message)
      await refresh()
    } catch (caught) {
      toast.error(errorMessage(caught))
    }
  }

  const move = async (item: PlaylistItem, direction: -1 | 1) => {
    const items = data?.playlist.items ?? []
    const index = items.findIndex((entry) => entry.id === item.id)
    const target = index + direction
    if (index < 0 || target < 0 || target >= items.length) return
    const next = [...items]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    setBusyId(item.id)
    try {
      await api.patch('/creator/playlist/items/reorder', { ids: next.map((entry) => entry.id) })
      toast.success('Playlist order saved.')
      await refresh()
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setBusyId(null)
    }
  }

  const remove = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/creator/playlist/items/${deleteTarget.id}`)
      toast.success('Item removed from playlist.')
      setDeleteTarget(null)
      await refresh()
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setDeleting(false)
    }
  }

  const items = data?.playlist.items ?? []
  const totalDuration = items.reduce((sum, item) => sum + (item.media?.durationSec ?? 0), 0)

  return (
    <div>
      <PageHeader
        eyebrow="Live studio"
        title="Playlist"
        description="The fallback playlist plays when the supporter media queue is empty. Enable shuffle or auto-next for a seamless live experience."
        actions={
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Reload
          </Button>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.5fr_.8fr]">
        <Card className="overflow-hidden">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-1.5">
                <ListMusic className="h-4 w-4 text-ink" />
                {data?.playlist.name ?? 'Live Queue'}
              </CardTitle>
              <p className="mt-1 text-xs text-muted">
                {items.length} items · approx. {Math.round(totalDuration / 60)} min
              </p>
            </div>
            <Badge tone={data?.playlist.shuffle ? 'brand' : 'neutral'}>{data?.playlist.shuffle ? 'Shuffle on' : 'Manual order'}</Badge>
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            {isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2, 3].map((item) => (
                  <Skeleton key={item} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            ) : error ? (
              <EmptyState
                icon={<ListMusic className="h-5 w-5" />}
                title="Failed to load playlist"
                description={error instanceof Error ? error.message : 'Please try again.'}
                action={<Button size="sm" variant="outline" onClick={() => void refetch()}>Reload</Button>}
              />
            ) : !items.length ? (
              <EmptyState
                icon={<ListMusic className="h-5 w-5" />}
                title="Playlist is empty"
                description="Approved media added to the playlist will appear here as a fallback when the supporter queue is empty."
              />
            ) : (
              <div className="space-y-1.5">
                {items.map((item, index) => (
                  <div
                    key={item.id}
                    className={cn(
                      'flex flex-wrap items-center gap-2.5 rounded-xl border p-2.5 transition-colors',
                      item.status === 'PLAYING' ? 'border-white/[0.18] bg-white/[0.06]' : 'border-white/[0.06] bg-white/[0.02]',
                    )}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-xs font-bold text-muted">
                      {index + 1}
                    </span>
                    <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-black/40">
                      {item.media?.thumbnailUrl ? (
                        <img src={item.media.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-muted"><Play className="h-4 w-4" /></span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-xs font-semibold text-ink">{item.media?.title ?? 'Untitled media'}</p>
                        {item.isPriority ? <Badge tone="brand">Priority</Badge> : null}
                        {item.status === 'PLAYING' ? <Badge tone="success">Now playing</Badge> : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {item.media?.provider ?? '-'}
                        {item.media?.durationSec ? ` · ${Math.round(item.media.durationSec / 60)} min` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {item.media?.url ? (
                        <a
                          href={item.media.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
                          aria-label="Open source"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : null}
                      <Button variant="ghost" size="icon" className="h-7 w-7" disabled={index === 0 || busyId === item.id} onClick={() => void move(item, -1)} aria-label="Move up">
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" disabled={index === items.length - 1 || busyId === item.id} onClick={() => void move(item, 1)} aria-label="Move down">
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDeleteTarget(item)} aria-label="Remove from playlist">
                        <Trash2 className="h-3.5 w-3.5 text-coral" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <Wand2 className="h-4 w-4 text-ink" />
                Playback rules
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-3">
              <Switch
                checked={data?.playlist.shuffle ?? false}
                disabled={isLoading}
                onChange={(value) => void patch({ shuffle: value }, value ? 'Shuffle enabled.' : 'Shuffle disabled.')}
                label="Shuffle"
                description="Randomize the item order each time the playlist starts."
              />
              <Switch
                checked={data?.playlist.autoNext ?? true}
                disabled={isLoading}
                onChange={(value) => void patch({ autoNext: value }, value ? 'Auto-next enabled.' : 'Auto-next disabled.')}
                label="Auto-next"
                description="Move to the next item when the current media finishes playing."
              />
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <Shuffle className="h-3 w-3 text-muted" />
                  How it works
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  The supporter queue always comes first. The playlist only plays once the queue is empty, so viewer requests are never missed.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <Play className="h-4 w-4 text-mint" />
                Now playing
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              {isLoading ? (
                <Skeleton className="h-24 w-full rounded-xl" />
              ) : data?.playing ? (
                <div>
                  <div className="relative h-28 w-full overflow-hidden rounded-xl bg-black/40">
                    {data.playing.media.thumbnailUrl ? (
                      <img src={data.playing.media.thumbnailUrl} alt="" decoding="async" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-muted"><Play className="h-5 w-5" /></span>
                    )}
                  </div>
                  <p className="mt-2 truncate text-xs font-semibold text-ink">{data.playing.media.title ?? 'Untitled media'}</p>
                  <p className="mt-0.5 text-xs text-muted">{data.playing.media.provider} · position #{data.playing.position}</p>
                  <Link
                    to="/dashboard/media"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-ink hover:text-muted"
                  >
                    Open queue controls
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              ) : (
                <div className="py-4 text-center">
                  <p className="text-xs font-semibold text-ink">Nothing is playing</p>
                  <p className="mt-1 text-xs text-muted">Add media to the queue from the Media Share page.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(change) => !change && setDeleteTarget(null)}
        title="Remove item from playlist?"
        description="The item is only removed from the playlist. The media request and donation history are kept."
        confirmLabel="Remove item"
        loading={deleting}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
