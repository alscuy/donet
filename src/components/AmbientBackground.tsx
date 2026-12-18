import { cn } from '@/lib/utils'

type AmbientBackgroundProps = {
  /** Overall glow opacity (0.4 – 1.4). */
  intensity?: number
  /** Strength of the highlight ribbons. */
  light?: number
  className?: string
  /** Pin to the viewport instead of the nearest positioned parent. */
  fixed?: boolean
  /** Blend the bottom edge into the page background. */
  fadeBottom?: boolean
}

/**
 * Premium fluid animated background with multi-layered glowing orbs
 * and floating gradients. Fully GPU accelerated and smooth.
 */
export function AmbientBackground({
  intensity = 1,
  light = 1,
  className,
  fixed = false,
  fadeBottom = true,
}: AmbientBackgroundProps) {
  const glowOpacity = Math.min(1, Math.max(0.3, 0.85 * intensity))
  const ribbonOpacity = Math.min(0.35, Math.max(0.08, 0.15 * light))

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none overflow-hidden bg-[#070707]',
        fixed ? 'fixed inset-0 -z-10' : 'absolute inset-0 -z-10',
        className,
      )}
    >
      {/* Animated glowing orbs */}
      <div
        className="absolute -top-[20%] -left-[10%] h-[70vw] w-[70vw] rounded-full bg-gradient-to-br from-white/[0.12] via-white/[0.04] to-transparent blur-[120px] animate-pulse"
        style={{ opacity: glowOpacity, animationDuration: '8s' }}
      />
      <div
        className="absolute top-[30%] -right-[15%] h-[60vw] w-[60vw] rounded-full bg-gradient-to-bl from-white/[0.1] via-white/[0.03] to-transparent blur-[140px] animate-pulse"
        style={{ opacity: glowOpacity * 0.8, animationDuration: '12s' }}
      />
      <div
        className="absolute -bottom-[20%] left-[20%] h-[65vw] w-[65vw] rounded-full bg-gradient-to-tr from-white/[0.08] via-white/[0.02] to-transparent blur-[130px] animate-pulse"
        style={{ opacity: glowOpacity * 0.7, animationDuration: '10s' }}
      />

      {/* Dynamic light ribbons */}
      <div
        className="absolute inset-0"
        style={{
          opacity: ribbonOpacity,
          backgroundImage: `
            radial-gradient(ellipse 80% 50% at 50% -10%, rgba(255, 255, 255, 0.25), transparent 70%),
            radial-gradient(ellipse 60% 40% at 15% 25%, rgba(255, 255, 255, 0.15), transparent 65%),
            radial-gradient(ellipse 55% 45% at 85% 75%, rgba(255, 255, 255, 0.12), transparent 70%)
          `,
        }}
      />

      {/* Vignette & depth overlay */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,transparent_30%,rgba(0,0,0,.65)_100%)]" />

      {/* Bottom fade */}
      {fadeBottom ? <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-b from-transparent to-[#0A0A0A]" /> : null}
    </div>
  )
}

/** Decorative section backdrop that sits inside a positioned parent. */
export function AmbientSection({ className, ...props }: AmbientBackgroundProps) {
  return <AmbientBackground {...props} className={cn('rounded-[32px]', className)} fixed={false} />
}
