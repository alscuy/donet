import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function resetData() {
  await prisma.actionUsage.deleteMany()
  await prisma.pollVote.deleteMany()
  await prisma.pollOption.deleteMany()
  await prisma.poll.deleteMany()
  await prisma.webhookDelivery.deleteMany()
  await prisma.webhookEvent.deleteMany()
  await prisma.webhookEndpoint.deleteMany()
  await prisma.mediaHistory.deleteMany()
  await prisma.mediaQueue.deleteMany()
  await prisma.playlistItem.deleteMany()
  await prisma.playlist.deleteMany()
  await prisma.mediaRequest.deleteMany()
  await prisma.userAchievement.deleteMany()
  await prisma.achievement.deleteMany()
  await prisma.goalMilestone.deleteMany()
  await prisma.donationGoal.deleteMany()
  await prisma.walletTransaction.deleteMany()
  await prisma.payout.deleteMany()
  await prisma.payoutAccount.deleteMany()
  await prisma.donationMessage.deleteMany()
  await prisma.paymentWebhook.deleteMany()
  await prisma.paymentTransaction.deleteMany()
  await prisma.donation.deleteMany()
  await prisma.notification.deleteMany()
  await prisma.notificationSettings.deleteMany()
  await prisma.report.deleteMany()
  await prisma.activityLog.deleteMany()
  await prisma.streamRecap.deleteMany()
  await prisma.interactiveAction.deleteMany()
  await prisma.communityChallenge.deleteMany()
  await prisma.supporter.deleteMany()
  await prisma.supporterLevel.deleteMany()
  await prisma.overlayToken.deleteMany()
  await prisma.overlayConfig.deleteMany()
  await prisma.creatorSettings.deleteMany()
  await prisma.creatorProfile.deleteMany()
  await prisma.refreshToken.deleteMany()
  await prisma.otpVerification.deleteMany()
  await prisma.user.deleteMany()
  await prisma.paymentMethod.deleteMany()
  await prisma.systemSetting.deleteMany()
  await prisma.currencyRate.deleteMany()
}

async function main() {
  console.log('Clearing all DONET data...')
  await resetData()
  console.log('Database is empty. Register through /register, or bootstrap the first admin via POST /api/setup/admin.')
}

main()
  .catch((error) => {
    console.error('Reset failed:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
