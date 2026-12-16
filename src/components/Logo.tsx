import { Link } from 'react-router-dom'
import logoImage from '@/assets/d.png'
import { cn } from '@/lib/utils'

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white shadow-[0_0_0_1px_rgba(255,255,255,0.14)]',
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <img src={logoImage} alt="" draggable={false} className="h-full w-full object-cover" />
    </span>
  )
}

export function Logo({
  compact,
  className,
  subtitle = false,
}: {
  compact?: boolean
  className?: string
  subtitle?: boolean
}) {
  return (
    <Link to="/" className={cn('group inline-flex items-center gap-3', className)} aria-label="DONET home">
      {compact ? (
        <LogoMark size={32} className="transition-transform duration-300 group-hover:scale-[1.03]" />
      ) : (
        <span className="inline-flex h-9 items-center overflow-hidden rounded-[10px] bg-white px-1.5 shadow-[0_0_0_1px_rgba(255,255,255,0.14)]">
          <img
            src={logoImage}
            alt="DONET"
            draggable={false}
            className="h-7 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </span>
      )}
      {subtitle && !compact ? (
        <span className="hidden flex-col leading-none sm:flex">
          <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted">Live creator support</span>
        </span>
      ) : null}
    </Link>
  )
}
