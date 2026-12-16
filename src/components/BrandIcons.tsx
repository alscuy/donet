import { cn } from '@/lib/utils'

type Props = { className?: string }

export function YouTubeIcon({ className }: Props) {
  return (
    <svg viewBox="0 0 24 24" className={cn('h-4 w-4', className)} fill="currentColor" aria-hidden="true">
      <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .6 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.3.5 9.3.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8ZM9.6 15.5v-7l6.3 3.5-6.3 3.5Z" />
    </svg>
  )
}

export function TikTokIcon({ className }: Props) {
  return (
    <svg viewBox="0 0 24 24" className={cn('h-4 w-4', className)} fill="currentColor" aria-hidden="true">
      <path d="M14 3c.4 2.7 1.8 4.3 4.4 4.5V11c-1.7 0-3.2-.5-4.4-1.4V16a5 5 0 1 1-5-5c.3 0 .7 0 1 .1v3a2 2 0 1 0 1.4 1.9V3H14Z" />
    </svg>
  )
}

export function SpotifyIcon({ className }: Props) {
  return (
    <svg viewBox="0 0 24 24" className={cn('h-4 w-4', className)} fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 1 0 .001 20.001A10 10 0 0 0 12 2Zm4.6 14.4a.75.75 0 0 1-1.03.25 8.1 8.1 0 0 0-7.14-.86.75.75 0 1 1-.46-1.43 9.6 9.6 0 0 1 8.48 1.02c.35.22.46.67.15 1.02Zm1.44-2.7a.9.9 0 0 1-1.24.3 10.2 10.2 0 0 0-8.96-1.06.9.9 0 1 1-.56-1.71 12 12 0 0 1 10.54 1.25c.42.25.56.8.22 1.22Zm.16-2.82a12.3 12.3 0 0 0-10.95-1.25 1.05 1.05 0 0 1-.66-1.99 14.4 14.4 0 0 1 12.83 1.47 1.05 1.05 0 1 1-1.22 1.77Z" />
    </svg>
  )
}

export function ProviderIcon({ provider, className }: { provider?: string | null; className?: string }) {
  const p = (provider || '').toUpperCase()
  if (p === 'YOUTUBE') return <YouTubeIcon className={className} />
  if (p === 'TIKTOK') return <TikTokIcon className={className} />
  if (p === 'SPOTIFY') return <SpotifyIcon className={className} />
  return null
}
