import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Crown, Pencil, Plus, Sparkles, Trash2, Trophy, Users } from 'lucide-react'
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
  Select,
  Skeleton,
  StatCard,
  Switch,
  Textarea,
} from '@/components/ui'
import { AchievementIcon } from '@/components/AchievementIcon'
import { api, errorMessage } from '@/lib/api'
import { formatDate, formatIdr, formatNumber } from '@/lib/utils'
import { uploadProfileImage } from '@/lib/upload'

type Criteria = 'TOTAL_AMOUNT' | 'DONATION_COUNT' | 'GOAL_COMPLETED' | 'MEDIA_COUNT' | 'SINGLE_DONATION'

type CreatorAchievement = {
  id: string
  name: string
  description: string
  icon: string
  imageUrl?: string | null
  color: string
  criteria: Criteria
  threshold: number
  isSystem: boolean
  isActive: boolean
  unlockCount: number
  recentUnlockers: Array<{ name: string; unlockedAt: string | null; level: string | null }>
}

type SupporterLevel = {
  id: string
  name: string
  minAmount: number
  color: string
  icon: string | null
  supporters: number
}

type AchievementForm = {
  id?: string
  name: string
  description: string
  icon: string
  imageUrl: string
  color: string
  criteria: Criteria
  threshold: string
}

const criteriaOptions: Array<{ value: Criteria; label: string; hint: string }> = [
  { value: 'TOTAL_AMOUNT', label: 'Total support (IDR)', hint: 'Unlocked when a supporter’s total support reaches the amount.' },
  { value: 'DONATION_COUNT', label: 'Donation count', hint: 'Unlocked when a supporter reaches a certain number of donations.' },
  { value: 'SINGLE_DONATION', label: 'Single donation (IDR)', hint: 'Unlocked when a single donation reaches a certain amount.' },
  { value: 'MEDIA_COUNT', label: 'Media shares', hint: 'Unlocked when a supporter submits the threshold number of media.' },
  { value: 'GOAL_COMPLETED', label: 'Goals completed', hint: 'Unlocked when a supporter is involved as a goal is completed.' },
]

const iconOptions = ['trophy', 'heart', 'sparkles', 'repeat', 'gem', 'target', 'crown', 'play', 'flame', 'star']
const colorOptions = ['#F4F4F2', '#D9D9D6', '#A8A8A4', '#7A7A76', '#5C5C59', '#B8B8B2', '#E5E5E1', '#8A8A85']

const emptyForm: AchievementForm = {
  name: '',
  description: '',
  icon: 'trophy',
  imageUrl: '',
  color: '#F4F4F2',
  criteria: 'TOTAL_AMOUNT',
  threshold: '100000',
}

function thresholdLabel(achievement: Pick<CreatorAchievement, 'criteria' | 'threshold'>) {
  if (achievement.criteria === 'TOTAL_AMOUNT' || achievement.criteria === 'SINGLE_DONATION') {
    return formatIdr(achievement.threshold)
  }
  if (achievement.criteria === 'DONATION_COUNT') return `${formatNumber(achievement.threshold)} donations`
  if (achievement.criteria === 'MEDIA_COUNT') return `${formatNumber(achievement.threshold)} media`
  return `${formatNumber(achievement.threshold)} completed goals`
}

export function AchievementsPage() {
  const queryClient = useQueryClient()
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<AchievementForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CreatorAchievement | null>(null)
  const [deleting, setDeleting] = useState(false)

  const achievementsQuery = useQuery({
    queryKey: ['achievements'],
    queryFn: () => api.get<{ achievements: CreatorAchievement[] }>('/creator/achievements'),
  })
  const levelsQuery = useQuery({
    queryKey: ['supporter-levels'],
    queryFn: () => api.get<{ levels: SupporterLevel[] }>('/creator/supporter-levels'),
  })

  const achievements = achievementsQuery.data?.achievements ?? []
  const levels = levelsQuery.data?.levels ?? []
  const totals = useMemo(
    () => ({
      unlocked: achievements.reduce((sum, item) => sum + item.unlockCount, 0),
      active: achievements.filter((item) => item.isActive).length,
      custom: achievements.filter((item) => !item.isSystem).length,
    }),
    [achievements],
  )

  const openCreate = () => {
    setForm(emptyForm)
    setFormError(null)
    setFormOpen(true)
  }

  const openEdit = (achievement: CreatorAchievement) => {
    setForm({
      id: achievement.id,
      name: achievement.name,
      description: achievement.description,
      icon: achievement.icon,
      imageUrl: achievement.imageUrl ?? '',
      color: achievement.color,
      criteria: achievement.criteria,
      threshold: String(achievement.threshold),
    })
    setFormError(null)
    setFormOpen(true)
  }

  const submit = async () => {
    setFormError(null)
    if (form.name.trim().length < 2) return setFormError('Achievement name must be at least 2 characters.')
    if (form.description.trim().length < 2) return setFormError('Achievement description is required.')
    const threshold = Number(form.threshold)
    if (!Number.isFinite(threshold) || threshold < 1) return setFormError('Threshold must be greater than 0.')
    if ((form.criteria === 'TOTAL_AMOUNT' || form.criteria === 'SINGLE_DONATION') && threshold < 1000) {
      return setFormError('The threshold amount must be at least Rp1,000.')
    }
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      icon: form.icon,
      imageUrl: form.imageUrl.trim(),
      color: form.color,
      criteria: form.criteria,
      threshold,
    }
    setSaving(true)
    try {
      if (form.id) {
        await api.patch(`/creator/achievements/${form.id}`, payload)
        toast.success('Achievement updated.')
      } else {
        await api.post('/creator/achievements', payload)
        toast.success('Achievement created.')
      }
      await queryClient.invalidateQueries({ queryKey: ['achievements'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setFormOpen(false)
    } catch (caught) {
      setFormError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (achievement: CreatorAchievement) => {
    try {
      await api.patch(`/creator/achievements/${achievement.id}`, { isActive: !achievement.isActive })
      toast.success(achievement.isActive ? 'Achievement deactivated.' : 'Achievement activated.')
      await queryClient.invalidateQueries({ queryKey: ['achievements'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    }
  }

  const remove = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/creator/achievements/${deleteTarget.id}`)
      toast.success('Achievement deactivated.')
      setDeleteTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['achievements'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Community"
        title="Achievements & supporter levels"
        description="Achievements unlock automatically from supporter activity. Supporter levels are based on cumulative support."
        actions={
          <Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>
            New achievement
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total achievements" value={achievements.length} hint={`${totals.active} active`} icon={<Trophy className="h-4 w-4" />} />
        <StatCard label="Total unlocks" value={formatNumber(totals.unlocked)} hint="All time" tone="mint" icon={<Sparkles className="h-4 w-4" />} />
        <StatCard label="Custom achievements" value={totals.custom} hint="Created by you" tone="brand" icon={<Crown className="h-4 w-4" />} />
      </div>

      <div className="mt-5">
        {achievementsQuery.isLoading ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <Skeleton key={item} className="h-48 w-full rounded-2xl" />
            ))}
          </div>
        ) : achievementsQuery.error ? (
          <div className="surface">
            <EmptyState
              icon={<Trophy className="h-5 w-5" />}
              title="Failed to load achievements"
              description={achievementsQuery.error instanceof Error ? achievementsQuery.error.message : 'Please try again.'}
              action={<Button size="sm" variant="outline" onClick={() => void achievementsQuery.refetch()}>Reload</Button>}
            />
          </div>
        ) : !achievements.length ? (
          <div className="surface">
            <EmptyState
              icon={<Trophy className="h-5 w-5" />}
              title="No achievements yet"
              description="Create your first badge to recognize loyal supporters."
              action={<Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>Create achievement</Button>}
            />
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {achievements.map((achievement) => (
              <article key={achievement.id} className={`surface flex flex-col p-4 ${achievement.isActive ? '' : 'opacity-60'}`}>
                <div className="flex items-start gap-3">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.06] text-ink"
                  >
                    {achievement.imageUrl ? <img src={achievement.imageUrl} alt={achievement.name} className="h-full w-full object-cover" /> : <AchievementIcon icon={achievement.icon} className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="truncate text-sm font-bold text-ink">{achievement.name}</h3>
                      {achievement.isSystem ? <Badge tone="neutral" className="text-[8px]">System</Badge> : null}
                      {!achievement.isActive ? <Badge tone="danger" className="text-[8px]">Inactive</Badge> : null}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-muted">{achievement.description}</p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                    <p className="text-[8px] font-bold uppercase tracking-[0.1em] text-muted">Requirement</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-ink">{thresholdLabel(achievement)}</p>
                  </div>
                  <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                    <p className="text-[8px] font-bold uppercase tracking-[0.1em] text-muted">Unlocked</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-ink">{formatNumber(achievement.unlockCount)} supporters</p>
                  </div>
                </div>

                {achievement.recentUnlockers.length ? (
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {achievement.recentUnlockers.slice(0, 3).map((unlock, index) => (
                      <span key={`${unlock.name}-${index}`} className="rounded-full border border-white/[0.06] bg-white/[0.025] px-2 py-0.5 text-[8px] text-muted">
                        {unlock.name}
                        {unlock.unlockedAt ? ` · ${formatDate(unlock.unlockedAt, { month: 'short', day: '2-digit' })}` : ''}
                      </span>
                    ))}
                  </div>
                ) : null}

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                  <Switch checked={achievement.isActive} onChange={() => void toggleActive(achievement)} />
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="xs" onClick={() => openEdit(achievement)} leftIcon={<Pencil className="h-3 w-3" />}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => setDeleteTarget(achievement)}
                      aria-label="Deactivate achievement"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-coral" />
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <section className="mt-6">
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-ink">Supporter levels</h2>
            <p className="text-[10px] text-muted">The highest level a supporter qualifies for based on cumulative support.</p>
          </div>
          <Users className="h-4 w-4 text-ink" />
        </div>
        {levelsQuery.isLoading ? (
          <Skeleton className="h-24 w-full rounded-2xl" />
        ) : levels.length ? (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {levels.map((level) => (
              <div key={level.id} className="surface flex items-center gap-3 p-3.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.06] text-ink">
                  <Crown className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold text-ink">{level.name}</p>
                  <p className="text-[9px] text-muted">Min. {formatIdr(level.minAmount)}</p>
                </div>
                <span className="ml-auto shrink-0 text-[10px] font-bold text-ink">{formatNumber(level.supporters)}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="surface p-4 text-[10px] text-muted">No supporter levels yet. Levels are created automatically when a creator profile is set up.</div>
        )}
      </section>

      <Modal
        open={formOpen}
        onOpenChange={setFormOpen}
        title={form.id ? 'Edit achievement' : 'New achievement'}
        description="Achievements are evaluated after every successfully paid donation. Unlocked achievements are never revoked."
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button size="sm" loading={saving} onClick={() => void submit()}>{form.id ? 'Save' : 'Create achievement'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required>
              <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength={120} placeholder="Big Supporter" />
            </Field>
            <Field label="Criteria" required>
              <Select value={form.criteria} onChange={(event) => setForm({ ...form, criteria: event.target.value as Criteria })}>
                {criteriaOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Description" required>
            <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength={500} placeholder="Total support reaches Rp500,000." />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={form.criteria === 'TOTAL_AMOUNT' || form.criteria === 'SINGLE_DONATION' ? 'Threshold (IDR)' : 'Threshold'}
              required
              hint={criteriaOptions.find((option) => option.value === form.criteria)?.hint}
            >
              <Input type="number" min={1} value={form.threshold} onChange={(event) => setForm({ ...form, threshold: event.target.value })} />
            </Field>
            <Field label="Icon">
              <div className="flex flex-wrap gap-1.5">
                {iconOptions.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    onClick={() => setForm({ ...form, icon })}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${form.icon === icon ? 'border-white/40 bg-white/[0.12]' : 'border-white/[0.08] bg-white/[0.02] hover:border-white/[0.16]'}`}
                    title={icon}
                  >
                    <AchievementIcon icon={icon} className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Custom icon image URL (optional)" hint="Use direct image link (png/jpg/webp/gif). Overrides icon.">
              <Input
                value={form.imageUrl}
                onChange={(event) => setForm({ ...form, imageUrl: event.target.value })}
                placeholder="https://.../icon.png"
              />
            </Field>
            <Field label="Icon display size">
              <Select
                value={form.icon.includes(':') ? form.icon.split(':')[1] : '36'}
                onChange={(event) => {
                  const base = form.icon.includes(':') ? form.icon.split(':')[0] : form.icon
                  setForm({ ...form, icon: `${base}:${event.target.value}` })
                }}
              >
                <option value="28">Small (28px)</option>
                <option value="36">Medium (36px)</option>
                <option value="48">Large (48px)</option>
                <option value="64">Extra Large (64px)</option>
              </Select>
            </Field>
          </div>

          <Field label="Color">
            <div className="flex flex-wrap gap-2">
              {colorOptions.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setForm({ ...form, color })}
                  className={`h-8 w-8 rounded-full border-2 transition-transform ${form.color === color ? 'scale-110 border-white' : 'border-transparent'}`}
                  style={{ backgroundColor: color }}
                  aria-label={`Color ${color}`}
                />
              ))}
            </div>
          </Field>

          <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
            <span 
              className="flex items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.06] text-ink"
              style={{
                width: form.icon.includes(':') ? `${form.icon.split(':')[1]}px` : '36px',
                height: form.icon.includes(':') ? `${form.icon.split(':')[1]}px` : '36px',
              }}
            >
              {form.imageUrl ? (
                <img src={form.imageUrl} alt="Preview" className="h-full w-full object-cover" />
              ) : (
                <AchievementIcon icon={form.icon.split(':')[0]} className="h-5 w-5" />
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-ink">{form.name || 'Achievement name'}</p>
              <p className="line-clamp-1 text-[10px] text-muted">{form.description || 'Achievement description'}</p>
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Deactivate achievement?"
        description="The achievement will no longer be evaluated for new donations. Supporter unlock history is kept."
        confirmLabel="Deactivate"
        loading={deleting}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
