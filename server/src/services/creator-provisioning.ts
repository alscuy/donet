import type { Prisma, PrismaClient } from '@prisma/client'
import { randomToken } from '../lib/crypto'
import { ACHIEVEMENT_TEMPLATES } from './achievements'

type Db = Prisma.TransactionClient | PrismaClient

const OVERLAY_DEFAULTS: Array<{
  type:
    | 'DONATION_ALERT'
    | 'GOAL'
    | 'MEDIA'
    | 'PLAYLIST'
    | 'TOP_SUPPORTER'
    | 'RECENT_DONOR'
    | 'ACHIEVEMENT'
    | 'CHALLENGE'
    | 'LEADERBOARD'
  name: string
  width: number
  height: number
  durationSec: number
}> = [
  { type: 'DONATION_ALERT', name: 'Donation Alert', width: 900, height: 320, durationSec: 8 },
  { type: 'GOAL', name: 'Goal Progress', width: 720, height: 200, durationSec: 0 },
  { type: 'MEDIA', name: 'Media Player', width: 960, height: 540, durationSec: 0 },
  { type: 'PLAYLIST', name: 'Playlist Queue', width: 520, height: 400, durationSec: 0 },
  { type: 'TOP_SUPPORTER', name: 'Top Supporters', width: 520, height: 480, durationSec: 0 },
  { type: 'RECENT_DONOR', name: 'Recent Donors', width: 520, height: 300, durationSec: 0 },
  { type: 'ACHIEVEMENT', name: 'Achievement Alert', width: 900, height: 300, durationSec: 8 },
  { type: 'CHALLENGE', name: 'Community Challenge', width: 720, height: 220, durationSec: 0 },
  { type: 'LEADERBOARD', name: 'Donation Leaderboard', width: 560, height: 520, durationSec: 0 },
]

export async function provisionCreator(
  db: Db,
  input: { userId: string; username: string; displayName: string; name: string },
  options: { withOverlays?: boolean; withAchievements?: boolean } = {},
) {
  const creator = await db.creatorProfile.create({
    data: {
      userId: input.userId,
      username: input.username,
      displayName: input.displayName,
      bio: 'Dukunganmu membuat konten terus hidup. Terima kasih sudah mampir!',
      category: 'Content Creator',
      socialLinks: {},
    },
  })
  await db.creatorSettings.create({
    data: {
      creatorId: creator.id,
      platformFeePercent: 5,
    },
  })
  await db.notificationSettings.create({ data: { userId: input.userId } })
  await db.wallet.create({ data: { creatorId: creator.id } })
  await db.playlist.create({
    data: { creatorId: creator.id, name: 'Live Queue', isDefault: true, autoNext: true },
  })
  await db.supporterLevel.createMany({
    data: [
      { creatorId: creator.id, name: 'Bronze', minAmount: 0, color: '#CD8B62', icon: 'medal', position: 1 },
      { creatorId: creator.id, name: 'Silver', minAmount: 100_000, color: '#C7D0DD', icon: 'medal', position: 2 },
      { creatorId: creator.id, name: 'Gold', minAmount: 500_000, color: '#FFD166', icon: 'crown', position: 3 },
      { creatorId: creator.id, name: 'Platinum', minAmount: 2_500_000, color: '#F4F4F2', icon: 'gem', position: 4 },
    ],
  })
  if (options.withAchievements !== false) {
    await db.achievement.createMany({
      data: ACHIEVEMENT_TEMPLATES.map((template) => ({
        creatorId: creator.id,
        slug: template.slug,
        name: template.name,
        description: template.description,
        icon: template.icon,
        color: template.color,
        criteria: template.criteria,
        threshold: template.threshold,
        isSystem: true,
      })),
    })
  }
  if (options.withOverlays !== false) {
    for (const overlay of OVERLAY_DEFAULTS) {
      await db.overlayConfig.create({
        data: {
          creatorId: creator.id,
          type: overlay.type,
          name: overlay.name,
          width: overlay.width,
          height: overlay.height,
          durationSec: overlay.durationSec,
          theme: {
            accent: '#F4F4F2',
            secondary: '#63A6FF',
            background: 'rgba(17,19,24,0.88)',
            text: '#F5F6FA',
          },
          colors: { accent: '#F4F4F2', text: '#F5F5F3' },
          animation: 'slide-up',
        },
      })
      await db.overlayToken.create({
        data: {
          creatorId: creator.id,
          type: overlay.type,
          token: randomToken(24),
        },
      })
    }
  }
  return creator
}

export function creatorPreferenceData(input: {
  donationMin?: number
  donationMax?: number
  donationMessageLimit?: number
  anonymousAllowed?: boolean
  mediaMinDonation?: number
  mediaMaxDurationSec?: number
  mediaAutoApprove?: boolean
  imageUploadAllowed?: boolean
  videoUploadAllowed?: boolean
  mediaLinkAllowed?: boolean
  mediaUploadMaxMb?: number
  enabledProviders?: string[]
  accentColor?: string
  alertDurationSec?: number
  notifyEmail?: boolean
  notifyDonations?: boolean
  notifyPayouts?: boolean
}): Prisma.CreatorSettingsUpdateInput {
  return {
    ...(input.donationMin !== undefined ? { donationMin: input.donationMin } : {}),
    ...(input.donationMax !== undefined ? { donationMax: input.donationMax } : {}),
    ...(input.donationMessageLimit !== undefined ? { donationMessageLimit: input.donationMessageLimit } : {}),
    ...(input.anonymousAllowed !== undefined ? { anonymousAllowed: input.anonymousAllowed } : {}),
    ...(input.mediaMinDonation !== undefined ? { mediaMinDonation: input.mediaMinDonation } : {}),
    ...(input.mediaMaxDurationSec !== undefined ? { mediaMaxDurationSec: input.mediaMaxDurationSec } : {}),
    ...(input.mediaAutoApprove !== undefined ? { mediaAutoApprove: input.mediaAutoApprove } : {}),
    ...(input.imageUploadAllowed !== undefined ? { imageUploadAllowed: input.imageUploadAllowed } : {}),
    ...(input.videoUploadAllowed !== undefined ? { videoUploadAllowed: input.videoUploadAllowed } : {}),
    ...(input.mediaLinkAllowed !== undefined ? { mediaLinkAllowed: input.mediaLinkAllowed } : {}),
    ...(input.mediaUploadMaxMb !== undefined ? { mediaUploadMaxMb: input.mediaUploadMaxMb } : {}),
    ...(input.enabledProviders !== undefined ? { enabledProviders: input.enabledProviders } : {}),
    ...(input.accentColor !== undefined ? { accentColor: input.accentColor } : {}),
    ...(input.alertDurationSec !== undefined ? { alertDurationSec: input.alertDurationSec } : {}),
    ...(input.notifyEmail !== undefined ? { notifyEmail: input.notifyEmail } : {}),
    ...(input.notifyDonations !== undefined ? { notifyDonations: input.notifyDonations } : {}),
    ...(input.notifyPayouts !== undefined ? { notifyPayouts: input.notifyPayouts } : {}),
  }
}
