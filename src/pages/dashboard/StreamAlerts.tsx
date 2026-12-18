import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Search, Trash2, Edit2, X, Save, Clock } from 'lucide-react'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, ConfirmDialog, Field, Input, Modal, PageHeader, Textarea } from '@/components/ui'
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

  const { data, isLoading } = useQuery<AlertResponse>({ queryKey: ['stream-alerts'], queryFn: () => api.get<AlertResponse>('/creator/stream-alerts') })
  const items = data?.alerts ?? []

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

  const reset = () => {
    setEditing(null)
    setType('DONATION')
    setName('')
    setSoundUrl('')
    setImageUrl('')
    setDurationSec('8')
    setIsActive(true)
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
        toast.success('Alert diperbarui.')
      } else {
        await api.post('/creator/stream-alerts', payload)
        toast.success('Alert dibuat.')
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
      toast.success('Alert dihapus.')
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
      <PageHeader title="Stream alerts" description="Widget non-donasi (Follow, Subscribe, Host, Cheer) dengan suara dan gambar kustom untuk OBS." />
      <div className="grid gap-4 md:grid-cols-12">
        <div className="md:col-span-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between py-4">
              <CardTitle>Alert</CardTitle>
              <Button onClick={() => setOpen(true)} size="sm" className="h-8 gap-2"><Plus size={14} strokeWidth={2} /> Tambah alert</Button>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="h-48 flex items-center justify-center text-muted">Memuat...</div>
              ) : items.length === 0 ? (
                <div className="py-8 text-center text-muted">Belum ada alert.</div>
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge tone="neutral">{item.type}</Badge>
                          <Badge tone="neutral">{item.isActive ? 'Aktif' : 'Nonaktif'}</Badge>
                        </div>
                        <div className="text-sm font-medium">{item.name}</div>
                        <div className="text-[11px] text-muted">{item.durationSec} detik{item.soundUrl ? ' · suara kustom' : ''}{item.imageUrl ? ' · gambar kustom' : ''}</div>
                      </div>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(item)} title="Edit"><Edit2 size={16} strokeWidth={2} /></Button>
                        <Button variant="ghost" size="icon" onClick={() => { setDelId(item.id) }} title="Hapus"><Trash2 size={16} strokeWidth={2} /></Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="md:col-span-4">
          <Card>
            <CardHeader><CardTitle>Tipe alert</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-[12px]">
              <div><Badge tone="neutral">FOLLOW</Badge> Pengikut baru.</div>
              <div><Badge tone="neutral">SUBSCRIBE</Badge> Langganan channel.</div>
              <div><Badge tone="neutral">DONATION</Badge> Donasi (tambahan dari alert donasi utama).</div>
              <div><Badge tone="neutral">HOST</Badge> Host/raid dari creator lain.</div>
              <div><Badge tone="neutral">CHEER</Badge> Bits/cheer.</div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal open={open} onOpenChange={setOpen} title={editing ? 'Edit alert' : 'Tambah stream alert'}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field label="Tipe">
            <Input value={type} onChange={(e) => setType(e.target.value)} placeholder="DONATION" required />
          </Field>
          <Field label="Nama tampilan">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Follow alert" required />
          </Field>
          <Field label="Durasi (detik)">
            <Input type="number" value={durationSec} onChange={(e) => setDurationSec(e.target.value)} placeholder="8" required />
            <p className="text-[11px] text-muted">Berapa lama alert ditampilkan di overlay.</p>
          </Field>
          <Field label="Suara (URL MP3/WAV)">
            <Input value={soundUrl} onChange={(e) => setSoundUrl(e.target.value)} placeholder="https://cdn.../alert.mp3" />
            <p className="text-[11px] text-muted">Kosongkan untuk tidak memutar suara.</p>
          </Field>
          <Field label="Gambar (URL)">
            <Input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://cdn.../image.png" />
          </Field>
          <div className="flex items-center gap-2">
            <input id="active" type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="form-checkbox h-4 w-4" />
            <label htmlFor="active" className="text-xs font-medium text-muted">Aktifkan alert ini</label>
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
        title="Hapus alert?"
        description="Alert akan dihapus dari daftar dan tidak lagi muncul di overlay."
      />
    </div>
  )
}
