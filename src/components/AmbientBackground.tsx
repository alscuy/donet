import { cn } from '@/lib/utils'

type AmbientBackgroundProps = {
  /** Overall highlight opacity (0.4 – 1.4). */
  intensity?: number
  /** Strength of the top highlight. */
  light?: number
  className?: string
  /** Pin to the viewport instead of the nearest positioned parent. */
  fixed?: boolean
  /** Blend the bottom edge into the page background. */
  fadeBottom?: boolean
}

/**
 * Subtle static backdrop used behind public and auth pages.
 * Keeps the monochrome identity without animated blobs or noise.
 */
export function AmbientBackground({
  intensity = 1,
  light = 1,
  className,
  fixed = false,
  fadeBottom = true,
}: AmbientBackgroundProps) {
  const glowOpacity = Math.min(0.9, Math.max(0.25, 0.62 * intensity))
  const highlightOpacity = Math.min(0.9, Math.max(0.35, 0.75 * light))

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none overflow-hidden bg-[#090909]',
        fixed ? 'fixed inset-0 -z-10' : 'absolute inset-0 -z-10',
        className,
      )}
    >
      <div
        className="absolute inset-0"
        style={{
          opacity: highlightOpacity,
          backgroundImage:
            'radial-gradient(ellipse 70% 45% at 50% -8%, rgba(255,255,255,0.09), transparent 68%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          opacity: glowOpacity,
          backgroundImage:
            'radial-gradient(ellipse 45% 40% at 88% 18%, rgba(255,255,255,0.035), transparent 70%)',
        }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,transparent_35%,rgba(0,0,0,.55)_100%)]" />
      {fadeBottom ? <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#0A0A0A]" /> : null}
    </div>
  )
}

/** Decorative section backdrop that sits inside a positioned parent. */
export function AmbientSection({ className, ...props }: AmbientBackgroundProps) {
  return <AmbientBackground {...props} className={cn('rounded-[28px]', className)} fixed={false} />
}
