import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Bell,
  Check,
  Coins,
  ExternalLink,
  Film,
  Globe2,
  Image as ImageIcon,
  Link2,
  Palette,
  Save,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  UploadCloud,
  UserRound,
  X,
} from 'lucide-react'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Input,
  PageHeader,
  Segmented,
  Select,
  Skeleton,
  Switch,
  Textarea,
  buttonClasses,
} from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import type { AuthUser, CurrencyCode } from '@/lib/types'
import { useAuthStore } from '@/stores/auth'
import { CURRENCIES, cn, formatIdr } from '@/lib/utils'
import { uploadProfileImage } from '@/lib/upload'

type CreatorSettings = {
  currency: CurrencyCode
  donationMin: number
  donationMax: number
  donationPresets: number[]
  donationMessageLimit: number
  anonymousAllowed: boolean
  mediaMinDonation: number
  mediaMaxDurationSec: number
  mediaMaxItems: number
  mediaAutoApprove: boolean
  musicMinDonation: number
  alertMinDonation: number
  alertDurationRules: Array<{ minAmountIdr: number; durationSec: number }>
  mediaDurationRules: Array<{ minAmountIdr: number; durationSec: number }>
  mediaDurationStepAmount: number
  mediaDurationStepSec: number
  imageUploadAllowed: boolean
  videoUploadAllowed: boolean
  mediaLinkAllowed: boolean
  mediaUploadMaxMb: number
  enabledProviders: string[] | null
  alertSound: string | null
  alertDurationSec: number
  accentColor: string
  timezone: string
  notifyEmail: boolean
  notifyDonations: boolean
  notifyPayouts: boolean
  autoSettleMinutes: number
  platformFeePercent: number
}

type CreatorProfile = {
  username: string
  displayName: string
  bio: string | null
  category: string | null
  avatarUrl: string | null
  bannerUrl: string | null
  socialLinks: Record<string, string>
  donationPageEnabled: boolean
}

type SettingsResponse = {
  settings: CreatorSettings | null
  profile: CreatorProfile
  publicUrl: string
}

type Tab = 'profile' | 'donation' | 'media' | 'notifications'

type ProfileForm = {
  name: string
  displayName: string
  username: string
  bio: string
  category: string
  avatarUrl: string
  bannerUrl: string
  youtube: string
  tiktok: string
  instagram: string
  x: string
  discord: string
  website: string
}

const categories = ['Gaming', 'Music', 'Art', 'Content Creator', 'Education', 'Technology', 'Sports', 'Community', 'Podcast', 'Other']

const timezones = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Singapore', 'Asia/Tokyo', 'UTC']

const emptyProfile: ProfileForm = {
  name: '',
  displayName: '',
  username: '',
  bio: '',
  category: '',
  avatarUrl: '',
  bannerUrl: '',
  youtube: '',
  tiktok: '',
  instagram: '',
  x: '',
  discord: '',
  website: '',
}

export function SettingsPage() {
  const queryClient = useQueryClient()
  const setUser = useAuthStore((state) => state.setUser)
  const currentUser = useAuthStore((state) => state.user)
  const [tab, setTab] = useState<Tab>('profile')
  const [profile, setProfile] = useState<ProfileForm>(emptyProfile)
  const [settings, setSettings] = useState<CreatorSettings | null>(null)
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingSettings, setSavingSettings] = useState(false)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [bannerUploading, setBannerUploading] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [settingsError, setSettingsError] = useState<string | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['creator-settings'],
    queryFn: () => api.get<SettingsResponse>('/creator/settings'),
  })

  useEffect(() => {
    if (!data) return
    setProfile({
      name: currentUser?.name ?? '',
      displayName: data.profile.displayName,
      username: data.profile.username,
      bio: data.profile.bio ?? '',
      category: data.profile.category ?? '',
      avatarUrl: data.profile.avatarUrl ?? '',
      bannerUrl: data.profile.bannerUrl ?? '',
      youtube: data.profile.socialLinks?.youtube ?? '',
      tiktok: data.profile.socialLinks?.tiktok ?? '',
      instagram: data.profile.socialLinks?.instagram ?? '',
      x: data.profile.socialLinks?.x ?? '',
      discord: data.profile.socialLinks?.discord ?? '',
      website: data.profile.socialLinks?.website ?? '',
    })
    if (data.settings) {
      setSettings({
        ...data.settings,
        donationPresets: Array.isArray(data.settings.donationPresets) ? data.settings.donationPresets.filter((v) => typeof v === 'number' && v > 0) : [],
        mediaMaxItems: Number((data.settings as any).mediaMaxItems ?? 10),
        imageUploadAllowed: data.settings.imageUploadAllowed ?? true,
        videoUploadAllowed: data.settings.videoUploadAllowed ?? true,
        mediaLinkAllowed: data.settings.mediaLinkAllowed ?? true,
        mediaUploadMaxMb: data.settings.mediaUploadMaxMb ?? 25,
        musicMinDonation: Number((data.settings as any).musicMinDonation ?? 0),
        alertMinDonation: Number((data.settings as any).alertMinDonation ?? 0),
        enabledProviders: Array.isArray(data.settings.enabledProviders) ? data.settings.enabledProviders : ['YOUTUBE', 'TIKTOK', 'SPOTIFY'],
      })
    }
  }, [data, currentUser?.name])

  const saveProfile = async () => {
    setProfileError(null)
    if (profile.name.trim().length < 2) return setProfileError('Enter a name with at least 2 characters.')
    if (!/^[a-z0-9_]{3,30}$/.test(profile.username)) return setProfileError('Usernames are 3–30 characters: lowercase letters, numbers, and underscores.')
    if (profile.displayName.trim().length < 2) return setProfileError('Display names need at least 2 characters.')
    setSavingProfile(true)
    try {
      const result = await api.patch<{ user: AuthUser; message: string }>('/auth/profile', {
        name: profile.name.trim(),
        displayName: profile.displayName.trim(),
        username: profile.username,
        bio: profile.bio.trim(),
        category: profile.category,
        avatarUrl: profile.avatarUrl.trim(),
        bannerUrl: profile.bannerUrl.trim(),
        socialLinks: {
          youtube: profile.youtube.trim(),
          tiktok: profile.tiktok.trim(),
          instagram: profile.instagram.trim(),
          x: profile.x.trim(),
          discord: profile.discord.trim(),
          website: profile.website.trim(),
        },
      })
      setUser(result.user)
      toast.success('Public profile updated.')
      await queryClient.invalidateQueries({ queryKey: ['creator-settings'] })
    } catch (caught) {
      setProfileError(errorMessage(caught))
    } finally {
      setSavingProfile(false)
    }
  }

  const toggleDonationPage = async (enabled: boolean) => {
    try {
      await api.patch('/creator/donation-page', { enabled })
      toast.success(enabled ? 'Donation page enabled.' : 'Donation page paused.')
      await queryClient.invalidateQueries({ queryKey: ['creator-settings'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    }
  }

  const saveSettings = async (partial: Partial<CreatorSettings>) => {
    setSettingsError(null)
    const merged = settings ? { ...settings, ...partial } : null
    if (!merged) return
    if (merged.donationMin > merged.donationMax) {
      setSettingsError('The minimum donation cannot be higher than the maximum.')
      return
    }
    if (merged.donationMin < 1000 || merged.donationMax > 100_000_000) {
      setSettingsError('The donation range must stay between Rp1,000 and Rp100,000,000.')
      return
    }
    if (merged.donationPresets.some((p) => p < merged.donationMin || p > merged.donationMax)) {
      setSettingsError('All preset amounts must be between your minimum and maximum donation.')
      return
    }
    if (merged.mediaMinDonation < 1000) {
      setSettingsError('The media minimum donation must be at least Rp1,000.')
      return
    }
    if (merged.mediaMaxItems < 1 || merged.mediaMaxItems > 50) {
      setSettingsError('Maximum media queue items must be between 1 and 50.')
      return
    }
    if (merged.mediaUploadMaxMb < 1 || merged.mediaUploadMaxMb > 50) {
      setSettingsError('Uploads per file must be between 1 MB and 50 MB.')
      return
    }
    setSavingSettings(true)
    try {
      await api.patch('/creator/settings', {
        donationMin: merged.donationMin,
        donationMax: merged.donationMax,
        donationPresets: merged.donationPresets,
        donationMessageLimit: merged.donationMessageLimit,
        anonymousAllowed: merged.anonymousAllowed,
        mediaMinDonation: merged.mediaMinDonation,
        mediaMaxDurationSec: merged.mediaMaxDurationSec,
        mediaMaxItems: merged.mediaMaxItems,
        mediaAutoApprove: merged.mediaAutoApprove,
        alertDurationRules: merged.alertDurationRules || [],
        mediaDurationRules: merged.mediaDurationRules || [],
        mediaDurationStepAmount: merged.mediaDurationStepAmount ?? 25000,
        mediaDurationStepSec: merged.mediaDurationStepSec ?? 10,
        imageUploadAllowed: merged.imageUploadAllowed,
        videoUploadAllowed: merged.videoUploadAllowed,
        mediaLinkAllowed: merged.mediaLinkAllowed,
        mediaUploadMaxMb: merged.mediaUploadMaxMb,
        enabledProviders: merged.enabledProviders ?? [],
        alertDurationSec: merged.alertDurationSec,
        accentColor: merged.accentColor,
        timezone: merged.timezone,
        notifyEmail: merged.notifyEmail,
        notifyDonations: merged.notifyDonations,
        notifyPayouts: merged.notifyPayouts,
      })
      toast.success('Settings saved.')
      await queryClient.invalidateQueries({ queryKey: ['creator-settings'] })
      await queryClient.invalidateQueries({ queryKey: ['settings'] })
      await queryClient.invalidateQueries({ queryKey: ['overlays'] })
    } catch (caught) {
      setSettingsError(errorMessage(caught))
    } finally {
      setSavingSettings(false)
    }
  }

  const patchSettings = (partial: Partial<CreatorSettings>) => {
    if (!settings) return
    setSettings({ ...settings, ...partial })
  }

  const toggleProvider = (provider: 'YOUTUBE' | 'TIKTOK') => {
    if (!settings) return
    const current = settings.enabledProviders ?? []
    patchSettings({
      enabledProviders: current.includes(provider) ? current.filter((item) => item !== provider) : [...current, provider],
    })
  }

  const publicPreviewUrl = data?.publicUrl || `${window.location.origin}/@${profile.username || 'username'}`

  return (
    <div>
      <PageHeader
        eyebrow="Account"
        title="Creator settings"
        description="Manage your public profile, donation limits, media permissions, overlay appearance, and notifications."
        actions={
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <Settings2 className="h-3.5 w-3.5" />
            Reload
          </Button>
        }
      />

      {error ? (
        <div className="surface mb-4 p-4 text-xs text-muted">
          Could not load settings: {error instanceof Error ? error.message : 'Please try again.'}
        </div>
      ) : null}

      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-5"
        options={[
          { value: 'profile', label: 'Profile & page' },
          { value: 'donation', label: 'Donations' },
          { value: 'media', label: 'Media & overlays' },
          { value: 'notifications', label: 'Notifications' },
        ]}
      />

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-52 w-full rounded-2xl" />
          ))}
        </div>
      ) : null}

      {!isLoading && tab === 'profile' ? (
        <div className="grid gap-4 xl:grid-cols-[1.4fr_.8fr]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-muted" /> Public profile
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {profileError ? <Alert tone="danger">{profileError}</Alert> : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Account name" required>
                  <Input value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} maxLength={120} />
                </Field>
                <Field label="Display name" required hint="Shown on your donation page and overlays.">
                  <Input value={profile.displayName} onChange={(event) => setProfile({ ...profile, displayName: event.target.value })} maxLength={120} />
                </Field>
                <Field label="Username" required hint={`Public URL: ${publicPreviewUrl}`}>
                  <Input
                    value={profile.username}
                    onChange={(event) => setProfile({ ...profile, username: event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
                    maxLength={30}
                  />
                </Field>
                <Field label="Category">
                  <Select value={profile.category} onChange={(event) => setProfile({ ...profile, category: event.target.value })}>
                    <option value="">Choose a category</option>
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="Bio">
                <Textarea
                  value={profile.bio}
                  onChange={(event) => setProfile({ ...profile, bio: event.target.value })}
                  maxLength={500}
                  placeholder="Tell viewers about your community and the content you make…"
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Avatar" hint="Use an image URL or upload from your device.">
                  <div className="space-y-2">
                    <Input value={profile.avatarUrl} onChange={(event) => setProfile({ ...profile, avatarUrl: event.target.value })} placeholder="https://..." />
                    <div className="flex items-center gap-2">
                      <label className={cn(buttonClasses('outline','sm'), 'cursor-pointer')}>
                        <UploadCloud className="h-3.5 w-3.5" />
                        {avatarUploading ? 'Uploading...' : 'Upload image'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={avatarUploading}
                          onChange={async (e) => {
                            const file = e.target.files?.[0]
                            e.target.value = ''
                            if (!file) return
                            setAvatarUploading(true)
                            try {
                              const uploaded = await uploadProfileImage(file)
                              setProfile((p) => ({ ...p, avatarUrl: uploaded.url }))
                              toast.success('Avatar uploaded.')
                            } catch (err) {
                              toast.error(errorMessage(err))
                            } finally {
                              setAvatarUploading(false)
                            }
                          }}
                        />
                      </label>
                      {profile.avatarUrl ? <img src={profile.avatarUrl} alt="Avatar preview" loading="lazy" decoding="async" className="h-9 w-9 rounded-xl border border-white/[0.08] object-cover" /> : null}
                    </div>
                  </div>
                </Field>
                <Field label="Banner" hint="Use an image URL or upload from your device.">
                  <div className="space-y-2">
                    <Input value={profile.bannerUrl} onChange={(event) => setProfile({ ...profile, bannerUrl: event.target.value })} placeholder="https://..." />
                    <div className="flex items-center gap-2">
                      <label className={cn(buttonClasses('outline','sm'), 'cursor-pointer')}>
                        <UploadCloud className="h-3.5 w-3.5" />
                        {bannerUploading ? 'Uploading...' : 'Upload image'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={bannerUploading}
                          onChange={async (e) => {
                            const file = e.target.files?.[0]
                            e.target.value = ''
                            if (!file) return
                            setBannerUploading(true)
                            try {
                              const uploaded = await uploadProfileImage(file)
                              setProfile((p) => ({ ...p, bannerUrl: uploaded.url }))
                              toast.success('Banner uploaded.')
                            } catch (err) {
                              toast.error(errorMessage(err))
                            } finally {
                              setBannerUploading(false)
                            }
                          }}
                        />
                      </label>
                      {profile.bannerUrl ? <img src={profile.bannerUrl} alt="Banner preview" loading="lazy" decoding="async" className="h-9 w-16 rounded-xl border border-white/[0.08] object-cover" /> : null}
                    </div>
                  </div>
                </Field>
              </div>
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink/90">
                  <Link2 className="h-3.5 w-3.5" /> Social links
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['youtube', 'YouTube'],
                      ['tiktok', 'TikTok'],
                      ['instagram', 'Instagram'],
                      ['x', 'X / Twitter'],
                      ['discord', 'Discord'],
                      ['website', 'Website'],
                    ] as const
                  ).map(([key, label]) => (
                    <Field key={key} label={label}>
                      <Input
                        value={profile[key]}
                        onChange={(event) => setProfile({ ...profile, [key]: event.target.value })}
                        placeholder={key === 'website' ? 'https://…' : `@${key}`}
                      />
                    </Field>
                  ))}
                </div>
              </div>
              <div className="flex justify-end">
                <Button size="sm" loading={savingProfile} onClick={() => void saveProfile()} leftIcon={<Save className="h-3.5 w-3.5" />}>
                  Save profile
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Globe2 className="h-4 w-4 text-muted" /> Donation page
                </CardTitle>
                <Badge tone={data?.profile.donationPageEnabled ? 'success' : 'danger'}>
                  {data?.profile.donationPageEnabled ? 'Live' : 'Paused'}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3 pt-3">
                <div className="space-y-1 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <div className="flex items-center gap-3">
                    <Avatar src={data?.profile.avatarUrl} name={data?.profile.displayName} size={44} />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink">{data?.profile.displayName}</p>
                      <p className="truncate text-xs text-muted">@{data?.profile.username}</p>
                    </div>
                  </div>
                  <p className="break-all pt-2 font-mono text-xs text-muted">{publicPreviewUrl}</p>
                </div>
                {data?.publicUrl ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => window.open(data.publicUrl, '_blank', 'noopener')}
                    leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
                  >
                    Open creator page
                  </Button>
                ) : null}
                <Switch
                  checked={data?.profile.donationPageEnabled ?? true}
                  onChange={(value) => void toggleDonationPage(value)}
                  label="Accept donations on my page"
                  description="When paused, the creator page hides the donation form."
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-mint" /> Account & security
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-2">
                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between border-b border-white/[0.055] py-2">
                    <span className="text-muted">Email</span>
                    <span className="font-medium text-ink">{currentUser?.email}</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/[0.055] py-2">
                    <span className="text-muted">Email status</span>
                    <span className={currentUser?.emailVerifiedAt ? 'text-mint' : 'text-amber-300'}>
                      {currentUser?.emailVerifiedAt ? 'Verified' : 'Not verified'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-white/[0.055] py-2">
                    <span className="text-muted">Role</span>
                    <span className="text-ink">{currentUser?.role}</span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-muted">Creator ID</span>
                    <span className="truncate font-mono text-xs text-muted">{currentUser?.creator?.id}</span>
                  </div>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  To change your password, use the reset flow from the sign-in page. Old sessions can be revoked by signing out
                  on other devices.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {!isLoading && tab === 'donation' && settings ? (
        <div className="grid gap-4 xl:grid-cols-[1.3fr_.8fr]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Coins className="h-4 w-4 text-muted" /> Donation limits
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {settingsError ? <Alert tone="danger">{settingsError}</Alert> : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Minimum donation (IDR)" required>
                  <Input
                    type="number"
                    min={1000}
                    step={1000}
                    value={settings.donationMin}
                    onChange={(event) => patchSettings({ donationMin: Number(event.target.value) })}
                  />
                </Field>
                <Field label="Maximum donation (IDR)" required>
                  <Input
                    type="number"
                    min={1000}
                    step={10000}
                    value={settings.donationMax}
                    onChange={(event) => patchSettings({ donationMax: Number(event.target.value) })}
                  />
                </Field>
                <Field label="Preset amounts (IDR)" hint="Quick-donation buttons shown to supporters. Comma-separated, e.g. 25000,50000,100000.">
                  <div className="space-y-2">
                    <Input
                      type="text"
                      value={settings.donationPresets.join(', ')}
                      onChange={(event) => {
                        const raw = event.target.value
                        const parsed = raw.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0)
                        patchSettings({ donationPresets: parsed })
                      }}
                      placeholder="25000, 50000, 100000"
                    />
                    <p className="text-xs text-muted">
                      Presets must be between your minimum ({formatIdr(settings.donationMin)}) and maximum ({formatIdr(settings.donationMax)}) donation.
                    </p>
                  </div>
                </Field>
                <Field label="Message character limit" required hint="20–500 characters.">
                  <Input
                    type="number"
                    min={20}
                    max={500}
                    value={settings.donationMessageLimit}
                    onChange={(event) => patchSettings({ donationMessageLimit: Math.max(20, Math.min(500, Number(event.target.value) || 20)) })}
                  />
                </Field>
                <Field label="Display currency">
                  <Select value={settings.currency} onChange={(event) => patchSettings({ currency: event.target.value as CurrencyCode })}>
                    {Object.entries(CURRENCIES).map(([code, info]) => (
                      <option key={code} value={code}>
                        {code} ({info.symbol})
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <Switch
                  checked={settings.anonymousAllowed}
                  onChange={(value) => patchSettings({ anonymousAllowed: value })}
                  label="Allow anonymous donations"
                  description="Supporters can hide their name from your creator page and overlays."
                />
              </div>
              <Alert tone="info">
                QRIS always settles in IDR. Other currencies are display estimates only and are converted using the valid rate
                shown at checkout.
              </Alert>
              <div className="space-y-4">
                <Field label="Alert Duration Rules" hint="Set duration (seconds) based on donation amount (IDR). Rules are matched from highest to lowest threshold. Example: min 10000 → 5s, min 25000 → 10s.">
                  <div className="space-y-2">
                    {(settings.alertDurationRules || []).map((rule: any, index: number) => (
                      <div key={index} className="flex gap-2">
                        <Input
                          type="number"
                          value={rule.minAmountIdr}
                          onChange={(e) => {
                            const rules = [...settings.alertDurationRules];
                            rules[index].minAmountIdr = Number(e.target.value);
                            patchSettings({ alertDurationRules: rules });
                          }}
                          placeholder="Amount (e.g. 10000)"
                          className="min-w-0 flex-1"
                        />
                        <Input
                          type="number"
                          value={rule.durationSec}
                          onChange={(e) => {
                            const rules = [...settings.alertDurationRules];
                            rules[index].durationSec = Number(e.target.value);
                            patchSettings({ alertDurationRules: rules });
                          }}
                          placeholder="Seconds (e.g. 5)"
                          className="min-w-0 flex-1"
                        />
                        <Button variant="ghost" size="icon" aria-label="Remove rule" onClick={() => {
                            const rules = settings.alertDurationRules.filter((_: any, i: number) => i !== index);
                            patchSettings({ alertDurationRules: rules });
                        }}><X className="h-4 w-4 text-coral" /></Button>
                      </div>
                    ))}
                    <Button variant="outline" size="sm" onClick={() => patchSettings({ alertDurationRules: [...(settings.alertDurationRules || []), { minAmountIdr: 0, durationSec: 5 }] })}>Add Rule</Button>
                  </div>
                </Field>
                <Field label="Media & Song Duration Rules" hint="How long a shared media / Spotify song plays, based on donation amount (IDR). Rules matched from highest threshold. Example: min 10000 → 10s, min 25000 → 30s.">
                  <div className="space-y-2">
                    {(settings.mediaDurationRules || []).map((rule: any, index: number) => (
                      <div key={index} className="flex gap-2">
                        <Input
                          type="number"
                          value={rule.minAmountIdr}
                          onChange={(e) => {
                            const rules = [...(settings.mediaDurationRules || [])];
                            rules[index] = { ...rules[index], minAmountIdr: Number(e.target.value) };
                            patchSettings({ mediaDurationRules: rules });
                          }}
                          placeholder="Min amount (e.g. 10000)"
                          className="min-w-0 flex-1"
                        />
                        <Input
                          type="number"
                          value={rule.durationSec}
                          onChange={(e) => {
                            const rules = [...(settings.mediaDurationRules || [])];
                            rules[index] = { ...rules[index], durationSec: Number(e.target.value) };
                            patchSettings({ mediaDurationRules: rules });
                          }}
                          placeholder="Play seconds (e.g. 10)"
                          className="min-w-0 flex-1"
                        />
                        <Button variant="ghost" size="icon" aria-label="Remove rule" onClick={() => {
                          const rules = (settings.mediaDurationRules || []).filter((_: any, i: number) => i !== index);
                          patchSettings({ mediaDurationRules: rules });
                        }}><X className="h-4 w-4 text-coral" /></Button>
                      </div>
                    ))}
                    <Button variant="outline" size="sm" onClick={() => patchSettings({ mediaDurationRules: [...(settings.mediaDurationRules || []), { minAmountIdr: 10000, durationSec: 10 }] })}>Add Rule</Button>
                  </div>
                </Field>
                <div className="grid gap-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 sm:grid-cols-2">
                  <Field label="Duration per multiple (IDR)" hint="Example: every 25,000 donation adds duration.">
                    <Input
                      type="number"
                      min={0}
                      step={5000}
                      value={settings.mediaDurationStepAmount}
                      onChange={(e) => patchSettings({ mediaDurationStepAmount: Number(e.target.value) })}
                      placeholder="25000"
                    />
                  </Field>
                  <Field label="Seconds per multiple" hint="Example: adds 10 seconds for every multiple above.">
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      value={settings.mediaDurationStepSec}
                      onChange={(e) => patchSettings({ mediaDurationStepSec: Number(e.target.value) })}
                      placeholder="10"
                    />
                  </Field>
                </div>
              </div>

              <div className="flex justify-end">
                <Button size="sm" loading={savingSettings} onClick={() => void saveSettings({})} leftIcon={<Save className="h-3.5 w-3.5" />}>
                  Save donation limits
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-muted" /> Platform info
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              <div className="space-y-1">
                <Row label="Platform fee" value={`${settings.platformFeePercent}%`} />
                <Row label="Gateway fee" value="0.7% (QRIS)" />
                <Row label="Auto settlement" value={`${settings.autoSettleMinutes} minutes`} />
                <Row label="Timezone" value={settings.timezone} />
                <Row label="Minimum withdrawal" value="Rp50,000" />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Fees and settlement timing are managed by the platform. Contact an administrator if something does not match.
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!isLoading && tab === 'media' && settings ? (
        <div className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[1.3fr_.8fr]">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UploadCloud className="h-4 w-4 text-muted" /> Media attachments
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                {settingsError ? <Alert tone="danger">{settingsError}</Alert> : null}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Media minimum donation (IDR)" required hint="Applies to links and uploads.">
                    <Input
                      type="number"
                      min={1000}
                      step={1000}
                      value={settings.mediaMinDonation}
                      onChange={(event) => patchSettings({ mediaMinDonation: Number(event.target.value) })}
                    />
                  </Field>
                  <Field label="Minimum song/music request (IDR)" hint="Applies to Spotify links and audio uploads. 0 means no extra minimum.">
                    <Input
                      type="number"
                      min={0}
                      step={1000}
                      value={settings.musicMinDonation}
                      onChange={(event) => patchSettings({ musicMinDonation: Number(event.target.value) })}
                    />
                  </Field>
                  <Field label="Maximum video length (seconds)" required hint="15–3600 seconds.">
                    <Input
                      type="number"
                      min={15}
                      max={3600}
                      value={settings.mediaMaxDurationSec}
                      onChange={(event) =>
                        patchSettings({ mediaMaxDurationSec: Math.min(3600, Math.max(15, Number(event.target.value) || 15)) })
                      }
                    />
                  </Field>
                  <Field label="Max upload size per file (MB)" required hint="1–50 MB. Also enforced by the server.">
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      value={settings.mediaUploadMaxMb}
                      onChange={(event) =>
                        patchSettings({ mediaUploadMaxMb: Math.min(50, Math.max(1, Number(event.target.value) || 1)) })
                      }
                    />
                  </Field>
                  <Field label="Maximum media queue items" hint="Max supporter media shown at once on your overlay.">
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      value={settings.mediaMaxItems}
                      onChange={(event) => patchSettings({ mediaMaxItems: Math.min(50, Math.max(1, Number(event.target.value) || 1)) })}
                    />
                  </Field>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-ink/90">What supporters can attach</p>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <Switch
                      checked={settings.imageUploadAllowed}
                      onChange={(value) => patchSettings({ imageUploadAllowed: value })}
                      label="Image uploads"
                      description="JPG, PNG, and WEBP files from a supporter’s device."
                    />
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <Switch
                      checked={settings.videoUploadAllowed}
                      onChange={(value) => patchSettings({ videoUploadAllowed: value })}
                      label="Video uploads"
                      description="MP4 and WEBM clips up to the size limit above."
                    />
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <Switch
                      checked={settings.mediaLinkAllowed}
                      onChange={(value) => patchSettings({ mediaLinkAllowed: value })}
                      label="Media links"
                      description="YouTube, YouTube Shorts, and TikTok links."
                    />
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold text-ink/90">Allowed link platforms</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(['YOUTUBE', 'TIKTOK'] as const).map((provider) => {
                      const checked = (settings.enabledProviders ?? []).includes(provider)
                      return (
                        <button
                          key={provider}
                          type="button"
                          onClick={() => toggleProvider(provider)}
                          disabled={!settings.mediaLinkAllowed}
                          className={cn(
                            'flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-colors disabled:opacity-50',
                            checked ? 'border-white/50 bg-white/[0.08]' : 'border-white/[0.07] bg-white/[0.02]',
                          )}
                        >
                          <div>
                            <p className="text-xs font-semibold text-ink">{provider === 'YOUTUBE' ? 'YouTube' : 'TikTok'}</p>
                            <p className="text-xs text-muted">
                              {provider === 'YOUTUBE' ? 'Metadata and duration fetched automatically' : 'Public link, manual moderation'}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'flex h-4 w-4 items-center justify-center rounded border',
                              checked ? 'border-[#F4F4F2] bg-[#F4F4F2] text-[#0B0B0B]' : 'border-white/20',
                            )}
                          >
                            {checked ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-xs text-muted">
                  <ImageIcon className="h-3.5 w-3.5" />
                  <Film className="h-3.5 w-3.5" />
                  <Link2 className="h-3.5 w-3.5" />
                  Files are validated by MIME type, file signature, and size on the server before storage.
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Palette className="h-4 w-4 text-muted" /> Overlay appearance
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-3">
                <Field label="Accent color" hint="Used by alerts and overlays.">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.accentColor}
                      onChange={(event) => patchSettings({ accentColor: event.target.value })}
                      className="h-9 w-12 cursor-pointer rounded-lg border border-white/[0.09] bg-transparent"
                      aria-label="Choose accent color"
                    />
                    <Input
                      value={settings.accentColor}
                      onChange={(event) => patchSettings({ accentColor: event.target.value })}
                      className="h-9 w-32 font-mono text-xs"
                    />
                  </div>
                </Field>
                <Field label="Alert duration (seconds)" hint="2–30 seconds.">
                  <Input
                    type="number"
                    min={2}
                    max={30}
                    value={settings.alertDurationSec}
                    onChange={(event) =>
                      patchSettings({ alertDurationSec: Math.min(30, Math.max(2, Number(event.target.value) || 2)) })
                    }
                  />
                </Field>
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <p className="text-xs font-semibold text-ink">Accent preview</p>
                  <div
                    className="mt-2 rounded-lg px-3 py-2 text-xs font-bold text-[#0B0B0B]"
                    style={{ background: settings.accentColor }}
                  >
                    {data?.profile.displayName ?? 'Creator'} received a donation!
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="space-y-4">
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <Switch
                  checked={settings.mediaAutoApprove}
                  onChange={(value) => patchSettings({ mediaAutoApprove: value })}
                  label="Auto-approve media"
                  description="When enabled, eligible media enters the queue without manual moderation."
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs leading-relaxed text-muted">
                  Moderation still applies to rejected content. You can review every submission in Media share.
                </p>
                <Button size="sm" loading={savingSettings} onClick={() => void saveSettings({})} leftIcon={<Save className="h-3.5 w-3.5" />}>
                  Save media & overlay settings
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!isLoading && tab === 'notifications' && settings ? (
        <div className="grid gap-4 xl:grid-cols-[1.2fr_.8fr]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-muted" /> Notification preferences
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {settingsError ? <Alert tone="danger">{settingsError}</Alert> : null}
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <Switch
                  checked={settings.notifyEmail}
                  onChange={(value) => patchSettings({ notifyEmail: value })}
                  label="Email notifications"
                  description="Send summaries and important updates to your account email."
                />
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <Switch
                  checked={settings.notifyDonations}
                  onChange={(value) => patchSettings({ notifyDonations: value })}
                  label="New donations"
                  description="Notify me whenever a donation is paid."
                />
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <Switch
                  checked={settings.notifyPayouts}
                  onChange={(value) => patchSettings({ notifyPayouts: value })}
                  label="Payout status"
                  description="Updates when a withdrawal is reviewed or transferred."
                />
              </div>
              <div className="flex justify-end">
                <Button size="sm" loading={savingSettings} onClick={() => void saveSettings({})} leftIcon={<Save className="h-3.5 w-3.5" />}>
                  Save notifications
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe2 className="h-4 w-4 text-muted" /> Timezone
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-3">
              <Field label="Timezone" hint="Used for stream recaps and date display.">
                <Select value={settings.timezone} onChange={(event) => patchSettings({ timezone: event.target.value })}>
                  {timezones.map((timezone) => (
                    <option key={timezone} value={timezone}>
                      {timezone}
                    </option>
                  ))}
                </Select>
              </Field>
              <p className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs leading-relaxed text-muted">
                In-app notifications are always on and realtime. These preferences only control email and which categories are
                delivered.
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!isLoading && !settings ? (
        <Alert tone="warning">Creator settings were not found. Reload the page or contact an administrator.</Alert>
      ) : null}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/[0.055] py-2 text-xs last:border-0">
      <span className="text-muted">{label}</span>
      <span className="font-semibold text-ink">{value}</span>
    </div>
  )
}
