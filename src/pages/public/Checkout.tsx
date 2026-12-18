import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { motion, useReducedMotion } from 'framer-motion'
import { toast } from 'sonner'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  Lock,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react'
import { PublicContainer } from '@/components/PublicLayout'
import { AmbientBackground } from '@/components/AmbientBackground'
import {
  Alert,
  Avatar,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CopyButton,
  EmptyState,
  InfoRow,
  Skeleton,
  buttonClasses,
} from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import type { CurrencyCode } from '@/lib/types'
import { cn, formatDateTime, formatIdr, formatMoney } from '@/lib/utils'

type CheckoutData = {
  reference: string
  status: string
  donorName: string
  isAnonymous: boolean
  amountIdr: number
  originalAmount: number
  originalCurrency: CurrencyCode
  exchangeRate: number
  message: string | null
  createdAt: string
  paidAt: string | null
  expiresAt: string
  payment: {
    provider: string
    providerRef: string
    status: string
    qrString: string | null
    qrUrl: string | null
    amount: number
    expiresAt: string
    paidAt: string | null
    sandbox: boolean
  }
  creator: { username: string; displayName: string; avatarUrl: string | null }
}

function useCountdown(target: string | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!target) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [target])
  const remaining = target ? Math.max(0, new Date(target).getTime() - now) : 0
  const minutes = Math.floor(remaining / 60000)
  const seconds = Math.floor((remaining % 60000) / 1000)
  return { remaining, label: `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}` }
}

export function CheckoutPage({ receipt = false }: { receipt?: boolean }) {
  const { reference = '' } = useParams()
  const queryClient = useQueryClient()
  const reduce = useReducedMotion()
  const [confirming, setConfirming] = useState(false)

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['checkout', reference],
    queryFn: () => api.get<CheckoutData>(`/public/donations/${reference}`),
    enabled: Boolean(reference),
    refetchInterval: (query) => (query.state.data?.status === 'PENDING' ? 4000 : false),
  })

  const isPending = data?.status === 'PENDING'
  const isPaid = data?.status === 'PAID'
  const isDead = data ? ['EXPIRED', 'FAILED', 'REFUNDED'].includes(data.status) : false
  const { remaining, label } = useCountdown(isPending ? data?.expiresAt ?? null : null)

  const confirmPayment = async () => {
    if (!data) return
    setConfirming(true)
    try {
      await api.post(`/public/donations/${data.reference}/confirm`)
      toast.success('Payment confirmed! Thank you for your support.')
      await queryClient.invalidateQueries({ queryKey: ['checkout', reference] })
      await refetch()
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setConfirming(false)
    }
  }

  if (isLoading) return <CheckoutSkeleton />

  if (error || !data) {
    return (
      <PublicContainer className="py-20">
        <EmptyState
          icon={<QrCode className="h-5 w-5" />}
          title="Payment not found"
          description="This payment reference is invalid or no longer available. Check that you opened the right link."
          action={
            <Link to="/explore" className={buttonClasses('primary', 'sm')}>
              Explore creators
            </Link>
          }
        />
      </PublicContainer>
    )
  }

  const tone = isPaid ? 'paid' : isDead ? 'dead' : 'pending'

  return (
    <div className="relative pb-20 pt-8 print:pt-0">
      {isPaid ? <AmbientBackground intensity={0.9} light={1.05} fadeBottom={false} className="opacity-90" /> : null}
      <PublicContainer className="relative">
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            to={`/@${data.creator.username}`}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to @{data.creator.username}
          </Link>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset',
                isPaid
                  ? 'bg-mint/[0.1] text-[#9ADBBF] ring-mint/[0.24]'
                  : isDead
                    ? 'bg-coral/[0.1] text-[#E9A9A1] ring-coral/[0.24]'
                    : 'bg-white/[0.06] text-ink ring-white/[0.14]',
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', isPaid ? 'bg-mint' : isDead ? 'bg-coral' : 'animate-pulse bg-ink')} />
              {isPaid ? 'Payment confirmed' : isDead ? 'Session ended' : 'Awaiting payment'}
            </span>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
          <Card className="overflow-hidden">
            <div className="relative border-b border-white/[0.06] px-5 py-6 sm:px-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted">
                    {receipt || isPaid ? 'Receipt' : 'QRIS checkout'} · {data.reference}
                  </p>
                  <h1 className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-ink sm:text-[28px]">
                    {isPaid
                      ? 'Thank you — your support is recorded.'
                      : isDead
                        ? 'This payment window has closed.'
                        : 'Scan to complete your support.'}
                  </h1>
                  <p className="mt-2 max-w-md text-[12px] leading-relaxed text-muted">
                    {isPaid
                      ? 'Your payment is confirmed. The amount has been added to the creator’s ledger.'
                      : isDead
                        ? 'This transaction can no longer be paid. Start a new donation from the creator page.'
                        : 'Scan the QRIS code with ShopeePay, then tap Already Pay below to confirm your support.'}
                  </p>
                </div>
                <span
                  className={cn(
                    'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border',
                    tone === 'paid'
                      ? 'border-mint/25 bg-mint/[0.1] text-mint'
                      : tone === 'dead'
                        ? 'border-coral/25 bg-coral/[0.1] text-coral'
                        : 'border-white/[0.12] bg-white/[0.04] text-ink',
                  )}
                >
                  {isPaid ? <CheckCircle2 className="h-5 w-5" /> : isDead ? <XCircle className="h-5 w-5" /> : <QrCode className="h-5 w-5" />}
                </span>
              </div>
            </div>

            <div className="grid gap-6 p-5 sm:grid-cols-[minmax(0,250px)_1fr] sm:p-7">
              <div>
                {isPending && data.payment.qrString ? (
                  <motion.div
                    initial={reduce ? false : { opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                    className="rounded-2xl bg-white p-4 shadow-[0_24px_70px_-30px_rgba(255,255,255,0.35)]"
                  >
                    {data.payment.qrUrl && (data.payment.qrUrl.includes('/qris/dynamic') || /\.(jpg|jpeg|png|webp)(\?|$)/i.test(data.payment.qrUrl)) ? (
                      <img src={data.payment.qrUrl} alt="QRIS payment code" className="h-auto w-full rounded-lg object-contain" />
                    ) : (
                      <QRCodeSVG value={data.payment.qrString} className="h-auto w-full" size={220} level="H" />
                    )}
                  </motion.div>
                ) : isPaid ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-mint/20 bg-mint/[0.05] px-4 py-9 text-center">
                    <motion.span
                      initial={reduce ? false : { scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                      className="flex h-14 w-14 items-center justify-center rounded-full bg-mint/15 text-mint"
                    >
                      <CheckCircle2 className="h-7 w-7" />
                    </motion.span>
                    <p className="mt-3 text-xs font-semibold text-ink">Paid</p>
                    <p className="mt-1 text-[10px] text-muted">{data.paidAt ? formatDateTime(data.paidAt) : 'Confirmed'}</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-coral/20 bg-coral/[0.05] px-4 py-9 text-center">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-coral/15 text-coral">
                      <XCircle className="h-7 w-7" />
                    </span>
                    <p className="mt-3 text-xs font-semibold text-ink">{data.status === 'EXPIRED' ? 'QR expired' : 'Payment failed'}</p>
                    <Link to={`/@${data.creator.username}`} className="mt-3 text-[10px] font-semibold text-ink underline underline-offset-2">
                      Start a new donation
                    </Link>
                  </div>
                )}

                {isPending ? (
                  <div className="mt-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 text-center">
                    <p className="flex items-center justify-center gap-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
                      <Clock3 className="h-3 w-3" />
                      Expires in
                    </p>
                    <p
                      className={cn(
                        'mt-0.5 font-mono text-xl font-bold tabular-nums',
                        remaining < 60000 ? 'text-coral' : 'text-ink',
                      )}
                    >
                      {label}
                    </p>
                  </div>
                ) : null}

                {isPending ? (
                  <div className="no-print mt-3 rounded-xl border border-[#EE4D2D]/30 bg-[#EE4D2D]/[0.07] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#FF886B]">
                        <Smartphone className="h-3.5 w-3.5" />
                        ShopeePay · QRIS
                      </span>
                      <span className="rounded-full bg-[#EE4D2D]/20 px-2 py-0.5 text-[9px] font-semibold text-[#FFB29F]">
                        Instant
                      </span>
                    </div>
                    <p className="mt-1.5 text-[10px] leading-relaxed text-ink/75">
                      Pay via ShopeePay or any QRIS app, then tap the button below to confirm.
                    </p>
                    <Button
                      variant="primary"
                      size="sm"
                      className="mt-3 w-full bg-[#EE4D2D] text-white hover:bg-[#d94122]"
                      loading={confirming}
                      onClick={confirmPayment}
                      leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    >
                      Already Pay
                    </Button>
                  </div>
                ) : null}
              </div>

              <div className="min-w-0">
                <div className="rounded-xl border border-white/[0.07] bg-[#0E0E0E] p-4">
                  <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">Total due</p>
                  <p className="mt-1 font-display text-[28px] font-extrabold tracking-tight text-ink">{formatIdr(data.amountIdr)}</p>
                  {data.originalCurrency !== 'IDR' ? (
                    <p className="mt-1 text-[10px] text-muted">
                      {formatMoney(data.originalAmount, data.originalCurrency)} · 1 {data.originalCurrency} ={' '}
                      {formatIdr(data.exchangeRate)}
                    </p>
                  ) : null}
                  <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3 text-[10px]">
                    <span className="text-muted">Method</span>
                    <span className="font-semibold text-ink">QRIS · ShopeePay</span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <Avatar src={data.creator.avatarUrl} name={data.creator.displayName} size={34} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-semibold text-ink">{data.creator.displayName}</p>
                    <p className="text-[9px] text-muted">@{data.creator.username}</p>
                  </div>
                  <Link
                    to={`/@${data.creator.username}`}
                    className="no-print inline-flex items-center gap-1 rounded-lg border border-white/[0.08] px-2 py-1.5 text-[9px] font-semibold text-muted hover:text-ink"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Page
                  </Link>
                </div>

                <div className="mt-4">
                  <InfoRow label="Reference" value={<CopyButton value={data.reference} label={data.reference.slice(0, 18)} />} />
                  <InfoRow label="Supporter" value={data.isAnonymous ? 'Anonymous' : data.donorName} />
                  <InfoRow label="Created" value={formatDateTime(data.createdAt)} />
                  {data.paidAt ? <InfoRow label="Paid" value={formatDateTime(data.paidAt)} /> : null}
                  {data.message ? (
                    <InfoRow label="Message" value={<span className="line-clamp-3 max-w-[220px] italic">“{data.message}”</span>} />
                  ) : null}
                </div>

                {isPaid ? (
                  <div className="no-print mt-5 flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => window.print()} leftIcon={<Printer className="h-3.5 w-3.5" />}>
                      Print receipt
                    </Button>
                    {data.payment.qrUrl ? (
                      <a
                        href={data.payment.qrUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={buttonClasses('secondary', 'sm')}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Gateway QR
                      </a>
                    ) : null}
                    <Link to={`/@${data.creator.username}`} className={buttonClasses('primary', 'sm')}>
                      Support again
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ) : null}
              </div>
            </div>

            {isPending ? (
              <div className="border-t border-white/[0.06] px-5 py-3.5 sm:px-7">
                <div className="flex items-center gap-2.5 text-[10px] text-muted">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/60 opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-ink" />
                  </span>
                  Watching for payment confirmation…
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    className="ml-auto inline-flex items-center gap-1 font-semibold text-muted transition-colors hover:text-ink disabled:opacity-50"
                    disabled={isFetching}
                  >
                    <RefreshCw className={cn('h-3 w-3', isFetching && 'animate-spin')} />
                    Refresh
                  </button>
                </div>
              </div>
            ) : null}
          </Card>

          <aside className="space-y-4">
            {isPending ? (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <QrCode className="h-4 w-4 text-muted" />
                    How to pay
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-3">
                  <ol className="space-y-3">
                    {[
                      'Open any banking or e-wallet app that supports QRIS.',
                      'Scan the code with your camera, or save it and upload it from your gallery.',
                      'Check that the amount and merchant name match before confirming.',
                      'This page updates by itself once the payment is verified.',
                    ].map((step, index) => (
                      <li key={step} className="flex gap-3">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.04] font-mono text-[9px] font-bold text-ink">
                          {index + 1}
                        </span>
                        <span className="text-[11px] leading-relaxed text-muted">{step}</span>
                      </li>
                    ))}
                  </ol>
                  {data.payment.qrString ? (
                    <CopyButton value={data.payment.qrString} label="Copy QRIS payload" className="mt-4" />
                  ) : null}
                </CardContent>
              </Card>
            ) : null}

            <Card>
              <CardContent>
                <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                  <ShieldCheck className="h-3.5 w-3.5 text-mint" />
                  Why this is safe
                </p>
                <ul className="mt-3.5 space-y-2.5">
                  {[
                    'QRIS payments are always processed in Indonesian Rupiah.',
                    'Status comes from signed gateway webhooks, not from the back button.',
                    'Every transaction is written to the creator’s ledger.',
                    'Supporter email addresses are never published.',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-[11px] leading-relaxed text-muted">
                      <Lock className="mt-0.5 h-3 w-3 shrink-0 text-mint" />
                      {item}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Alert tone="info" title="Do not pay twice">
              If the QR code expires, do not reuse the old image. Start a new donation so the reference and amount match the
              webhook.
            </Alert>

            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 text-[10px] leading-relaxed text-muted print-only">
              DONET receipt · {data.reference} · {formatDateTime(data.createdAt)}
            </div>
          </aside>
        </div>

        <p className="mt-6 text-center text-[10px] text-muted/70">
          DONET never asks for an OTP or password on a payment page. Currency estimates are stored per transaction; final
          settlement is in IDR.
        </p>
      </PublicContainer>
    </div>
  )
}

function CheckoutSkeleton() {
  return (
    <PublicContainer className="py-10">
      <div className="grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
        <Skeleton className="h-[520px] w-full rounded-2xl" />
        <div className="space-y-4">
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      </div>
    </PublicContainer>
  )
}
