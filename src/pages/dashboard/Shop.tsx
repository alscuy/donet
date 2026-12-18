import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Search, Trash2, Edit2, ChevronLeft, X, Save, Clock } from 'lucide-react'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, ConfirmDialog, Field, Input, Modal, PageHeader, Textarea } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { cn, formatIdr } from '@/lib/utils'

type ShopItem = {
  id: string
  name: string
  description: string | null
  priceIdr: number
  imageUrl: string | null
  isActive: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

type ShopResponse = { items: ShopItem[] }

export function ShopPage() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<ShopItem | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [priceIdr, setPriceIdr] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [sortOrder, setSortOrder] = useState('0')
  const [delId, setDelId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const openEdit = (item: ShopItem) => {
    setEditing(item)
    setName(item.name)
    setDescription(item.description ?? '')
    setPriceIdr(String(item.priceIdr))
    setImageUrl(item.imageUrl ?? '')
    setIsActive(item.isActive)
    setSortOrder(String(item.sortOrder))
    setOpen(true)
  }

  const { data, isLoading } = useQuery<ShopResponse>({ queryKey: ['shop'], queryFn: () => api.get<ShopResponse>('/creator/shop') })
  const items = data?.items ?? []

  const reset = () => {
    setEditing(null)
    setName('')
    setDescription('')
    setPriceIdr('')
    setImageUrl('')
    setIsActive(true)
    setSortOrder('0')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const payload = {
        name,
        description: description || null,
        priceIdr: Number(priceIdr),
        imageUrl: imageUrl || null,
        isActive,
        sortOrder: Number(sortOrder),
      }
      if (editing) {
        await api.patch(`/creator/shop/${editing.id}`, payload)
        toast.success('Item diperbarui.')
      } else {
        await api.post('/creator/shop', payload)
        toast.success('Item dibuat.')
      }
      setOpen(false)
      reset()
      await queryClient.invalidateQueries({ queryKey: ['shop'] })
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
      await api.delete(`/creator/shop/${delId}`)
      toast.success('Item dihapus.')
      setDelId(null)
      await queryClient.invalidateQueries({ queryKey: ['shop'] })
    } catch (err: unknown) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const formatPrice = (v: number) => formatIdr(v)

  return (
    <div className="space-y-6">
      <PageHeader title="Toko Creator" description="Jual item (kopi, mie, dsb.) dengan QRIS dinamis. Pembeli membeli via halaman publik Anda." />
      <div className="grid gap-4 md:grid-cols-12">
        <div className="md:col-span-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between py-4">
              <CardTitle>Item toko</CardTitle>
              <Button onClick={() => setOpen(true)} size="sm" className="h-8 gap-2"><Plus size={14} strokeWidth={2} /> Tambah item</Button>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="h-48 flex items-center justify-center text-muted">Memuat...</div>
              ) : items.length === 0 ? (
                <div className="py-8 text-center text-muted">Belum ada item. Tambah item pertama.</div>
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex items-center gap-3">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt={item.name} className="h-10 w-10 rounded-lg object-cover border border-white/10" />
                        ) : (
                          <div className="h-10 w-10 rounded-lg bg-white/[0.03] flex items-center justify-center text-muted"><Clock size={20} strokeWidth={2} /></div>
                        )}
                        <div>
                          <div className="text-sm font-medium">{item.name}</div>
                          <div className="text-[11px] text-muted">{item.description ?? '-'}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          <div className="font-mono text-sm font-bold">{formatPrice(item.priceIdr)}</div>
                          <Badge tone="neutral">{item.isActive ? 'Aktif' : 'Nonaktif'}</Badge>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(item)} title="Edit"><Edit2 size={16} strokeWidth={2} /></Button>
                          <Button variant="ghost" size="icon" onClick={() => { setDelId(item.id) }} title="Hapus"><Trash2 size={16} strokeWidth={2} /></Button>
                        </div>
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
            <CardHeader><CardTitle>Cara kerja</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-[12px]">
              <div className="flex gap-2 text-xs"><Badge tone="neutral">1</Badge> Buat item dan tetapkan harga IDR.</div>
              <div className="flex gap-2 text-xs"><Badge tone="neutral">2</Badge> Pembeli pilih item di halaman publik.</div>
              <div className="flex gap-2 text-xs"><Badge tone="neutral">3</Badge> QRIS dinamis menyesuaikan harga item.</div>
              <div className="flex gap-2 text-xs"><Badge tone="neutral">4</Badge> Konfirmasi 'Already Pay' lalu pesan ditandai lunas.</div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal open={open} onOpenChange={setOpen} title={editing ? 'Edit item' : 'Tambah item toko'}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field label="Nama item">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Kopi hangat" required />
          </Field>
          <Field label="Deskripsi">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detail singkat item" />
          </Field>
          <Field label="Harga (IDR)">
            <Input type="number" value={priceIdr} onChange={(e) => setPriceIdr(e.target.value)} placeholder="15000" required />
          </Field>
          <Field label="Gambar item (URL)">
            <Input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://..." />
          </Field>
          <div className="flex items-center gap-2">
            <input id="active" type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="form-checkbox h-4 w-4" />
            <label htmlFor="active" className="text-xs font-medium text-muted">Tampilkan di halaman publik</label>
          </div>
          <Field label="Urutan">
            <Input type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} placeholder="0" />
            <p className="text-[11px] text-muted">Semakin kecil, semakin atas.</p>
          </Field>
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
        title="Hapus item?"
        description="Item akan hilang dari halaman publik dan pesanan yang belum dibayar tidak dapat diakses lagi."
      />
    </div>
  )
}
