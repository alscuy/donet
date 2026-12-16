import { Link } from 'react-router-dom'
import logoImage from '@/assets/d.png'
import { cn } from '@/lib/utils'

export function LogoMark({ size = 34, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px]',
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <img src={logoImage} alt="" draggable={false} className="h-full w-full object-contain" />
    </span>
  )
}

export function Logo({
  compact,
  className,
}: {
  compact?: boolean
  className?: string
  subtitle?: boolean
}) {
  return (
    <Link to="/" className={cn('group inline-flex items-center', className)} aria-label="DONET home">
      {compact ? (
        <LogoMark size={34} className="transition-transform duration-300 group-hover:scale-[1.03]" />
      ) : (
        <img
          src={logoImage}
          alt="DONET"
          draggable={false}
          className="h-9 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.03]"
        />
      )}
    </Link>
  )
}
