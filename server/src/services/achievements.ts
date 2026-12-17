import type { Prisma } from '@prisma/client'
import { prisma } from '../db.js'
import { num } from '../lib/serialize.js'

type Tx = Prisma.TransactionClient

export type UnlockedAchievement = {
  id: string
  name: string
  description: string
  icon: string
  color: string
}

export async function evaluateAchievements(
  tx: Tx,
  creatorId: string,
  supporterId: string,
  context: { singleDonation?: number; goalCompleted?: boolean } = {},
): Promise<UnlockedAchievement[]> {
  const supporter = await tx.supporter.findUnique({ where: { id: supporterId } })
  if (!supporter) return []
  const [achievements, unlocked, mediaCount, completedGoals] = await Promise.all([
    tx.achievement.findMany({ where: { creatorId, isActive: true } }),
    tx.userAchievement.findMany({ where: { supporterId }, select: { achievementId: true } }),
    tx.mediaRequest.count({ where: { supporterId } }),
    tx.donationGoal.count({ where: { creatorId, status: 'COMPLETED' } }),
  ])
  const unlockedIds = new Set(unlocked.map((item) => item.achievementId))
  const results: UnlockedAchievement[] = []

  for (const achievement of achievements) {
    if (unlockedIds.has(achievement.id)) continue
    const threshold = num(achievement.threshold)
    let value = 0
    switch (achievement.criteria) {
      case 'TOTAL_AMOUNT':
        value = num(supporter.totalAmount)
        break
      case 'DONATION_COUNT':
        value = supporter.donationCount
        break
      case 'SINGLE_DONATION':
        value = context.singleDonation ?? 0
        break
      case 'MEDIA_COUNT':
        value = mediaCount
        break
      case 'GOAL_COMPLETED':
        value = context.goalCompleted ? completedGoals : 0
        break
    }
    if (value >= threshold) {
      await tx.userAchievement.upsert({
        where: { achievementId_supporterId: { achievementId: achievement.id, supporterId } },
        create: {
          achievementId: achievement.id,
          supporterId,
          progress: value,
        },
        update: { progress: value },
      })
      results.push({
        id: achievement.id,
        name: achievement.name,
        description: achievement.description,
        icon: achievement.icon,
        color: achievement.color,
      })
    }
  }
  return results
}

export async function levelForAmount(creatorId: string, totalAmount: number) {
  return prisma.supporterLevel.findFirst({
    where: { creatorId, minAmount: { lte: totalAmount } },
    orderBy: { minAmount: 'desc' },
  })
}

export const ACHIEVEMENT_TEMPLATES = [
  {
    slug: 'first-support',
    name: 'First Support',
    description: 'Mengirim dukungan pertama untuk creator.',
    icon: 'heart',
    color: '#FF806E',
    criteria: 'DONATION_COUNT' as const,
    threshold: 1,
  },
  {
    slug: 'early-supporter',
    name: 'Early Supporter',
    description: 'Bergabung sebagai supporter di 100 donasi pertama.',
    icon: 'sparkles',
    color: '#63A6FF',
    criteria: 'DONATION_COUNT' as const,
    threshold: 1,
  },
  {
    slug: 'loyal-supporter',
    name: 'Loyal Supporter',
    description: 'Mendukung creator sebanyak 5 kali.',
    icon: 'repeat',
    color: '#F4F4F2',
    criteria: 'DONATION_COUNT' as const,
    threshold: 5,
  },
  {
    slug: 'big-supporter',
    name: 'Big Supporter',
    description: 'Total dukungan mencapai Rp500.000.',
    icon: 'gem',
    color: '#42D6A4',
    criteria: 'TOTAL_AMOUNT' as const,
    threshold: 500_000,
  },
  {
    slug: 'goal-breaker',
    name: 'Goal Breaker',
    description: 'Ikut serta hingga sebuah goal selesai.',
    icon: 'target',
    color: '#FF806E',
    criteria: 'GOAL_COMPLETED' as const,
    threshold: 1,
  },
  {
    slug: 'monthly-hero',
    name: 'Monthly Hero',
    description: 'Total dukungan mencapai Rp2.500.000.',
    icon: 'crown',
    color: '#FFD166',
    criteria: 'TOTAL_AMOUNT' as const,
    threshold: 2_500_000,
  },
  {
    slug: 'media-master',
    name: 'Media Master',
    description: 'Mengirim 3 media share yang disetujui.',
    icon: 'play',
    color: '#63A6FF',
    criteria: 'MEDIA_COUNT' as const,
    threshold: 3,
  },
  {
    slug: 'community-legend',
    name: 'Community Legend',
    description: 'Total dukungan mencapai Rp10.000.000.',
    icon: 'flame',
    color: '#FF806E',
    criteria: 'TOTAL_AMOUNT' as const,
    threshold: 10_000_000,
  },
]
