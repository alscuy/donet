import {
  useState } from 'react'
import { useQuery,
  useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CalendarDays,
  Check,
  Pencil,
  Plus,
  Target,
  Trash2,
  Trophy,
  Flag } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Progress,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui'
import { Modal, ConfirmDialog } from '@/components/Modal'
import { api, errorMessage } from '@/lib/api'
import type { Goal } from '@/lib/types'
import { formatDate, formatIdr, percent } from '@/lib/utils'

type GoalResponse = { goals: Goal[] }

type MilestoneForm = { percentage: string; title: string; description: string }

type GoalForm = {
  id?: string
  title: string
  description: string
  imageUrl: string
  targetAmount: string
  startDate: string
  endDate: string
  milestones: MilestoneForm[]
}

const emptyForm: GoalForm = {
  title: '',
  description: '',
  imageUrl: '',
  targetAmount: '1000000',
  startDate: '',
  endDate: '',
  milestones: [
    { percentage: '50', title: 'Halfway there!', description: '' },
    { percentage: '100', title: 'Goal reached!', description: '' },
  ],
}

export function GoalsPage() {
  const queryClient = useQueryClient()
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<GoalForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Goal | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['goals'],
    queryFn: () => api.get<GoalResponse>('/creator/goals'),
  })

  const goals = data?.goals ?? []
  const active = goals.filter((goal) => goal.status === 'ACTIVE')
  const archived = goals.filter((goal) => goal.status !== 'ACTIVE')

  const openCreate = () => {
    setForm(emptyForm)
    setFormError(null)
    setFormOpen(true)
  }

  const openEdit = (goal: Goal) => {
    setForm({
      id: goal.id,
      title: goal.title,
      description: goal.description ?? '',
      imageUrl: goal.imageUrl ?? '',
      targetAmount: String(goal.targetAmount),
      startDate: goal.startDate ? goal.startDate.slice(0, 10) : '',
      endDate: goal.endDate ? goal.endDate.slice(0, 10) : '',
      milestones: goal.milestones.map((milestone) => ({
        percentage: String(milestone.percentage),
        title: milestone.title,
        description: milestone.description ?? '',
      })),
    })
    setFormError(null)
    setFormOpen(true)
  }

  const submit = async () => {
    setFormError(null)
    if (!form.title.trim()) return setFormError('Goal title is required.')
    const target = Number(form.targetAmount)
    if (!target || target < 10000) return setFormError('Target must be at least Rp10,000.')
    const percentages = form.milestones.map((milestone) => Number(milestone.percentage))
    if (new Set(percentages).size !== percentages.length) return setFormError('Milestone percentages must be unique.')
    if (form.milestones.some((milestone) => !milestone.title.trim())) return setFormError('Milestone titles are required.')
    if (form.startDate && form.endDate && new Date(form.startDate) > new Date(form.endDate)) {
      return setFormError('Start date must be before the end date.')
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      imageUrl: form.imageUrl.trim(),
      targetAmount: target,
      startDate: form.startDate,
      endDate: form.endDate,
      ...(form.milestones.length
        ? {
            milestones: form.milestones.map((milestone) => ({
              percentage: Number(milestone.percentage),
              title: milestone.title.trim(),
              description: milestone.description.trim(),
            })),
          }
        : {}),
    }

    setSaving(true)
    try {
      if (form.id) {
        await api.patch(`/creator/goals/${form.id}`, payload)
        toast.success('Goal updated.')
      } else {
        await api.post('/creator/goals', payload)
        toast.success('Goal created.')
      }
      await queryClient.invalidateQueries({ queryKey: ['goals'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setFormOpen(false)
    } catch (caught) {
      setFormError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  const complete = async (goal: Goal) => {
    try {
      await api.post(`/creator/goals/${goal.id}/complete`)
      toast.success('Goal marked as completed.')
      await queryClient.invalidateQueries({ queryKey: ['goals'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    }
  }

  const cancel = async () => {
    if (!cancelTarget) return
    setCancelling(true)
    try {
      await api.delete(`/creator/goals/${cancelTarget.id}`)
      toast.success('Goal cancelled. Donation data is kept.')
      setCancelTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['goals'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Goals & milestones"
        description="Give supporters a clear target. Progress updates automatically from paid donations."
        actions={<Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>Create goal</Button>}
      />

      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1].map((item) => <Skeleton key={item} className="h-64 w-full rounded-2xl" />)}
        </div>
      ) : error ? (
        <EmptyState icon={<Target className="h-5 w-5" />} title="Failed to load goals" description="Try reloading the page." action={<Button size="sm" variant="outline" onClick={() => void refetch()}>Try again</Button>} />
      ) : !goals.length ? (
        <div className="surface">
          <EmptyState
            icon={<Target className="h-5 w-5" />}
            title="No goals yet"
            description="Goals help supporters understand where their support goes. Create your first goal."
            action={<Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>Create goal</Button>}
          />
        </div>
      ) : (
        <div className="space-y-6">
          {active.length ? (
            <section>
              <h2 className="mb-2.5 text-xs font-bold uppercase tracking-[0.16em] text-muted">Active goals · {active.length}</h2>
              <div className="grid gap-3 md:grid-cols-2">
                {active.map((goal) => (
                  <GoalCard key={goal.id} goal={goal} onEdit={() => openEdit(goal)} onComplete={() => void complete(goal)} onCancel={() => setCancelTarget(goal)} />
                ))}
              </div>
            </section>
          ) : null}
          {archived.length ? (
            <section>
              <h2 className="mb-2.5 text-xs font-bold uppercase tracking-[0.16em] text-muted">Archive · {archived.length}</h2>
              <div className="grid gap-3 md:grid-cols-2">
                {archived.map((goal) => (
                  <GoalCard key={goal.id} goal={goal} onEdit={() => openEdit(goal)} onCancel={() => setCancelTarget(goal)} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}

      <Modal
        open={formOpen}
        onOpenChange={setFormOpen}
        title={form.id ? 'Edit goal' : 'Create new goal'}
        description="Target, dates, and milestones can be changed at any time. Actual progress follows donations."
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button size="sm" loading={saving} onClick={() => void submit()}>{form.id ? 'Save changes' : 'Create goal'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          <Field label="Goal title" required>
            <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="VTuber studio upgrade 3.0" maxLength={160} />
          </Field>
          <Field label="Description">
            <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Explain the purpose and impact of this goal…" maxLength={1000} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Target (IDR)" required>
              <Input type="number" min={10000} step={1000} value={form.targetAmount} onChange={(event) => setForm({ ...form, targetAmount: event.target.value })} />
            </Field>
            <Field label="Image URL (optional)">
              <Input value={form.imageUrl} onChange={(event) => setForm({ ...form, imageUrl: event.target.value })} placeholder="https://…" />
            </Field>
            <Field label="Start date">
              <Input type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} />
            </Field>
            <Field label="End date">
              <Input type="date" value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} />
            </Field>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-ink">Milestones</p>
                <p className="text-xs text-muted">Unique percentages, up to 10. Milestones trigger an alert when reached.</p>
              </div>
              <Button
                variant="outline"
                size="xs"
                onClick={() => setForm({ ...form, milestones: [...form.milestones, { percentage: '', title: '', description: '' }] })}
                leftIcon={<Plus className="h-3 w-3" />}
                disabled={form.milestones.length >= 10}
              >
                Add
              </Button>
            </div>
            <div className="mt-3 space-y-2">
              {form.milestones.map((milestone, index) => (
                <div key={index} className="grid gap-2 rounded-lg border border-white/[0.06] bg-[#111111] p-2.5 sm:grid-cols-[70px_1fr_1fr_auto]">
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={milestone.percentage}
                    onChange={(event) => {
                      const milestones = [...form.milestones]
                      milestones[index] = { ...milestone, percentage: event.target.value }
                      setForm({ ...form, milestones })
                    }}
                    className="h-9 text-sm"
                    placeholder="%"
                  />
                  <Input
                    value={milestone.title}
                    onChange={(event) => {
                      const milestones = [...form.milestones]
                      milestones[index] = { ...milestone, title: event.target.value }
                      setForm({ ...form, milestones })
                    }}
                    className="h-9 text-sm"
                    placeholder="Milestone title"
                  />
                  <Input
                    value={milestone.description}
                    onChange={(event) => {
                      const milestones = [...form.milestones]
                      milestones[index] = { ...milestone, description: event.target.value }
                      setForm({ ...form, milestones })
                    }}
                    className="h-9 text-sm"
                    placeholder="Description (optional)"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setForm({ ...form, milestones: form.milestones.filter((_, itemIndex) => itemIndex !== index) })}
                    aria-label="Remove milestone"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-coral" />
                  </Button>
                </div>
              ))}
              {!form.milestones.length ? <p className="text-xs text-muted">Without milestones, the system defaults to 50% and 100% when creating a new goal.</p> : null}
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => !open && setCancelTarget(null)}
        title="Cancel goal?"
        description="The goal will be marked as cancelled and hidden from the creator page. Donations already received are kept and not deleted."
        confirmLabel="Cancel goal"
        loading={cancelling}
        onConfirm={() => void cancel()}
      />
    </div>
  )
}

function GoalCard({
  goal,
  onEdit,
  onComplete,
  onCancel,
}: {
  goal: Goal
  onEdit: () => void
  onComplete?: () => void
  onCancel: () => void
}) {
  const progress = percent(goal.currentAmount, goal.targetAmount)
  const remainingDays = goal.endDate ? Math.max(0, Math.ceil((new Date(goal.endDate).getTime() - Date.now()) / 86400000)) : null
  const isActive = goal.status === 'ACTIVE'

  return (
    <article className={`surface overflow-hidden ${isActive ? '' : 'opacity-80'}`}>
      <div className="relative h-24 overflow-hidden bg-white/[0.05]">
        {goal.imageUrl ? <img src={goal.imageUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover opacity-70" /> : null}
        <div className="absolute inset-0 bg-gradient-to-t from-surface to-transparent" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          <Badge tone={isActive ? 'success' : goal.status === 'COMPLETED' ? 'neutral' : 'danger'}>{isActive ? 'Active' : goal.status === 'COMPLETED' ? 'Completed' : 'Cancelled'}</Badge>
          {remainingDays !== null && isActive ? <Badge tone="neutral"><CalendarDays className="h-2.5 w-2.5" />{remainingDays} days</Badge> : null}
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-bold text-ink">{goal.title}</h3>
          <span className="shrink-0 rounded-full border border-white/[0.12] bg-white/[0.06] px-2 py-0.5 text-xs font-bold text-ink">{Math.round(progress)}%</span>
        </div>
        <p className="mt-1 line-clamp-2 min-h-[28px] text-xs leading-relaxed text-muted">{goal.description ?? 'No description.'}</p>
        <div className="mt-3 flex items-end justify-between text-xs">
          <span className="font-bold text-ink">{formatIdr(goal.currentAmount)}</span>
          <span className="text-muted">of {formatIdr(goal.targetAmount)}</span>
        </div>
        <Progress value={progress} className="mt-1.5" />
        <div className="mt-1.5 flex justify-between text-xs text-muted">
          <span>{goal.donationCount ?? 0} related donations</span>
          <span>{goal.endDate ? `Ends ${formatDate(goal.endDate)}` : 'No end date'}</span>
        </div>

        {goal.milestones.length ? (
          <div className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-3">
            {goal.milestones.map((milestone) => (
              <div key={milestone.id} className="flex items-center gap-2 text-xs">
                <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${milestone.isReached ? 'bg-mint/20 text-mint' : 'bg-white/[0.06] text-muted'}`}>
                  {milestone.isReached ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : <Flag className="h-2.5 w-2.5" />}
                </span>
                <span className="text-muted">{milestone.percentage}%</span>
                <span className={`truncate ${milestone.isReached ? 'font-semibold text-ink' : 'text-muted'}`}>{milestone.title}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-3">
          <Button variant="outline" size="xs" onClick={onEdit} leftIcon={<Pencil className="h-3 w-3" />}>Edit</Button>
          {onComplete ? (
            <Button variant="ghost" size="xs" onClick={onComplete} leftIcon={<Trophy className="h-3 w-3" />}>Complete</Button>
          ) : null}
          {isActive ? (
            <Button variant="ghost" size="xs" onClick={onCancel} leftIcon={<Trash2 className="h-3 w-3 text-coral" />} className="text-coral hover:text-coral">Cancel</Button>
          ) : null}
        </div>
      </div>
    </article>
  )
}
