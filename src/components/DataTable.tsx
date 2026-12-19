import type { ReactNode } from 'react'
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react'
import { Button, EmptyState, Skeleton } from '@/components/ui'
import { cn } from '@/lib/utils'

export function TableShell({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('overflow-hidden rounded-2xl border border-white/[0.07] bg-surface', className)}>{children}</div>
}

export function TableScroll({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('overflow-x-auto', className)}>{children}</div>
}

export function DataTable({ children, className }: { children: ReactNode; className?: string }) {
  return <table className={cn('w-full min-w-[640px] border-collapse text-left', className)}>{children}</table>
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cn(
        'whitespace-nowrap border-b border-white/[0.07] px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted',
        className,
      )}
    >
      {children}
    </th>
  )
}

export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn('border-b border-white/[0.045] px-4 py-3.5 align-middle text-[13px] text-ink last:border-0', className)}>{children}</td>
}

export function TableRow({ children, className }: { children: ReactNode; className?: string }) {
  return <tr className={cn('transition-colors hover:bg-white/[0.025]', className)}>{children}</tr>
}

export function LoadingRows({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <tr key={rowIndex}>
          {Array.from({ length: columns }).map((__, columnIndex) => (
            <td key={columnIndex} className="border-b border-white/[0.045] px-4 py-3.5">
              <Skeleton className={cn('h-3.5', columnIndex === 0 ? 'w-32' : 'w-20')} />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}

export function QueryState({
  loading,
  error,
  empty,
  emptyTitle = 'No data yet',
  emptyDescription,
  onRetry,
  children,
  rows = 5,
  columns = 5,
}: {
  loading?: boolean
  error?: unknown
  empty?: boolean
  emptyTitle?: string
  emptyDescription?: string
  onRetry?: () => void
  children: ReactNode
  rows?: number
  columns?: number
}) {
  if (loading) {
    return (
      <>
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <tr key={rowIndex}>
            {Array.from({ length: columns }).map((__, columnIndex) => (
              <td key={columnIndex} className="border-b border-white/[0.045] px-4 py-3.5">
                <Skeleton className={cn('h-3.5', columnIndex === 0 ? 'w-32' : 'w-20')} />
              </td>
            ))}
          </tr>
        ))}
      </>
    )
  }
  if (error) {
    return (
      <tr>
        <td colSpan={columns} className="p-0">
          <EmptyState
            icon={<AlertTriangle className="h-5 w-5 text-coral" />}
            title="Failed to load data"
            description={error instanceof Error ? error.message : 'Check your connection to the DONET server and try again.'}
            action={
              onRetry ? (
                <Button variant="outline" size="sm" onClick={onRetry}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try again
                </Button>
              ) : undefined
            }
          />
        </td>
      </tr>
    )
  }
  if (empty) {
    return (
      <tr>
        <td colSpan={columns} className="p-0">
          <EmptyState icon={<Inbox className="h-5 w-5" />} title={emptyTitle} description={emptyDescription} />
        </td>
      </tr>
    )
  }
  return <>{children}</>
}

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  contentClassName,
}: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  contentClassName?: string
}) {
  return (
    <section className={cn('surface overflow-hidden', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div className="min-w-0">
          <h2 className="font-display text-[15px] font-bold text-ink">{title}</h2>
          {description ? <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p> : null}
        </div>
        {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
      </div>
      <div className={cn('p-5', contentClassName)}>{children}</div>
    </section>
  )
}

export function FilterRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3', className)}>{children}</div>
}
