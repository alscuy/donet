import { PrismaClient } from '@prisma/client'

declare global {
  // eslint-disable-next-line no-var
  var __donetPrisma: PrismaClient | undefined
}

export const prisma =
  globalThis.__donetPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalThis.__donetPrisma = prisma
