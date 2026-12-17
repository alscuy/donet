import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { env } from '../config.js'
import { ApiError } from '../lib/errors.js'

export type UploadKind = 'IMAGE' | 'VIDEO' | 'AUDIO'

const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const
const VIDEO_MIMES = ['video/mp4', 'video/webm'] as const
const AUDIO_MIMES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/m4a', 'audio/aac'] as const

export const ALLOWED_UPLOAD_MIMES = [...IMAGE_MIMES, ...VIDEO_MIMES, ...AUDIO_MIMES]

export function mimeToKind(mime: string): UploadKind | null {
  if ((IMAGE_MIMES as readonly string[]).includes(mime)) return 'IMAGE'
  if ((VIDEO_MIMES as readonly string[]).includes(mime)) return 'VIDEO'
  if ((AUDIO_MIMES as readonly string[]).includes(mime)) return 'AUDIO'
  return null
}

/** Verify the file signature (magic bytes) so a spoofed MIME type cannot bypass validation. */
export function hasValidSignature(buffer: Buffer, mime: string): boolean {
  if (buffer.length < 12) return false
  switch (mime) {
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
    case 'image/png':
      return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    case 'image/webp':
      return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    case 'video/webm':
      // EBML header
      return buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3
    case 'video/mp4': {
      // ISO Base Media File Format: "ftyp" box near the start (allows leading boxes too)
      const head = buffer.subarray(0, 64).toString('latin1')
      return head.includes('ftyp')
    }
    case 'audio/mpeg':
    case 'audio/mp3':
      return (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) || buffer.subarray(0, 3).toString('ascii') === 'ID3'
    case 'audio/wav':
    case 'audio/x-wav':
      return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WAVE'
    case 'audio/ogg':
      return buffer.subarray(0, 4).toString('ascii') === 'OggS'
    case 'audio/aac':
      return buffer[0] === 0xff && (buffer[1] & 0xf6) === 0xf0
    case 'audio/mp4':
    case 'audio/m4a': {
      const head = buffer.subarray(0, 64).toString('latin1')
      return head.includes('ftyp')
    }
    default:
      return false
  }
}

function cloudinaryConfigured() {
  return Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET)
}

function extFromMime(mime: string) {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/ogg': 'ogg',
    'audio/mp4': 'm4a',
    'audio/m4a': 'm4a',
    'audio/aac': 'aac',
  }
  return map[mime] ?? 'bin'
}

async function uploadToCloudinary(input: { buffer: Buffer; mime: string; kind: UploadKind; filename: string }) {
  const cloud = env.CLOUDINARY_CLOUD_NAME!
  const timestamp = Math.floor(Date.now() / 1000)
  const folder = 'donet/media'
  const toSign = `folder=${folder}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`
  const signature = crypto.createHash('sha1').update(toSign).digest('hex')
  const resourceType = (input.kind === 'VIDEO' || input.kind === 'AUDIO') ? 'video' : 'image'
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/${resourceType}/upload`

  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(input.buffer)], { type: input.mime }), input.filename)
  form.append('api_key', env.CLOUDINARY_API_KEY!)
  form.append('timestamp', String(timestamp))
  form.append('folder', folder)
  form.append('signature', signature)

  const response = await fetch(endpoint, { method: 'POST', body: form, signal: AbortSignal.timeout(120_000) })
  const raw = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok || !raw.secure_url) {
    throw new ApiError(
      502,
      `Media upload failed: ${String(raw.error && typeof raw.error === 'object' ? (raw.error as { message?: string }).message : raw.message ?? response.statusText)}`,
      'UPLOAD_FAILED',
    )
  }
  const duration = typeof raw.duration === 'number' && Number.isFinite(raw.duration) ? Math.round(raw.duration) : undefined
  const thumbnailUrl =
    input.kind === 'VIDEO' && typeof raw.secure_url === 'string'
      ? String(raw.secure_url).replace(/\.(mp4|webm)$/i, '.jpg')
      : input.kind === 'IMAGE' && typeof raw.secure_url === 'string'
        ? String(raw.secure_url)
        : undefined
  return {
    url: String(raw.secure_url),
    publicId: String(raw.public_id ?? ''),
    width: typeof raw.width === 'number' ? raw.width : undefined,
    height: typeof raw.height === 'number' ? raw.height : undefined,
    durationSec: duration,
    thumbnailUrl,
  }
}

async function uploadToLocal(input: { buffer: Buffer; mime: string; filename: string }) {
  const dir = path.resolve(process.cwd(), 'server', 'uploads')
  await fs.mkdir(dir, { recursive: true })
  const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${extFromMime(input.mime)}`
  await fs.writeFile(path.join(dir, safeName), input.buffer)
  const base = env.API_URL.replace(/\/$/, '')
  return {
    url: `${base}/uploads/${safeName}`,
    publicId: `local:${safeName}`,
    width: undefined,
    height: undefined,
    durationSec: undefined,
    thumbnailUrl: undefined,
  }
}

export async function storeUploadedMedia(input: { buffer: Buffer; mime: string; originalName: string }) {
  const kind = mimeToKind(input.mime)
  if (!kind) {
    throw ApiError.badRequest('Only JPG, JPEG, PNG, WEBP, MP4, WEBM, MP3, WAV, OGG, M4A, and AAC files are supported.', 'UNSUPPORTED_MEDIA_TYPE')
  }
  if (!hasValidSignature(input.buffer, input.mime)) {
    throw ApiError.badRequest('The file content does not match its declared media type.', 'INVALID_MEDIA_SIGNATURE')
  }
  const filename = path.basename(input.originalName || `upload.${extFromMime(input.mime)}`).slice(0, 120)
  const stored = cloudinaryConfigured()
    ? await uploadToCloudinary({ buffer: input.buffer, mime: input.mime, kind, filename })
    : env.isProduction
      ? (() => {
          throw new ApiError(503, 'Cloudinary storage is not configured.', 'STORAGE_NOT_CONFIGURED')
        })()
      : await uploadToLocal({ buffer: input.buffer, mime: input.mime, filename })

  return {
    provider: 'UPLOAD' as const,
    kind,
    url: stored.url,
    thumbnailUrl: stored.thumbnailUrl ?? (kind === 'IMAGE' ? stored.url : undefined),
    publicId: stored.publicId,
    mimeType: input.mime,
    sizeBytes: input.buffer.length,
    fileName: filename,
    width: stored.width,
    height: stored.height,
    durationSec: stored.durationSec,
  }
}

/** Only accept attachments that were stored by DONET (Cloudinary cloud or local dev uploads). */
export function isTrustedUploadUrl(url: string) {
  try {
    const parsed = new URL(url)
    if (env.CLOUDINARY_CLOUD_NAME && parsed.hostname === 'res.cloudinary.com') {
      return parsed.pathname.startsWith(`/${env.CLOUDINARY_CLOUD_NAME}/`)
    }
    if (!env.isProduction && env.API_URL) {
      const api = new URL(env.API_URL)
      return parsed.origin === api.origin && parsed.pathname.startsWith('/uploads/')
    }
    return false
  } catch {
    return false
  }
}

export function uploadsEnabled() {
  return cloudinaryConfigured() || !env.isProduction
}
