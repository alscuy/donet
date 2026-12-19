import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Loader2, X } from 'lucide-react'
import { cn, copyToClipboard, formatIdr, initials, statusLabel, statusTone } from '@/lib/utils'

/* ------------------------------------------------------------------ button */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger' | 'success' | 'coral'
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon' | 'xs'

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-[#F4F4F2] text-[#0B0B0B] hover:bg-white active:scale-[0.985] shadow-[0_10px_28px_-16px_rgba(255,255,255,.5)]',
  secondary: 'border border-white/[0.1] bg-white/[0.045] text-ink hover:border-white/[0.2] hover:bg-white/[0.08]',
  ghost: 'text-muted hover:bg-white/[0.06] hover:text-ink',
  outline: 'border border-white/[0.14] text-ink hover:border-white/[0.26] hover:bg-white/[0.05]',
  danger: 'border border-coral/35 bg-coral/[0.08] text-[#EFB2AA] hover:bg-coral/[0.16]',
  success: 'bg-[#F4F4F2] text-[#0B0B0B] hover:bg-white',
  coral: 'bg-[#F4F4F2] text-[#0B0B0B] hover:bg-white',
}

const buttonSizes: Record<ButtonSize, string> = {
  xs: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  sm: 'h-9 gap-1.5 rounded-lg px-3.5 text-[13px]',
  md: 'h-11 gap-2 rounded-xl px-5 text-sm',
  lg: 'h-12 gap-2 rounded-xl px-6 text-sm sm:text-[15px]',
  icon: 'h-9 w-9 rounded-lg',
}

export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cn(
    'inline-flex max-w-full select-none items-center justify-center whitespace-nowrap font-semibold transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/55 focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal disabled:pointer-events-none disabled:opacity-45',
    buttonVariants[variant],
    buttonSizes[size],
    className,
  )
}

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  leftIcon,
  rightIcon,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button type="button" className={buttonClasses(variant, size, className)} disabled={disabled || loading} {...props}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : leftIcon}
      {children}
      {rightIcon}
    </button>
  )
}

/* -------------------------------------------------------------------- card */

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('surface', className)} {...props} />
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-wrap items-start justify-between gap-3 p-5 pb-0 sm:p-6 sm:pb-0', className)} {...props} />
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('font-display text-base font-bold tracking-tight text-ink', className)} {...props} />
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-[13px] leading-relaxed text-muted', className)} {...props} />
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5 sm:p-6', className)} {...props} />
}

/* ------------------------------------------------------------------- badge */

type Tone = 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'mint' | 'coral'

const toneClasses: Record<Tone, string> = {
  brand: 'bg-white/[0.08] text-ink ring-white/[0.16]',
  success: 'bg-mint/[0.10] text-[#9ADBBF] ring-mint/[0.24]',
  warning: 'bg-amber-400/[0.10] text-amber-200 ring-amber-400/[0.22]',
  danger: 'bg-coral/[0.10] text-[#E9A9A1] ring-coral/[0.24]',
  info: 'bg-blue/[0.10] text-[#B7C1CC] ring-blue/[0.22]',
  neutral: 'bg-white/[0.045] text-muted ring-white/[0.09]',
  mint: 'bg-mint/[0.10] text-[#9ADBBF] ring-mint/[0.24]',
  coral: 'bg-coral/[0.10] text-[#E9A9A1] ring-coral/[0.24]',
}

export function Badge({
  tone = 'neutral',
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] ring-1 ring-inset',
        toneClasses[tone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  )
}

export function StatusBadge({ status, className }: { status?: string | null; className?: string }) {
  const tone = statusTone(status) as Tone
  return (
    <Badge tone={tone} className={className}>
      {statusLabel(status)}
    </Badge>
  )
}

/* ------------------------------------------------------------------ inputs */

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('mb-2 block text-xs font-semibold tracking-[0.02em] text-ink/80', className)} {...props} />
}

const fieldBase =
  'w-full rounded-xl border border-white/[0.1] bg-[#0D0D0D] px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/55 transition-colors duration-200 focus:border-white/[0.34] focus:bg-[#101010] focus:outline-none focus:ring-2 focus:ring-white/[0.1] disabled:cursor-not-allowed disabled:opacity-55'

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(fieldBase, className)} {...props} />
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldBase, 'min-h-[96px] resize-y leading-relaxed', className)} {...props} />
}

const selectChevron =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%238E8E8E' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")"

export function Select({ className, children, style, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      style={{
        backgroundImage: selectChevron,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'right 0.75rem center',
        backgroundSize: '16px 16px',
        ...style,
      }}
      className={cn(fieldBase, 'cursor-pointer appearance-none bg-[#0D0D0D] pr-10', className)}
    >
      {children}
    </select>
  )
}

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  label?: React.ReactNode
  hint?: React.ReactNode
  error?: React.ReactNode
  required?: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={className}>
      {label ? (
        <Label>
          {label}
          {required ? <span className="ml-1 text-coral">*</span> : null}
        </Label>
      ) : null}
      {children}
      {error ? <p className="mt-1.5 text-xs font-medium text-coral">{error}</p> : null}
      {!error && hint ? <p className="mt-1.5 text-xs leading-relaxed text-muted">{hint}</p> : null}
    </div>
  )
}

export function Checkbox({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: React.ReactNode
  description?: React.ReactNode
  disabled?: boolean
}) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3', disabled && 'cursor-not-allowed opacity-60')}>
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span
        className={cn(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-white/60 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-charcoal',
          checked ? 'border-[#F4F4F2] bg-[#F4F4F2] text-[#0B0B0B]' : 'border-white/25 bg-transparent',
        )}
      >
        {checked ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
      </span>
      <span>
        <span className="block text-[13px] font-medium leading-5 text-ink">{label}</span>
        {description ? <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span> : null}
      </span>
    </label>
  )
}

export function Switch({
  checked,
  onChange,
  disabled,
  label,
  description,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  label?: React.ReactNode
  description?: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      {label ? (
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-ink">{label}</p>
          {description ? <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p> : null}
        </div>
      ) : null}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border p-[3px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/55 focus-visible:ring-offset-2 focus-visible:ring-offset-charcoal disabled:opacity-40',
          checked ? 'border-white/[0.16] bg-white/[0.18]' : 'border-white/[0.1] bg-white/[0.05]',
        )}
      >
        <span
          className={cn(
            'pointer-events-none block h-4 w-4 rounded-full transition-transform duration-200',
            checked ? 'translate-x-5 bg-[#F4F4F2]' : 'translate-x-0 bg-[#777777]',
          )}
        />
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ avatar */

export function Avatar({
  src,
  name,
  size = 40,
  className,
  ring,
}: {
  src?: string | null
  name?: string | null
  size?: number
  className?: string
  ring?: boolean
}) {
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/[0.08] font-bold uppercase text-ink',
        ring && 'ring-2 ring-white/25 ring-offset-2 ring-offset-charcoal',
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.34) }}
    >
      {src ? <img src={src} alt={name ?? 'avatar'} className="h-full w-full object-cover" loading="lazy" /> : initials(name)}
    </span>
  )
}

/* ---------------------------------------------------------------- progress */

export function Progress({
  value,
  className,
  barClassName,
  size = 'md',
}: {
  value: number
  className?: string
  barClassName?: string
  size?: 'sm' | 'md' | 'lg'
}) {
  const height = size === 'sm' ? 'h-1.5' : size === 'lg' ? 'h-3' : 'h-2'
  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-white/[0.07]', height, className)}>
      <div
        className={cn('h-full rounded-full bg-gradient-to-r from-white to-[#A8A8A8] transition-[width] duration-700 ease-out', barClassName)}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

/* -------------------------------------------------------------------- tabs */

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = 'md',
}: {
  value: T
  onChange: (value: T) => void
  options: Array<{ value: T; label: React.ReactNode; count?: number }>
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <div className={cn('hide-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-white/[0.06] bg-white/[0.03] p-1', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={cn(
            'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-semibold leading-none transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/55',
            size === 'sm' ? 'h-8 px-3 text-xs' : 'h-10 px-3.5 text-[13px]',
            value === option.value ? 'bg-[#F4F4F2] text-[#0B0B0B] shadow-sm' : 'text-muted hover:bg-white/[0.05] hover:text-ink',
          )}
        >
          {option.label}
          {typeof option.count === 'number' ? (
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[11px] leading-none',
                value === option.value ? 'bg-black/10 text-[#0B0B0B]' : 'bg-white/[0.07] text-muted',
              )}
            >
              {option.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------- modal */

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = 'md',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  description?: React.ReactNode
  children?: React.ReactNode
  footer?: React.ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const width = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }[size]
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className={cn(
            'fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-white/[0.1] bg-[#121212] p-5 shadow-card focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 sm:p-6',
            width,
          )}
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <DialogPrimitive.Title className="font-display text-lg font-bold text-ink">{title}</DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-1.5 text-[13px] leading-relaxed text-muted">
                  {description}
                </DialogPrimitive.Description>
              ) : null}
            </div>
            <DialogPrimitive.Close aria-label="Close dialog" className="rounded-lg p-2 text-muted transition-colors hover:bg-white/[0.07] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/55">
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>
          <div className="max-h-[62vh] overflow-y-auto pr-1">{children}</div>
          {footer ? <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-white/[0.07] pt-4">{footer}</div> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  tone = 'danger',
  loading,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  description?: React.ReactNode
  confirmLabel?: string
  tone?: 'danger' | 'primary'
  loading?: boolean
  onConfirm: () => void
}) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} size="sm" loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  )
}

/* ------------------------------------------------------------------ states */

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      {icon ? (
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.035] text-muted">
          {icon}
        </div>
      ) : null}
      <p className="font-display text-[15px] font-semibold text-ink">{title}</p>
      {description ? <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin text-ink', className)} />
}

export function Alert({
  tone = 'info',
  title,
  children,
  icon,
  className,
}: {
  tone?: 'info' | 'warning' | 'danger' | 'success' | 'brand'
  title?: React.ReactNode
  children?: React.ReactNode
  icon?: React.ReactNode
  className?: string
}) {
  const tones = {
    info: 'border-white/[0.12] bg-white/[0.04] text-ink/90',
    warning: 'border-amber-400/25 bg-amber-400/[0.06] text-amber-100',
    danger: 'border-coral/25 bg-coral/[0.07] text-[#F2BAB3]',
    success: 'border-mint/25 bg-mint/[0.06] text-[#A9E0CC]',
    brand: 'border-white/[0.14] bg-white/[0.05] text-ink',
  }
  return (
    <div className={cn('rounded-xl border p-4 text-[13px] leading-relaxed', tones[tone], className)}>
      <div className="flex gap-2.5">
        {icon ? <span className="mt-0.5 shrink-0">{icon}</span> : null}
        <div>
          {title ? <p className="font-semibold">{title}</p> : null}
          {children ? <div className={cn(title && 'mt-1', 'opacity-90')}>{children}</div> : null}
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------- page chrome */

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  eyebrow?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('mb-8 flex flex-wrap items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{eyebrow}</p> : null}
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink sm:text-[32px]">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  trend,
  className,
}: {
  label: React.ReactNode
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: React.ReactNode
  trend?: number | null
  tone?: 'brand' | 'blue' | 'mint' | 'coral'
  className?: string
}) {
  return (
    <div className={cn('surface hover-lift p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase leading-4 tracking-[0.12em] text-muted">{label}</p>
        {icon ? <span className="rounded-lg border border-white/[0.07] bg-white/[0.03] p-2 text-muted">{icon}</span> : null}
      </div>
      <p className="mt-3 font-display text-[28px] font-bold leading-none tracking-tight text-ink sm:text-[30px]">{value}</p>
      {typeof trend === 'number' || hint ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          {typeof trend === 'number' ? (
            <span className={cn('font-semibold', trend >= 0 ? 'text-mint' : 'text-coral')}>
              {trend >= 0 ? '+' : ''}
              {trend.toFixed(1)}%
            </span>
          ) : null}
          {hint ? <span>{hint}</span> : null}
        </div>
      ) : null}
    </div>
  )
}

export function InfoRow({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-white/[0.055] py-3 last:border-0">
      <span className="shrink-0 text-xs text-muted">{label}</span>
      <span className="min-w-0 text-right text-[13px] font-medium text-ink">{value}</span>
    </div>
  )
}

export function CopyButton({ value, label = 'Copy', className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = React.useState(false)
  return (
    <button
      type="button"
      className={cn('inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-muted transition-colors hover:bg-white/[0.06] hover:text-ink', className)}
      onClick={async () => {
        try {
          await copyToClipboard(value)
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1600)
        } catch {
          setCopied(false)
        }
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-mint" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? 'Copied' : label}
    </button>
  )
}

export function Pagination({
  page,
  pages,
  onChange,
  total,
}: {
  page: number
  pages: number
  onChange: (page: number) => void
  total?: number
}) {
  if (!pages || pages <= 1) {
    return total ? <p className="text-xs text-muted">{total.toLocaleString('en-US')} records</p> : null
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-muted">
        Page {page} of {pages}
        {typeof total === 'number' ? ` · ${total.toLocaleString('en-US')} records` : ''}
      </p>
      <div className="flex items-center gap-1.5">
        <Button variant="outline" size="icon" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="icon" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

// Re-export for convenience in pages.
export { formatIdr }
