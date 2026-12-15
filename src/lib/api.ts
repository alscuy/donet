import { useAuthStore } from '@/stores/auth'
import type { AuthUser } from '@/lib/types'

export class ApiClientError extends Error {
  status: number
  code: string
  details?: unknown
  fields?: Array<{ path: string; message: string }>

  constructor(status: number, message: string, code = 'ERROR', details?: unknown, fields?: Array<{ path: string; message: string }>) {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.code = code
    this.details = details
    this.fields = fields
  }
}

type ApiEnvelope<T> = { data: T }
type ErrorEnvelope = { error: { message: string; code?: string; details?: unknown; fields?: Array<{ path: string; message: string }> } }

let refreshPromise: Promise<boolean> | null = null

export async function refreshSession(): Promise<boolean> {
  if (refreshPromise) return refreshPromise
  refreshPromise = (async () => {
    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!response.ok) {
        useAuthStore.getState().clearSession()
        return false
      }
      const payload = (await response.json()) as ApiEnvelope<{ accessToken: string; user: AuthUser }>
      useAuthStore.getState().setSession(payload.data.accessToken, payload.data.user)
      return true
    } catch {
      useAuthStore.getState().clearSession()
      return false
    } finally {
      refreshPromise = null
    }
  })()
  return refreshPromise
}

async function request<T>(path: string, init: RequestInit = {}, allowRetry = true): Promise<T> {
  const token = useAuthStore.getState().token
  const headers = new Headers(init.headers)
  if (!(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  headers.set('Accept', 'application/json')

  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      headers,
      credentials: 'include',
    })
  } catch {
    throw new ApiClientError(0, 'Unable to connect to the DONET server. Check your connection and try again.', 'NETWORK_ERROR')
  }

  if (response.status === 401 && allowRetry) {
    let payload: ErrorEnvelope | null = null
    try {
      payload = (await response.clone().json()) as ErrorEnvelope
    } catch {
      payload = null
    }
    const code = payload?.error?.code
    if (code === 'TOKEN_EXPIRED' || code === 'NO_REFRESH_TOKEN' || code === 'SESSION_INVALID') {
      const refreshed = await refreshSession()
      if (refreshed) return request<T>(path, init, false)
    }
  }

  if (!response.ok) {
    let payload: ErrorEnvelope | null = null
    try {
      payload = (await response.json()) as ErrorEnvelope
    } catch {
      payload = null
    }
    throw new ApiClientError(
      response.status,
      payload?.error?.message ?? `Request failed (${response.status})`,
      payload?.error?.code ?? 'REQUEST_FAILED',
      payload?.error?.details,
      payload?.error?.fields,
    )
  }

  if (response.status === 204) return undefined as T
  const payload = (await response.json()) as ApiEnvelope<T>
  return payload.data
}

export const api = {
  get<T>(path: string): Promise<T> {
    return request<T>(path)
  },
  post<T>(path: string, body?: unknown): Promise<T> {
    return request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
  },
  patch<T>(path: string, body?: unknown): Promise<T> {
    return request<T>(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) })
  },
  put<T>(path: string, body?: unknown): Promise<T> {
    return request<T>(path, { method: 'PUT', body: body === undefined ? undefined : JSON.stringify(body) })
  },
  delete<T>(path: string): Promise<T> {
    return request<T>(path, { method: 'DELETE' })
  },
}

export function qs(params: Record<string, string | number | boolean | null | undefined>) {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  })
  const value = search.toString()
  return value ? `?${value}` : ''
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiClientError) return error.message
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}
