import {
  useState } from 'react'
import { useQuery,
  useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Edit2,
  Plus,
  ShoppingBag,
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
import { formatIdr } from '@/lib/utils'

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

  const { data, isLoading } = useQuery<ShopResponse>({
    queryKey: ['shop'],
    queryFn: () => api.get<ShopResponse>('/creator/shop'),
  })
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

  const openCreate = () => {
    reset()
    setOpen(true)
  }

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
        toast.success('Shop item updated.')
      } else {
        await api.post('/creator/shop', payload)
        toast.success('Shop item added.')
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
      toast.success('Shop item deleted.')
      setDelId(null)
      await queryClient.invalidateQueries({ queryKey: ['shop'] })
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
        title="Creator shop"
        description="Sell items like coffee or snacks with dynamic QRIS. Supporters order from your public page."
        actions={
          <Button onClick={openCreate} size="sm" leftIcon={<Plus className="h-4 w-4" />}>
            Add item
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Shop items</CardTitle>
              <p className="mt-1 text-[13px] text-muted">Active items appear on your public creator page.</p>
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
                icon={<ShoppingBag className="h-5 w-5" />}
                title="No shop items yet"
                description="Add your first item so supporters can order something with their donation."
                action={
                  <Button size="sm" variant="outline" onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
                    Add item
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {items.map((item) => (
                  <div key={item.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      {item.imageUrl ? (
                        <img src={item.imageUrl} alt="" loading="lazy" decoding="async" className="h-11 w-11 shrink-0 rounded-lg border border-white/10 object-cover" />
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-muted">
                          <ShoppingBag className="h-4 w-4" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted">{item.description || 'No description'}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-3 pl-14 sm:justify-end sm:pl-0">
                      <div className="text-right">
                        <p className="font-mono text-[13px] font-semibold text-ink">{formatIdr(item.priceIdr)}</p>
                        <Badge tone={item.isActive ? 'success' : 'neutral'} className="mt-1">
                          {item.isActive ? 'Active' : 'Hidden'}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1">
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
              'Add an item and set its price in IDR.',
              'Supporters pick the item on your public page.',
              'A dynamic QRIS code matches the item price.',
              'Once payment is confirmed, the order is marked as paid.',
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
        title={editing ? 'Edit shop item' : 'Add a shop item'}
        description="Item details are shown on your public creator page."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" form="shop-item-form" size="sm" loading={loading}>
              {editing ? 'Save changes' : 'Add item'}
            </Button>
          </>
        }
      >
        <form id="shop-item-form" onSubmit={handleSubmit} className="space-y-4">
          <Field label="Item name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Warm coffee" required />
          </Field>
          <Field label="Description" hint="Optional. Keep it short and clear.">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is included?" className="min-h-[80px]" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Price (IDR)" required>
              <Input type="number" min={1} value={priceIdr} onChange={(e) => setPriceIdr(e.target.value)} placeholder="15000" required />
            </Field>
            <Field label="Display order" hint="Lower numbers appear first.">
              <Input type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} placeholder="0" />
            </Field>
          </div>
          <Field label="Image URL" hint="Optional. Use a square image for best results.">
            <Input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://..." />
          </Field>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
            <Checkbox
              checked={isActive}
              onChange={setIsActive}
              label="Show on public page"
              description="Turn this off to hide the item without deleting it."
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={delId !== null}
        onOpenChange={(next) => {
          if (!next) setDelId(null)
        }}
        confirmLabel="Delete item"
        loading={loading}
        onConfirm={() => void handleDelete()}
        title="Delete this shop item?"
        description="It will be removed from your public page. Unpaid orders for this item will no longer be accessible."
      />
    </div>
  )
}
