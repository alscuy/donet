import type { NotificationType } from '@prisma/client'
import type { Server as HttpServer } from 'node:http'
import { Server } from 'socket.io'
import { env } from '../config.js'
import { prisma } from '../db.js'
import { verifyAccessToken } from '../lib/jwt.js'

let io: Server | null = null

export function setupRealtime(httpServer: HttpServer) {
  io = new Server(httpServer, {
    cors: { origin: [env.APP_URL, 'https://donet-stream.vercel.app', 'http://localhost:5173', 'http://127.0.0.1:5173'], credentials: true },
    transports: ['websocket', 'polling'],
  })

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined
    if (!token) return next() // public overlay sockets authenticate with an overlay token instead
    try {
      const payload = verifyAccessToken(token)
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, role: true, isSuspended: true, creatorProfile: { select: { id: true } } },
      })
      if (!user || user.isSuspended) return next(new Error('Unauthorized'))
      socket.data.userId = user.id
      socket.data.role = user.role
      socket.data.creatorId = user.creatorProfile?.id
      next()
    } catch {
      next(new Error('Unauthorized'))
    }
  })

  io.on('connection', (socket) => {
    if (socket.data.userId) {
      socket.join(`user:${socket.data.userId}`)
      if (socket.data.role === 'ADMIN') socket.join('admin')
    }

    socket.on('overlay:subscribe', async (token: string, ack?: (result: unknown) => void) => {
      try {
        if (typeof token !== 'string' || token.length < 20) throw new Error('Invalid token')
        const overlayToken = await prisma.overlayToken.findUnique({
          where: { token },
          include: { creator: { select: { id: true, userId: true, username: true } } },
        })
        if (!overlayToken || !overlayToken.isActive) throw new Error('Invalid token')
        socket.join(`creator:${overlayToken.creatorId}`)
        socket.join(`overlay:${token}`)
        await prisma.overlayToken.update({ where: { id: overlayToken.id }, data: { lastUsedAt: new Date() } })
        ack?.({ ok: true, type: overlayToken.type, creator: overlayToken.creator.username })
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Invalid token' })
      }
    })

    socket.on('disconnect', () => {})
  })

  return io
}

export function getIO() {
  return io
}

export async function notifyUser(input: {
  userId: string
  type: NotificationType
  title: string
  body: string
  data?: Record<string, unknown>
}) {
  const notification = await prisma.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      data: input.data as object | undefined,
    },
  })
  io?.to(`user:${input.userId}`).emit('notification:new', {
    ...notification,
    createdAt: notification.createdAt.toISOString(),
  })
  return notification
}

export async function notifyAdmins(input: {
  type: NotificationType
  title: string
  body: string
  data?: Record<string, unknown>
}) {
  const admins = await prisma.user.findMany({ where: { role: 'ADMIN', deletedAt: null }, select: { id: true } })
  const created = await Promise.all(
    admins.map((admin) =>
      prisma.notification.create({
        data: {
          userId: admin.id,
          type: input.type,
          title: input.title,
          body: input.body,
          data: input.data as object | undefined,
        },
      }),
    ),
  )
  created.forEach((notification) => {
    io?.to(`user:${notification.userId}`).emit('notification:new', {
      ...notification,
      createdAt: notification.createdAt.toISOString(),
    })
  })
  io?.to('admin').emit('admin:notification', { title: input.title, body: input.body, type: input.type })
  return created
}

export function emitCreatorEvent(
  creatorId: string,
  userId: string,
  event: string,
  payload: Record<string, unknown>,
) {
  io?.to(`user:${userId}`).to(`creator:${creatorId}`).emit(event, payload)
}
