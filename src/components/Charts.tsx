import { useMemo } from 'react'
import { cn } from '@/lib/utils'

export type ChartPoint = { label: string; value: number; meta?: string }

function buildPath(values: number[], width: number, height: number, padding: number) {
  if (!values.length) return { line: '', area: '', points: [] as Array<{ x: number; y: number }> }
  const max = Math.max(...values, 1)
  const step = values.length > 1 ? (width - padding * 2) / (values.length - 1) : 0
  const points = values.map((value, index) => ({
    x: padding + index * step,
    y: height - padding - (value / max) * (height - padding * 2),
  }))
  const line = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(' ')
  const area = `${line} L ${points[points.length - 1].x.toFixed(2)} ${height - padding} L ${points[0].x.toFixed(2)} ${height - padding} Z`
  return { line, area, points }
}

export function SparkArea({
  points,
  className,
  height = 180,
  tone = 'violet',
  showAxis = true,
}: {
  points: ChartPoint[]
  className?: string
  height?: number
  tone?: 'violet' | 'mint' | 'coral' | 'blue'
  showAxis?: boolean
}) {
  const width = 720
  const padding = 20
  const { line, area, points: coords } = useMemo(
    () => buildPath(points.map((point) => point.value), width, height, padding),
    [points, height],
  )
  const [from, to] = {
    violet: ['#F4F4F2', '#9A9A9A'],
    mint: ['#E4E4E1', '#8F8F8F'],
    coral: ['#C9C9C6', '#707070'],
    blue: ['#DCDCD9', '#5C5C5C'],
  }[tone]
  const gradientId = useMemo(() => `spark-${Math.random().toString(36).slice(2, 9)}`, [])
  const max = Math.max(...points.map((point) => point.value), 1)
  const labels = useMemo(() => {
    if (!points.length) return []
    const count = Math.min(6, points.length)
    const step = Math.max(1, Math.floor((points.length - 1) / Math.max(1, count - 1)))
    return Array.from({ length: count }, (_, index) => points[Math.min(points.length - 1, index * step)])
  }, [points])

  return (
    <div className={cn('relative w-full', className)}>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Performance chart">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={from} />
            <stop offset="100%" stopColor={to} />
          </linearGradient>
          <linearGradient id={`${gradientId}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={from} stopOpacity="0.24" />
            <stop offset="100%" stopColor={from} stopOpacity="0" />
          </linearGradient>
        </defs>
        {showAxis
          ? [0.25, 0.5, 0.75, 1].map((ratio) => (
              <line
                key={ratio}
                x1={padding}
                x2={width - padding}
                y1={height - padding - ratio * (height - padding * 2)}
                y2={height - padding - ratio * (height - padding * 2)}
                stroke="rgba(255,255,255,.055)"
                strokeDasharray="4 6"
              />
            ))
          : null}
        {points.length ? (
          <>
            <path d={area} fill={`url(#${gradientId}-fill)`} />
            <path d={line} fill="none" stroke={`url(#${gradientId})`} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            {coords.map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r={index === coords.length - 1 ? 3.6 : 0} fill={to}>
                <title>{`${points[index].label}: ${points[index].value.toLocaleString('en-US')}`}</title>
              </circle>
            ))}
          </>
        ) : null}
      </svg>
      {showAxis && points.length ? (
        <div className="mt-2 flex justify-between gap-2 px-1 text-[11px] font-medium text-muted/80">
          {labels.map((point, index) => (
            <span key={`${point.label}-${index}`} className="truncate">
              {point.label}
            </span>
          ))}
        </div>
      ) : null}
      <span className="sr-only">Maximum value {max.toLocaleString('en-US')}</span>
    </div>
  )
}

export function MiniBars({ values, tone = 'violet' }: { values: number[]; tone?: 'violet' | 'mint' | 'coral' | 'blue' }) {
  const max = Math.max(...values, 1)
  const toneClass = {
    violet: 'bg-[#F4F4F2]',
    mint: 'bg-[#C7C7C4]',
    coral: 'bg-[#9A9A9A]',
    blue: 'bg-[#D9D9D6]',
  }[tone]
  return (
    <div className="flex h-10 items-end gap-1">
      {values.map((value, index) => (
        <span
          key={index}
          className={cn('flex-1 rounded-sm opacity-80', toneClass)}
          style={{ height: `${Math.max(8, (value / max) * 100)}%` }}
        />
      ))}
    </div>
  )
}
