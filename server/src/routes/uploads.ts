import { Router } from 'express'
import multer from 'multer'
import rateLimit from 'express-rate-limit'
import { prisma } from '../db.js'
import { ApiError } from '../lib/errors.js'
import { mimeToKind, storeUploadedMedia, uploadsEnabled } from '../services/uploads.js'
import { authenticate } from '../middleware/auth.js'

export const uploadsRouter = Router()


const MAX_UPLOAD_MB_HARD_CAP = 50

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB_HARD_CAP * 1024 * 1024, files: 1 },
})

const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Too many uploads. Please wait a moment and try again.', code: 'RATE_LIMITED' } },
})



const profileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
})

uploadsRouter.post('/profile', uploadLimiter, authenticate, (req, res, next) => {
  profileUpload.single('file')(req, res, (error: unknown) => {
    if (error) {
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        next(ApiError.badRequest('Image is too large. Maximum size is 5 MB.', 'FILE_TOO_LARGE'))
        return
      }
      next(ApiError.badRequest('Upload could not be processed.', 'UPLOAD_INVALID'))
      return
    }
    next()
  })
}, async (req, res) => {
  const file = req.file
  if (!file) throw ApiError.badRequest('Select an image to upload.', 'FILE_REQUIRED')
  const kind = mimeToKind(file.mimetype)
  if (kind !== 'IMAGE') throw ApiError.badRequest('Only JPG, PNG, or WEBP images are allowed.', 'UNSUPPORTED_IMAGE_TYPE')

  const creator = await prisma.creatorProfile.findUnique({
    where: { userId: req.auth!.userId },
    select: { id: true, username: true },
  })
  if (!creator) throw ApiError.notFound('Creator not found', 'CREATOR_NOT_FOUND')

  const stored = await storeUploadedMedia({
    buffer: file.buffer,
    mime: file.mimetype,
    originalName: file.originalname,
  })

  res.status(201).json({
    data: {
      upload: {
        provider: stored.provider,
        kind: stored.kind,
        url: stored.url,
        thumbnailUrl: stored.thumbnailUrl,
        publicId: stored.publicId,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        fileName: stored.fileName,
        width: stored.width,
        height: stored.height,
        durationSec: stored.durationSec,
      },
    },
  })
})

uploadsRouter.post('/sound', uploadLimiter, authenticate, (req, res, next) => {
  const soundUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  })
  soundUpload.single('file')(req, res, (error: unknown) => {
    if (error) {
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        next(ApiError.badRequest('Sound file is too large. Maximum size is 8 MB.', 'FILE_TOO_LARGE'))
        return
      }
      next(ApiError.badRequest('Upload could not be processed.', 'UPLOAD_INVALID'))
      return
    }
    next()
  })
}, async (req, res) => {
  const file = req.file
  if (!file) throw ApiError.badRequest('Select a sound file to upload.', 'FILE_REQUIRED')
  const kind = mimeToKind(file.mimetype)
  if (kind !== 'AUDIO') throw ApiError.badRequest('Only MP3, WAV, OGG, M4A, or AAC audio files are allowed.', 'UNSUPPORTED_AUDIO_TYPE')

  const creator = await prisma.creatorProfile.findUnique({
    where: { userId: req.auth!.userId },
    select: { id: true },
  })
  if (!creator) throw ApiError.notFound('Creator not found', 'CREATOR_NOT_FOUND')

  const stored = await storeUploadedMedia({
    buffer: file.buffer,
    mime: file.mimetype,
    originalName: file.originalname,
  })

  res.status(201).json({
    data: {
      sound: {
        provider: stored.provider,
        kind: stored.kind,
        url: stored.url,
        publicId: stored.publicId,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        fileName: stored.fileName,
      },
    },
  })
})

uploadsRouter.post('/media', uploadLimiter, (req, res, next) => {
  upload.single('file')(req, res, (error: unknown) => {
    if (error) {
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        next(ApiError.badRequest(`File is too large. Maximum size is ${MAX_UPLOAD_MB_HARD_CAP} MB.`, 'FILE_TOO_LARGE'))
        return
      }
      next(ApiError.badRequest('Upload could not be processed.', 'UPLOAD_INVALID'))
      return
    }
    next()
  })
}, async (req, res) => {
  if (!uploadsEnabled()) {
    throw new ApiError(503, 'Media storage is not configured.', 'STORAGE_NOT_CONFIGURED')
  }
  const file = req.file
  if (!file) throw ApiError.badRequest('Choose a file to upload.', 'FILE_REQUIRED')

  const kind = mimeToKind(file.mimetype)
  if (!kind) {
    throw ApiError.badRequest('Only JPG, JPEG, PNG, WEBP, MP4, and WEBM files are supported.', 'UNSUPPORTED_MEDIA_TYPE')
  }

  const username = String((req.body?.username ?? req.query?.username ?? '') as string)
    .replace(/^@/, '')
    .trim()
    .toLowerCase()

  if (username) {
    const creator = await prisma.creatorProfile.findUnique({
      where: { username },
      include: { settings: true, user: { select: { isSuspended: true, deletedAt: true } } },
    })
    if (!creator || !creator.donationPageEnabled || creator.user.isSuspended || creator.user.deletedAt) {
      throw ApiError.notFound('Creator page not found.', 'CREATOR_NOT_FOUND')
    }
    const settings = creator.settings
    if (settings) {
      if (kind === 'IMAGE' && !settings.imageUploadAllowed) {
        throw ApiError.badRequest('This creator does not accept image attachments.', 'IMAGE_UPLOAD_DISABLED')
      }
      if (kind === 'VIDEO' && !settings.videoUploadAllowed) {
        throw ApiError.badRequest('This creator does not accept video attachments.', 'VIDEO_UPLOAD_DISABLED')
      }
      const maxMb = Math.max(1, Math.min(MAX_UPLOAD_MB_HARD_CAP, settings.mediaUploadMaxMb || 25))
      if (file.size > maxMb * 1024 * 1024) {
        throw ApiError.badRequest(`File is too large. This creator accepts up to ${maxMb} MB per file.`, 'FILE_TOO_LARGE')
      }
    }
  }

  const stored = await storeUploadedMedia({
    buffer: file.buffer,
    mime: file.mimetype,
    originalName: file.originalname,
  })
  res.status(201).json({
    data: {
      ...stored,
      maxUploadMb: MAX_UPLOAD_MB_HARD_CAP,
    },
  })
})
