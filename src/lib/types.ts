export type CurrencyCode = 'IDR' | 'USD' | 'MYR' | 'SGD' | 'EUR' | 'GBP' | 'JPY'

export type AuthUser = {
  id: string
  name: string
  email: string
  role: 'ADMIN' | 'USER'
  avatarUrl: string | null
  emailVerifiedAt: string | null
  createdAt: string
  creator: {
    id: string
    username: string
    displayName: string
    avatarUrl: string | null
    bannerUrl: string | null
    bio: string | null
    category: string | null
    isVerified: boolean
  } | null
}

export type CreatorPublic = {
  id: string
  username: string
  displayName: string
  bio: string | null
  category: string | null
  avatarUrl: string | null
  bannerUrl: string | null
  socialLinks: Record<string, string>
  isVerified: boolean
  isFeatured: boolean
  donationPageEnabled: boolean
  joinedAt: string
}

export type SupporterSummary = {
  id: string
  displayName: string
  isAnonymous?: boolean
  totalAmount: number
  donationCount: number
  level: { name: string; color: string; icon?: string | null } | null
}

export type DonationSummary = {
  id: string
  reference: string
  donorName: string
  isAnonymous: boolean
  amountIdr: number
  originalAmount: number
  originalCurrency: CurrencyCode
  exchangeRate: number
  message: string | null
  status: string
  paidAt: string | null
  createdAt: string
  supporterId: string | null
  supporterLevel: string | null
  supporterLevelColor: string | null
  media: { id: string; status: string; provider: string; kind?: string; title: string | null; thumbnailUrl?: string | null; url?: string } | null
  donorSocials?: { youtube?: string; tiktok?: string } | null
}

export type GoalMilestone = {
  id: string
  percentage: number
  title: string
  description?: string | null
  isReached: boolean
  reachedAt?: string | null
}

export type Goal = {
  id: string
  title: string
  description: string | null
  imageUrl: string | null
  targetAmount: number
  currentAmount: number
  startDate: string | null
  endDate: string | null
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED'
  isActive: boolean
  donationCount?: number
  progress?: number
  milestones: GoalMilestone[]
}

export type Achievement = {
  id: string
  slug?: string
  name: string
  description: string
  icon: string
  color: string
  criteria?: string
  threshold: number
  isSystem?: boolean
  isActive?: boolean
  unlockCount: number
  recentUnlockers?: Array<{ name: string; unlockedAt?: string; level?: string | null }>
  imageUrl?: string
}

export type RateQuote = {
  currency: CurrencyCode
  rate: number
  source: string
  fetchedAt: string
  fallback: boolean
}

export type PublicCreatorData = {
  creator: CreatorPublic & {
    settings: {
      currency: CurrencyCode
      donationMin: number
      donationMax: number
      donationPresets: number[]
      donationMessageLimit: number
      anonymousAllowed: boolean
      mediaMinDonation: number
      musicMinDonation: number
      alertMinDonation: number
      alertDurationSec: number
      alertDurationRules: Array<{ minAmountIdr: number; durationSec: number }>
      mediaMinDurationSec: number
      mediaMaxDurationSec: number
      mediaMaxItems: number
      mediaAutoApprove: boolean
      mediaUploadAllowed?: boolean
      imageUploadAllowed: boolean
      videoUploadAllowed: boolean
      mediaLinkAllowed: boolean
      mediaUploadMaxMb: number
      enabledProviders: string[]
      accentColor: string
    }
  }
  stats: { totalRaised: number; donationCount: number; supporterCount: number }
  goals: Goal[]
  recentDonations: DonationSummary[]
  topSupporters: SupporterSummary[]
  achievements: Achievement[]
  poll: {
    id: string
    question: string
    minDonation: number
    endsAt: string | null
    totalVotes: number
    options: Array<{ id: string; label: string; votes: number }>
  } | null
  challenge: {
    id: string
    title: string
    description: string | null
    currentAmount: number
    targetAmount: number
    rewardDescription: string | null
    endsAt: string
  } | null
}

export type DashboardData = {
  period: { from: string; to: string; label: string; period: string }
  stats: {
    totalDonations: number
    totalTransactions: number
    todayDonations: number
    todayCount: number
    monthDonations: number
    monthCount: number
    rangeDonations: number
    rangeCount: number
    previousRangeDonations: number
    changePercent: number
    supporterCount: number
    newSupporters: number
    averageDonation: number
  }
  income: { currency: string; series: Array<{ date: string; amount: number; donations: number }> }
  recentDonations: DonationSummary[]
  topSupporters: SupporterSummary[]
  goals: Goal[]
  media: {
    pending: number
    approved: number
    played: number
    rejected: number
    queue: Array<{ id: string; status: string; position: number; media: { id: string; title: string | null; thumbnailUrl: string | null; provider: string; status: string } }>
  }
  achievements: {
    totalUnlocked: number
    showcase: Array<{ id: string; name: string; icon: string; color: string; unlockCount: number; threshold: number }>
  }
  overlay: { online: boolean; lastSeenAt: string | null; tokenCount: number }
  payout: {
    pendingRequests: number
    latest: { id: string; amount: number; status: string; requestedAt: string } | null
    availableBalance: number
    pendingBalance: number
    reservedBalance: number
  }
  notifications: Array<NotificationItem>
  unreadNotifications: number
  wallet: { pendingBalance: number; availableBalance: number; reservedBalance: number; totalEarned: number; totalWithdrawn: number } | null
}

export type NotificationItem = {
  id: string
  type: string
  title: string
  body: string
  data: Record<string, unknown> | null
  readAt: string | null
  createdAt: string
}

export type MediaRequestItem = {
  id: string
  provider: string
  kind: 'LINK' | 'IMAGE' | 'VIDEO'
  url: string
  publicId?: string | null
  mimeType?: string | null
  sizeBytes?: number | null
  videoId: string | null
  title: string | null
  thumbnailUrl: string | null
  durationSec: number | null
  message: string | null
  donationAmount: number
  donationReference: string | null
  priority: number
  status: string
  rejectionReason: string | null
  createdAt: string
  supporter: { name: string } | null
  isSuspicious: boolean
  suspicionReason: string | null
}

export type QueueItem = {
  id: string
  status: string
  position: number
  media: {
    id: string
    provider: string
    kind: 'LINK' | 'IMAGE' | 'VIDEO'
    url: string
    videoId: string | null
    title: string | null
    thumbnailUrl: string | null
    durationSec: number | null
    message: string | null
    donationAmount: number
    priority: number
    mimeType?: string | null
    embedUrl: string
  }
}

export type WalletData = {
  wallet: {
    pendingBalance: number
    availableBalance: number
    reservedBalance: number
    totalEarned: number
    totalWithdrawn: number
  } | null
  transactions: Array<{
    id: string
    type: string
    status: string
    amount: number
    balanceAfter: number
    reference: string
    description: string
    createdAt: string
    donation: { reference: string; donorName: string } | null
  }>
  payoutAccounts: Array<{
    id: string
    type: 'BANK' | 'EWALLET'
    provider: string
    accountNumber: string
    maskedNumber: string
    accountName: string
    isVerified: boolean
    isDefault: boolean
    createdAt: string
  }>
  payouts: Array<{
    id: string
    amount: number
    fee: number
    netAmount: number
    status: string
    note: string | null
    rejectionReason: string | null
    providerRef: string | null
    requestedAt: string
    reviewedAt: string | null
    completedAt: string | null
    reviewedBy: string | null
    account: { provider: string; maskedNumber: string; accountName: string }
  }>
  minimumPayout: number
  disclaimer: string
}

export type OverlayData = {
  type: string
  config: {
    name: string
    theme: Record<string, unknown>
    colors: Record<string, unknown>
    font: string
    animation: string
    sound: string | null
    durationSec: number
    width: number
    height: number
    alignment: string
    isEnabled: boolean
  }
  creator: { username: string; displayName: string; avatarUrl: string | null; accentColor: string }
  rules?: {
    alertMinDonation: number
    alertDurationSec: number
    alertDurationRules: Array<{ minAmountIdr: number; durationSec: number }>
    mediaMinDurationSec: number
    mediaMaxDurationSec: number
    mediaDurationRules: Array<{ minAmountIdr: number; durationSec: number }>
    mediaDurationStepAmount: number
    mediaDurationStepSec: number
    mediaMaxItems: number
  }
  goals: Goal[]
  recentDonations: DonationSummary[]
  alertDonations?: DonationSummary[]
  topSupporters: Array<SupporterSummary & { rank: number }>
  achievements: Array<{ name: string; description: string; icon: string; color: string; supporter: string; unlockedAt: string }>
  challenge: {
    id: string
    title: string
    description: string | null
    currentAmount: number
    targetAmount: number
    rewardDescription: string | null
    endsAt: string
  } | null
  queue: QueueItem[]
  playlist: {
    shuffle: boolean
    autoNext: boolean
    items: Array<{
      id: string
      position: number
      media: { title: string | null; thumbnailUrl: string | null; provider: string; url?: string; embedUrl?: string | null } | null
    }>
  } | null
  nowPlaying?: { isPlaying: boolean; track: { title: string | null; artist: string | null; albumArt?: string | null; url?: string | null; progressMs?: number | null; durationMs?: number | null } | null } | null
  urls: { donationPage: string; overlayBase: string }
}
