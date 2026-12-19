import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, AtSign, Check, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, User } from 'lucide-react'
import { toast } from 'sonner'
import { Logo } from '@/components/Logo'
import { AmbientBackground } from '@/components/AmbientBackground'
import { Alert, Button, Field, Input } from '@/components/ui'
import { api, ApiClientError, errorMessage } from '@/lib/api'
import type { AuthUser } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth'

type AuthResponse = { user: AuthUser; accessToken: string; refreshToken: string }

function destinationFor(user: AuthUser) {
  return user.role === 'ADMIN' ? '/admin' : '/dashboard'
}

function redirectFromState(state: unknown) {
  const from = (state as { from?: unknown } | null)?.from
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : null
}

function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  const reduce = useReducedMotion()
  return (
    <div className="relative min-h-screen overflow-hidden bg-charcoal">
      <AmbientBackground fixed intensity={1.02} light={1} fadeBottom={false} />
      <div className="relative grid min-h-screen lg:grid-cols-[0.95fr_1.05fr]">
        <aside className="relative hidden overflow-hidden border-r border-white/[0.07] p-10 lg:flex lg:flex-col lg:justify-between xl:p-14">
          <div className="pointer-events-none absolute inset-0 line-grid opacity-60" />
          <div className="relative">
            <Logo />
          </div>

          <div className="relative max-w-md">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted">Creator support, live</p>
            <h2 className="mt-5 font-display text-[40px] font-bold leading-[1.06] tracking-[-0.04em] text-ink xl:text-[46px]">
              Support that lands with the moment.
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted">
              One account gives you a creator page, QRIS checkout, media moderation, OBS overlays, goals, and a ledger-backed wallet.
            </p>
            <div className="mt-8 space-y-3">
              {[
                'QRIS payments settle in IDR with clear totals.',
                'OBS overlays connect through private tokens.',
                'Every balance change is written to an immutable ledger.',
              ].map((item) => (
                <div key={item} className="flex items-center gap-3 text-[13px] text-muted">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.04] text-ink">
                    <Check className="h-3 w-3" strokeWidth={2.5} />
                  </span>
                  {item}
                </div>
              ))}
            </div>
          </div>

          <div className="relative max-w-sm rounded-2xl border border-white/[0.08] bg-[#0E0E0E]/70 p-5 backdrop-blur-lg">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
              <div>
                <p className="text-[13px] font-semibold text-ink">Private by default</p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">
                  Public pages never expose supporter emails or payment details. Every balance change stays in your ledger.
                </p>
              </div>
            </div>
          </div>
        </aside>

        <main className="flex min-h-screen flex-col px-5 py-6 sm:px-8">
          <div className="flex items-center justify-between">
            <div className="lg:hidden">
              <Logo />
            </div>
            <Link
              to="/"
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-medium text-muted transition-colors hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to home
            </Link>
          </div>
          <div className="flex flex-1 items-center justify-center py-10">
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-[430px]"
            >
              <div className="mb-8">
                <h1 className="font-display text-[28px] font-bold tracking-[-0.03em] text-ink">{title}</h1>
                <p className="mt-2.5 text-sm leading-relaxed text-muted">{subtitle}</p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-[#0E0E0E]/80 p-6 shadow-card backdrop-blur-xl sm:p-7">
                {children}
              </div>
              {footer ? <div className="mt-6 text-center text-[13px] text-muted">{footer}</div> : null}
            </motion.div>
          </div>
        </main>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------- login */

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const setSession = useAuthStore((state) => state.setSession)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const data = await api.post<AuthResponse>('/auth/login', { email: email.trim(), password })
      setSession(data.accessToken, data.user)
      toast.success(`Welcome back, ${data.user.name.split(' ')[0]}.`)
      const from = redirectFromState(location.state)
      navigate(from || destinationFor(data.user), { replace: true })
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.code === 'EMAIL_NOT_VERIFIED') {
        const details = caught.details as { email?: string; devOtp?: string; cooldownSeconds?: number } | undefined
        toast.info('Verify your email to continue.')
        navigate(`/verify?email=${encodeURIComponent(details?.email ?? email)}&devOtp=${details?.devOtp ?? ''}`)
        return
      }
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to manage your donations, live queue, overlays, and community."
      footer={
        <>
          New to DONET?{' '}
          <Link to="/register" state={location.state} className="font-semibold text-ink underline-offset-4 hover:underline">
            Create a creator account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <Field label="Email">
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@email.com"
              className="pl-10"
            />
          </div>
        </Field>
        <Field label="Password">
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              className="pl-10 pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-ink"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-[13px] font-medium text-muted transition-colors hover:text-ink">
            Forgot your password?
          </Link>
        </div>
        <Button type="submit" className="w-full" loading={loading} rightIcon={<ArrowRight className="h-4 w-4" />}>
          Sign in
        </Button>
      </form>
    </AuthShell>
  )
}

/* ---------------------------------------------------------------- register */

function passwordScore(password: string) {
  let score = 0
  if (password.length >= 8) score += 1
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1
  if (/[0-9]/.test(password)) score += 1
  if (/[^A-Za-z0-9]/.test(password) && password.length >= 10) score += 1
  return score
}

export function RegisterPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ name: '', email: '', username: '', password: '' })
  const [accept, setAccept] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const score = passwordScore(form.password)
  const strengthLabel = ['Too weak', 'Weak', 'Fair', 'Strong', 'Very strong'][score]

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => {
    let value = event.target.value
    if (key === 'username') value = value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 30)
    setForm((previous) => ({ ...previous, [key]: value }))
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setFieldErrors({})
    if (!accept) {
      setError('Please accept the Terms of Service to continue.')
      return
    }
    setLoading(true)
    try {
      const data = await api.post<{ email: string; devOtp?: string; message: string }>('/auth/register', {
        name: form.name.trim(),
        email: form.email.trim(),
        username: form.username.trim(),
        password: form.password,
        acceptTerms: true,
      })
      toast.success('Account created. Check your email for the verification code.')
      navigate(`/verify?email=${encodeURIComponent(data.email)}&devOtp=${data.devOtp ?? ''}`, {
        state: location.state,
      })
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.fields?.length) {
        setFieldErrors(Object.fromEntries(caught.fields.map((field) => [field.path.split('.').pop() ?? field.path, field.message])))
      }
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Create your page"
      subtitle="Free to start. Every new creator account comes with a creator page, overlays, and a wallet."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={location.state} className="font-semibold text-ink underline-offset-4 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" error={fieldErrors.name}>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input required value={form.name} onChange={update('name')} placeholder="Your name" className="pl-10" />
            </div>
          </Field>
          <Field label="Username" hint={`/@${form.username.trim() || 'username'}`} error={fieldErrors.username}>
            <div className="relative">
              <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input required value={form.username} onChange={update('username')} placeholder="username" className="pl-10" />
            </div>
          </Field>
        </div>
        <Field label="Email" error={fieldErrors.email}>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input type="email" required value={form.email} onChange={update('email')} placeholder="you@email.com" className="pl-10" autoComplete="email" />
          </div>
        </Field>
        <Field label="Password" error={fieldErrors.password} hint="At least 8 characters with upper and lower case letters and a number.">
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              type={showPassword ? 'text' : 'password'}
              required
              value={form.password}
              onChange={update('password')}
              placeholder="Create a strong password"
              className="pl-10 pr-10"
              autoComplete="new-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-ink"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {form.password ? (
            <div className="mt-2 flex items-center gap-2">
              <div className="flex flex-1 gap-1">
                {[0, 1, 2, 3].map((index) => (
                  <span
                    key={index}
                    className={cn(
                      'h-1 flex-1 rounded-full transition-colors',
                      index < score ? (score <= 1 ? 'bg-coral' : score === 2 ? 'bg-amber-400' : 'bg-mint') : 'bg-white/[0.08]',
                    )}
                  />
                ))}
              </div>
              <span className="text-xs font-medium text-muted">{strengthLabel}</span>
            </div>
          ) : null}
        </Field>
        <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-relaxed text-muted">
          <input
            type="checkbox"
            checked={accept}
            onChange={(event) => setAccept(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-white/20 bg-transparent accent-white"
          />
          <span>
            I agree to the{' '}
            <Link to="/legal/terms" className="font-semibold text-ink underline-offset-4 hover:underline">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link to="/legal/privacy" className="font-semibold text-ink underline-offset-4 hover:underline">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        <Button type="submit" className="w-full" loading={loading} rightIcon={<ArrowRight className="h-4 w-4" />}>
          Create creator account
        </Button>
      </form>
    </AuthShell>
  )
}

/* ------------------------------------------------------------------ verify */

export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const setSession = useAuthStore((state) => state.setSession)
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [code, setCode] = useState('')
  const [devOtp, setDevOtp] = useState(params.get('devOtp') ?? '')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const data = await api.post<AuthResponse>('/auth/verify-email', { email: email.trim(), code: code.trim() })
      setSession(data.accessToken, data.user)
      toast.success('Email verified. Welcome to DONET.')
      navigate(redirectFromState(location.state) || destinationFor(data.user), { replace: true })
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }

  const resend = async () => {
    setResending(true)
    try {
      const data = await api.post<{ message: string; sent: boolean; devOtp?: string }>('/auth/resend-otp', {
        email: email.trim(),
        purpose: 'EMAIL_VERIFICATION',
      })
      toast.info(data.message)
      if (data.devOtp) setDevOtp(data.devOtp)
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthShell
      title="Verify your email"
      subtitle="Enter the 6-digit code we sent to your inbox. It protects access to your wallet and dashboard."
      footer={
        <>
          Wrong email?{' '}
          <Link to="/register" state={location.state} className="font-semibold text-ink underline-offset-4 hover:underline">
            Start again
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {devOtp ? (
          <Alert tone="warning" title="Development mode">
            OTP code: <span className="font-mono text-sm font-bold tracking-[0.25em]">{devOtp}</span>
            <span className="mt-1 block text-xs opacity-80">Shown only because development OTP exposure is enabled.</span>
          </Alert>
        ) : null}
        <Field label="Email">
          <Input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@email.com" />
        </Field>
        <Field label="Verification code">
          <Input
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className="text-center font-mono text-xl tracking-[0.4em]"
          />
        </Field>
        <Button type="submit" className="w-full" loading={loading} leftIcon={<ShieldCheck className="h-4 w-4" />}>
          Verify & sign in
        </Button>
        <Button type="button" variant="ghost" className="w-full" loading={resending} onClick={resend}>
          Resend code
        </Button>
      </form>
    </AuthShell>
  )
}

/* ------------------------------------------------------------------ forgot */

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [devOtp, setDevOtp] = useState<string | null>(null)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    try {
      const data = await api.post<{ message: string; devOtp?: string }>('/auth/forgot-password', { email: email.trim() })
      setSent(true)
      setDevOtp(data.devOtp ?? null)
      toast.success(data.message)
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your account email. We will send a 6-digit code so you can choose a new password."
      footer={
        <>
          Remembered it?{' '}
          <Link to="/login" className="font-semibold text-ink underline-offset-4 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {sent ? (
        <div className="space-y-4">
          <Alert tone="success" title="Code sent">
            If that email is registered, a reset code is on its way. The code expires quickly and can only be used once.
          </Alert>
          {devOtp ? (
            <Alert tone="warning" title="Development mode">
              Reset code: <span className="font-mono text-sm font-bold tracking-[0.25em]">{devOtp}</span>
            </Alert>
          ) : null}
          <Button
            className="w-full"
            onClick={() => navigate(`/reset-password?email=${encodeURIComponent(email)}${devOtp ? `&devOtp=${devOtp}` : ''}`)}
            rightIcon={<ArrowRight className="h-4 w-4" />}
          >
            Continue to new password
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Registered email">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@email.com" className="pl-10" />
            </div>
          </Field>
          <Button type="submit" className="w-full" loading={loading} leftIcon={<KeyRound className="h-4 w-4" />}>
            Send reset code
          </Button>
        </form>
      )}
    </AuthShell>
  )
}

/* ------------------------------------------------------------------- reset */

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const devOtp = params.get('devOtp')
  const score = useMemo(() => passwordScore(password), [password])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (password !== confirm) {
      setError('The passwords do not match.')
      return
    }
    setLoading(true)
    try {
      await api.post('/auth/reset-password', { email: email.trim(), code: code.trim(), password })
      toast.success('Password updated. You can sign in now.')
      navigate('/login', { replace: true })
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Enter the reset code from your email, then create a strong new password."
      footer={
        <>
          <Link to="/login" className="font-semibold text-ink underline-offset-4 hover:underline">
            Back to sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {devOtp ? (
          <Alert tone="warning" title="Development mode">
            Reset code: <span className="font-mono text-sm font-bold tracking-[0.25em]">{devOtp}</span>
          </Alert>
        ) : null}
        <Field label="Email">
          <Input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@email.com" />
        </Field>
        <Field label="Reset code">
          <Input
            inputMode="numeric"
            maxLength={6}
            required
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className="text-center font-mono text-lg tracking-[0.4em]"
          />
        </Field>
        <Field label="New password" hint="At least 8 characters with upper and lower case letters and a number.">
          <Input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="New password" autoComplete="new-password" />
          {password ? (
            <div className="mt-2 flex gap-1">
              {[0, 1, 2, 3].map((index) => (
                <span key={index} className={cn('h-1 flex-1 rounded-full', index < score ? (score <= 1 ? 'bg-coral' : score === 2 ? 'bg-amber-400' : 'bg-mint') : 'bg-white/[0.08]')} />
              ))}
            </div>
          ) : null}
        </Field>
        <Field label="Confirm password">
          <Input type="password" required value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder="Repeat new password" autoComplete="new-password" />
        </Field>
        <Button type="submit" className="w-full" loading={loading}>
          Save new password
        </Button>
      </form>
    </AuthShell>
  )
}
