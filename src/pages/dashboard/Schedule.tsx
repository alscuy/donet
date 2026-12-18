import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Search, Trash2, Edit2, ChevronLeft, X, Save, Clock } from 'lucide-react'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, ConfirmDialog, Field, Input, Modal, PageHeader, Textarea } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { cn, formatIdr } from '@/lib/utils'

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

  const { data, isLoading } = useQuery<ScheduleResponse>({ queryKey: ['schedule'], queryFn: () => api.get<ScheduleResponse>('/creator/stream-schedule') })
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
        toast.success('Jadwal diperbarui.')
      } else {
        await api.post('/creator/stream-schedule', payload)
        toast.success('Jadwal dibuat.')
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
      toast.success('Jadwal dihapus.')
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
      <PageHeader title="Jadwal siaran" description="Tampilkan jadwal upcoming di halaman publik. Pembuka siaran otomatis ditandai 'Sedang live'." />
      <div className="grid gap-4 md:grid-cols-12">
        <div className="md:col-span-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between py-4">
              <CardTitle>Jadwal</CardTitle>
              <Button onClick={() => setOpen(true)} size="sm" className="h-8 gap-2"><Plus size={14} strokeWidth={2} /> Tambah jadwal</Button>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="h-48 flex items-center justify-center text-muted">Memuat...</div>
              ) : items.length === 0 ? (
                <div className="py-8 text-center text-muted">Belum ada jadwal.</div>
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {items.map((item) => {
                    const starts = new Date(item.startsAt)
                    const ends = item.endsAt ? new Date(item.endsAt) : null
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex items-center gap-2">
                            <Badge tone={item.isLive ? 'danger' : 'neutral'}>{item.isLive ? 'LIVE' : 'UPCOMING'}</Badge>
                            {item.platform && <span className="text-[10px] text-muted">{item.platform}</span>}
                          </div>
                          <div className="text-sm font-medium">{item.title}</div>
                          <div className="text-[11px] text-muted">{starts.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })} {starts.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB{item.endsAt ? ` – ${new Date(item.endsAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB` : ''}</div>
                          {item.description && <div className="text-[11px] text-muted/70 mt-0.5">{item.description}</div>}
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" onClick={() => setEditing(item)} title="Edit"><Edit2 size={16} strokeWidth={2} /></Button>
                          <Button variant="ghost" size="icon" onClick={() => { setDelId(item.id) }} title="Hapus"><Trash2 size={16} strokeWidth={2} /></Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="md:col-span-4">
          <Card>
            <CardHeader><CardTitle>Cara kerja</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-[12px]">
              <div className="flex gap-2 text-xs"><Badge tone="neutral">1</Badge> Buat jadwal dengan platform (YouTube, Twitch, TikTok, dll).</div>
              <div className="flex gap-2 text-xs"><Badge tone="neutral">2</Badge> Isi URL siaran agar pengunjung dapat langsung klik.</div>
              <div className="flex gap-2 text-xs"><Badge tone="neutral">3</Badge> Tampilkan di halaman publik bawah daftar item toko.</div>
              <div className="flex gap-2 text-xs"><Badge tone="neutral">4</Badge> Tandai 'Sedang live' saat siaran dimulai.</div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal open={open} onOpenChange={setOpen} title={editing ? 'Edit jadwal' : 'Tambah jadwal siaran'}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field label="Judul siaran">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Contoh: Weekly Gaming Night" required />
          </Field>
          <Field label="Deskripsi">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Apa yang akan disajikan?" />
          </Field>
          <Field label="Platform">
            <Input value={platform} onChange={(e) => setPlatform(e.target.value)} placeholder="YouTube" />
          </Field>
          <Field label="URL siaran">
            <Input value={streamUrl} onChange={(e) => setStreamUrl(e.target.value)} placeholder="https://youtube.com/live/..." />
          </Field>
          <Field label="Mulai">
            <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
          </Field>
          <Field label="Selesai (opsional)">
            <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </Field>
          <div className="flex items-center gap-2">
            <input id="live" type="checkbox" checked={isLive} onChange={(e) => setIsLive(e.target.checked)} className="form-checkbox h-4 w-4" />
            <label htmlFor="live" className="text-xs font-medium text-muted">Tandai sedang live</label>
          </div>
          <div className="flex items-center gap-2">
            <input id="active" type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="form-checkbox h-4 w-4" />
            <label htmlFor="active" className="text-xs font-medium text-muted">Aktif di halaman publik</label>
          </div>
          <div className="flex items-center justify-between">
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)} disabled={loading}>Batal</Button>
            <Button type="submit" disabled={loading} className="w-auto">{loading ? 'Simpan...' : editing ? 'Simpan perubahan' : 'Simpan'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={delId !== null}
        onOpenChange={(open) => { if (!open) setDelId(null) }}
        confirmLabel="Hapus"
        onConfirm={() => { handleDelete(); setDelId(null) }}
        title="Hapus jadwal?"
        description="Jadwal akan hilang dari halaman publik."
      />
    </div>
  )
}
