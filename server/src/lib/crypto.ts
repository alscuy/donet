import crypto from 'node:crypto'

export function sha256(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex')
}

export function randomToken(bytes = 48) {
  return crypto.randomBytes(bytes).toString('base64url')
}

export function randomHex(bytes = 24) {
  return crypto.randomBytes(bytes).toString('hex')
}

export function numericCode(length = 6) {
  const max = 10 ** length
  return crypto.randomInt(0, max).toString().padStart(length, '0')
}

export function hmacSha256(secret: string, payload: string) {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex')
}

export function safeEqual(a: string, b: string) {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function maskEmail(email?: string | null) {
  if (!email) return null
  const [name, domain] = email.split('@')
  if (!domain) return '•••'
  return `${name.slice(0, 2)}${'•'.repeat(Math.max(2, name.length - 2))}@${domain}`
}

export function newReference(prefix = 'DNT') {
  const stamp = Date.now().toString(36).toUpperCase()
  return `${prefix}-${stamp}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
}
