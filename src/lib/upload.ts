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

export function kindForMime(mime: string): 'IMAGE' | 'VIDEO' | null {
  if (IMAGE_UPLOAD_TYPES.includes(mime)) return 'IMAGE'
  if (VIDEO_UPLOAD_TYPES.includes(mime)) return 'VIDEO'
  return null
}

/**
 * Uploads a device file to DONET with progress reporting.
 * Uses XMLHttpRequest because fetch does not expose upload progress reliably.
 */
export function uploadMediaFile(
  file: File,
  username: string,
  onProgress: (percent: number) => void,
): Promise<UploadedMedia> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/uploads/media')
    xhr.withCredentials = true
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onerror = () => reject(new Error('Could not reach the server. Check your connection and try again.'))
    xhr.onload = () => {
      let payload: { data?: UploadedMedia; error?: { message?: string } } | null = null
      try {
        payload = JSON.parse(xhr.responseText)
      } catch {
        payload = null
      }
      if (xhr.status >= 200 && xhr.status < 300 && payload?.data) {
        onProgress(100)
        resolve(payload.data)
      } else {
        reject(new Error(payload?.error?.message ?? 'Upload failed. Please try another file.'))
      }
    }
    const form = new FormData()
    form.append('username', username)
    form.append('file', file)
    xhr.send(form)
  })
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
