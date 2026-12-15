import { io, type Socket } from 'socket.io-client'

let socket: Socket | null = null

export function connectSocket(token?: string | null) {
  if (socket) {
    socket.disconnect()
    socket = null
  }
  socket = io('/', {
    auth: token ? { token } : {},
    transports: ['websocket', 'polling'],
    reconnection: true,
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
