import type { Prisma } from '@prisma/client'

export const num = (value: Prisma.Decimal | number | string | null | undefined): number => {
  if (value === null || value === undefined) return 0
  return Number(value)
}

export function donationSummary(donation: {
  id: string
  reference: string
  donorName: string
  donorEmail?: string | null
  isAnonymous: boolean
  amountIdr: Prisma.Decimal | number
  originalAmount: Prisma.Decimal | number
  originalCurrency: string
  exchangeRate: Prisma.Decimal | number
  status: string
  paidAt?: Date | null
  createdAt: Date
  message?: { content: string } | null
  supporter?: { id: string; level?: { name: string; color: string } | null; totalAmount?: Prisma.Decimal | number } | null
  mediaRequest?: { id: string; status: string; provider: string; kind?: string; title?: string | null; thumbnailUrl?: string | null; url?: string } | null
}, options: { publicView?: boolean } = {}) {
  const anonymous = donation.isAnonymous
  return {
    id: donation.id,
    reference: donation.reference,
    donorName: anonymous && options.publicView ? 'Anonim' : donation.donorName,
    isAnonymous: anonymous,
    amountIdr: num(donation.amountIdr),
    originalAmount: num(donation.originalAmount),
    originalCurrency: donation.originalCurrency,
    exchangeRate: num(donation.exchangeRate),
    message: donation.message?.content ?? null,
    status: donation.status,
    paidAt: donation.paidAt,
    createdAt: donation.createdAt,
    supporterId: donation.supporter?.id ?? null,
    supporterLevel: donation.supporter?.level?.name ?? null,
    supporterLevelColor: donation.supporter?.level?.color ?? null,
    media: donation.mediaRequest
      ? {
          id: donation.mediaRequest.id,
          status: donation.mediaRequest.status,
          provider: donation.mediaRequest.provider,
          kind: donation.mediaRequest.kind ?? 'LINK',
          title: donation.mediaRequest.title,
          thumbnailUrl: donation.mediaRequest.thumbnailUrl ?? null,
          url: donation.mediaRequest.url ?? null,
        }
      : null,
  }
}

export function creatorPublic(creator: {
  id: string
  username: string
  displayName: string
  bio?: string | null
  category?: string | null
  avatarUrl?: string | null
  bannerUrl?: string | null
  socialLinks?: unknown
  isVerified: boolean
  isFeatured: boolean
  createdAt: Date
  donationPageEnabled?: boolean
}) {
  return {
    id: creator.id,
    username: creator.username,
    displayName: creator.displayName,
    bio: creator.bio,
    category: creator.category,
    avatarUrl: creator.avatarUrl,
    bannerUrl: creator.bannerUrl,
    socialLinks: creator.socialLinks ?? {},
    isVerified: creator.isVerified,
    isFeatured: creator.isFeatured,
    donationPageEnabled: creator.donationPageEnabled ?? true,
    joinedAt: creator.createdAt,
  }
}

export function parsePagination(query: Record<string, unknown>, maxSize = 50) {
  const page = Math.max(1, Number(query.page) || 1)
  const pageSize = Math.min(maxSize, Math.max(1, Number(query.pageSize) || 20))
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize }
}

export function jsonSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}
