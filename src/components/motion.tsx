import { motion, useReducedMotion, type Variants } from 'framer-motion'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const easeOutExpo = [0.16, 1, 0.3, 1] as const

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.72, ease: easeOutExpo } },
}

export function Reveal({
  children,
  delay = 0,
  y = 24,
  className,
  once = true,
}: {
  children: ReactNode
  delay?: number
  y?: number
  className?: string
  once?: boolean
}) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once, margin: '-70px' }}
      transition={{ duration: 0.72, delay, ease: easeOutExpo }}
    >
      {children}
    </motion.div>
  )
}

export function StaggerGroup({
  children,
  className,
  delay = 0,
  stagger = 0.08,
}: {
  children: ReactNode
  className?: string
  delay?: number
  stagger?: number
}) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: '-60px' }}
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: stagger, delayChildren: delay } },
      }}
    >
      {children}
    </motion.div>
  )
}

export function StaggerItem({ children, className, y = 22 }: { children: ReactNode; className?: string; y?: number }) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y, scale: 0.99 },
        show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.68, ease: easeOutExpo } },
      }}
    >
      {children}
    </motion.div>
  )
}

export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: easeOutExpo }}
    >
      {children}
    </motion.div>
  )
}

export function Marquee({
  items,
  className,
  reverse = false,
}: {
  items: string[]
  className?: string
  reverse?: boolean
}) {
  const row = [...items, ...items]
  return (
    <div className={cn('marquee-mask flex overflow-hidden', className)}>
      <div className={cn('flex w-max shrink-0 items-center', reverse ? 'animate-marquee-reverse' : 'animate-marquee')}>
        {row.map((item, index) => (
          <span key={`${item}-${index}`} className="flex items-center whitespace-nowrap px-6 text-[11px] font-semibold uppercase tracking-[0.24em] text-muted">
            {item}
            <span className="ml-12 inline-block h-1 w-1 rounded-full bg-white/25" aria-hidden="true" />
          </span>
        ))}
      </div>
    </div>
  )
}
