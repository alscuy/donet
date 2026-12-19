export type UploadedMedia = {
  provider: 'UPLOAD'
  kind: 'IMAGE' | 'VIDEO'
  url: string
  thumbnailUrl?: string | null
  publicId: string
  mimeType: string
  sizeBytes: number
  fileName: string
  width?: number
  height?: number
  durationSec?: number
}

export const IMAGE_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const VIDEO_UPLOAD_TYPES = ['video/mp4', 'video/webm']
export const AUDIO_UPLOAD_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/m4a', 'audio/aac']

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let i = 0
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++ }
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`
}

export function kindForMime(mime: string): 'IMAGE' | 'VIDEO' | 'AUDIO' | null {
  if (IMAGE_UPLOAD_TYPES.includes(mime)) return 'IMAGE'
  if (VIDEO_UPLOAD_TYPES.includes(mime)) return 'VIDEO'
  if (AUDIO_UPLOAD_TYPES.includes(mime)) return 'AUDIO'
  return null
}

function sendUpload(
  url: string,
  form: FormData,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<UploadedMedia> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Upload cancelled.', 'AbortError'))
      return
    }
    const xhr = new XMLHttpRequest()
    const onAbort = () => xhr.abort()
    const cleanup = () => signal?.removeEventListener('abort', onAbort)
    xhr.open('POST', url)
    xhr.withCredentials = true
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onerror = () => {
      cleanup()
      reject(new Error('Upload failed. Check your connection and try again.'))
    }
    xhr.onabort = () => {
      cleanup()
      reject(new DOMException('Upload cancelled.', 'AbortError'))
    }
    xhr.onload = () => {
      cleanup()
      try {
        const payload = JSON.parse(xhr.responseText || '{}') as {
          data?: { upload?: UploadedMedia }
          error?: { message?: string }
        }
        if (xhr.status >= 200 && xhr.status < 300 && payload.data?.upload) {
          onProgress(100)
          resolve(payload.data.upload)
          return
        }
        reject(new Error(payload.error?.message ?? 'Upload failed.'))
      } catch {
        reject(new Error('Upload failed.'))
      }
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    xhr.send(form)
  })
}

/**
 * Uploads a device file to DONET with progress reporting.
 * Uses XMLHttpRequest because fetch does not expose upload progress reliably.
 */
export function uploadMediaFile(
  file: File,
  username: string,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<UploadedMedia> {
  const form = new FormData()
  form.append('file', file)
  form.append('username', username)
  return sendUpload('/api/uploads/media', form, onProgress, signal)
}

export function uploadProfileImage(
  file: File,
  onProgress: (percent: number) => void = () => {},
): Promise<UploadedMedia> {
  const form = new FormData()
  form.append('file', file)
  return sendUpload('/api/uploads/profile', form, onProgress)
}
