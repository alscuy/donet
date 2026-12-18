import { cn } from '@/lib/utils'
import { useEffect, useRef, useState } from 'react'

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
 * Continuously moving ambient background with gentle floating ribbons.
 * GPU-composited, avoids heavy per-frame WebGL, stays smooth on scroll/mobile.
 */
export function AmbientBackground({
  intensity = 1,
  light = 1,
  className,
  fixed = false,
  fadeBottom = true,
}: AmbientBackgroundProps) {
  const glowOpacity = Math.min(1, Math.max(0.25, 0.72 * intensity))
  const ribbonOpacity = Math.min(0.22, Math.max(0.04, 0.08 * light))

  const scale = 1 + 0.02 * Math.sin(Date.now() / 20000)
  const rotate = 0.5 * Math.sin(Date.now() / 15000)

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none overflow-hidden bg-[#080808]',
        fixed ? 'fixed inset-0 -z-10' : 'absolute inset-0 -z-10',
        className,
      )}
    >
      <div
        className="absolute inset-0"
        style={{
          opacity: glowOpacity,
          backgroundImage: `
            radial-gradient(ellipse 75% 48% at 50% -8%, rgba(255, 255, 255, ${ribbonOpacity} * ${scale}), transparent 68%),
            radial-gradient(ellipse 55% 42% at 12% 18%, rgba(255, 255, 255, ${ribbonOpacity * 0.55} * ${scale}), transparent 62%),
            radial-gradient(ellipse 50% 42% at 92% 72%, rgba(255, 255, 255, ${ribbonOpacity * 0.45} * ${scale}), transparent 65%)
          `,
          transform: `rotate(${rotate}deg)`,
        }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,transparent_40%,rgba(0,0,0,.38)_100%)]" />
      {fadeBottom ? <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#0B0B0B]" /> : null}
    </div>
  )
}

/** Decorative section backdrop that sits inside a positioned parent. */
export function AmbientSection({ className, ...props }: AmbientBackgroundProps) {
  return <AmbientBackground {...props} className={cn('rounded-[28px]', className)} fixed={false} />
}