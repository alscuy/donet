import { io, type Socket } from 'socket.io-client'

let socket: Socket | null = null
const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL as string | undefined)?.trim()

export function isSocketSupported() {
  if (SOCKET_URL) return true
  if (typeof window === 'undefined') return false
  const host = window.location.hostname
  return host === 'localhost' || host === '127.0.0.1'
}

export function connectSocket(token?: string | null): Socket | null {
  if (socket) {
    socket.disconnect()
    socket = null
  }
  if (!isSocketSupported()) return null
  socket = io(SOCKET_URL || '/', {
    auth: token ? { token } : {},
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  })
  return socket
}

export function getSocket() {
  return socket
}

export function disconnectSocket() {
  socket?.disconnect()
  socket = null
}
