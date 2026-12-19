import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, ArrowUpRight, Menu, ShieldCheck, X } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Avatar, buttonClasses } from '@/components/ui'
import { AmbientBackground } from '@/components/AmbientBackground'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth'

const navItems = [
  { to: '/#product', label: 'Product' },
  { to: '/#features', label: 'Features' },
  { to: '/#creators', label: 'For Creators' },
  { to: '/explore', label: 'Explore' },
]

function isSectionActive(location: ReturnType<typeof useLocation>, to: string) {
  if (to.startsWith('/#')) return location.pathname === '/' && location.hash === to.slice(1)
  return location.pathname === to || location.pathname.startsWith(`${to}/`)
}

export function PublicLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const location = useLocation()
  const user = useAuthStore((state) => state.user)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname, location.hash])

  const dashboardPath = user?.role === 'ADMIN' ? '/admin' : '/dashboard'

  return (
    <div className="relative flex min-h-screen flex-col">
      <AmbientBackground fixed intensity={1.05} light={1.1} />

      <header
        className={cn(
          'sticky top-0 z-40 transition-all duration-500',
          scrolled
            ? 'border-b border-white/[0.07] bg-[#0A0A0A]/78 backdrop-blur-2xl'
            : 'border-b border-transparent bg-transparent',
        )}
      >
        <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-9">
            <Logo />
            <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'relative rounded-lg px-3.5 py-2 text-sm font-medium transition-colors duration-200',
                    isSectionActive(location, item.to) ? 'text-ink' : 'text-muted hover:text-ink',
                  )}
                >
                  {item.label}
                  {isSectionActive(location, item.to) ? (
                    <motion.span
                      layoutId="public-nav-dot"
                      className="absolute inset-x-3.5 -bottom-[1px] h-px bg-ink/80"
                      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    />
                  ) : null}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="hidden items-center gap-2.5 sm:flex">
            {user ? (
              <>
                <Link to={dashboardPath} className={buttonClasses('secondary', 'sm')}>
                  Dashboard
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to={user.role === 'ADMIN' ? '/admin/settings' : '/dashboard/settings'}
                  className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] py-1 pl-1 pr-3 transition-colors hover:border-white/[0.16] hover:bg-white/[0.06]"
                >
                  <Avatar src={user.avatarUrl} name={user.name} size={28} />
                  <span className="max-w-[140px] truncate text-xs font-semibold text-ink">{user.name}</span>
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="px-3.5 py-2 text-sm font-medium text-muted transition-colors hover:text-ink">
                  Sign in
                </Link>
                <Link to="/register" className={buttonClasses('primary', 'sm')}>
                  Get started
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((value) => !value)}
            className="rounded-xl border border-white/[0.1] bg-white/[0.03] p-2 text-ink transition-colors hover:bg-white/[0.07] lg:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        <AnimatePresence>
          {menuOpen ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden border-t border-white/[0.07] bg-[#0A0A0A]/95 backdrop-blur-2xl lg:hidden"
            >
              <div className="mx-auto max-w-[1240px] px-5 py-4 sm:px-8">
                <nav className="flex flex-col" aria-label="Mobile">
                  {navItems.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMenuOpen(false)}
                      className={cn(
                        'border-b border-white/[0.05] py-3 text-sm font-medium transition-colors hover:text-ink',
                        isSectionActive(location, item.to) ? 'text-ink' : 'text-ink/75',
                      )}
                    >
                      {item.label}
                    </Link>
                  ))}
                </nav>
                <div className="mt-5 flex flex-col gap-2">
                  {user ? (
                    <>
                      <div className="mb-1 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                        <Avatar src={user.avatarUrl} name={user.name} size={34} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                          <p className="truncate text-xs text-muted">{user.email}</p>
                        </div>
                      </div>
                      <Link to={dashboardPath} className={buttonClasses('primary', 'md')} onClick={() => setMenuOpen(false)}>
                        Open dashboard
                      </Link>
                      <Link
                        to={user.role === 'ADMIN' ? '/admin/settings' : '/dashboard/settings'}
                        className={buttonClasses('outline', 'md')}
                        onClick={() => setMenuOpen(false)}
                      >
                        Account settings
                      </Link>
                    </>
                  ) : (
                    <>
                      <Link to="/login" className={buttonClasses('outline', 'md')} onClick={() => setMenuOpen(false)}>
                        Sign in
                      </Link>
                      <Link to="/register" className={buttonClasses('primary', 'md')} onClick={() => setMenuOpen(false)}>
                        Get started
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="relative mt-8 border-t border-white/[0.07] bg-[#080808]/70 backdrop-blur-xl">
        <div className="mx-auto max-w-[1240px] px-5 py-12 sm:px-8 sm:py-14">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.7fr_1fr_1fr_1fr]">
            <div>
              <Logo />
              <p className="mt-5 max-w-xs text-sm leading-relaxed text-muted">
                A live support platform for creators. Every contribution is recorded, every payment is verified, and every payout is traceable.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-muted">
                <ShieldCheck className="h-4 w-4 text-mint" />
                QRIS · Ledger-backed · Signed webhooks
              </div>
            </div>
            <FooterColumn
              title="Product"
              links={[
                { label: 'Overview', to: '/#product' },
                { label: 'Features', to: '/#features' },
                { label: 'OBS overlays', to: '/#features' },
                { label: 'Explore creators', to: '/explore' },
              ]}
            />
            <FooterColumn
              title="Creators"
              links={[
                { label: 'Create your page', to: '/register' },
                { label: 'Donation flow', to: '/#how' },
                { label: 'Payouts & ledger', to: '/#faq' },
                { label: 'Sign in', to: '/login' },
              ]}
            />
            <FooterColumn
              title="Legal"
              links={[
                { label: 'Terms of service', to: '/legal/terms' },
                { label: 'Privacy policy', to: '/legal/privacy' },
                { label: 'Refund policy', to: '/legal/refund' },
                { label: 'Contact', to: '/legal/contact' },
              ]}
            />
          </div>
          <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-6">
            <p className="text-xs text-muted">© {new Date().getFullYear()} DONET. Built for creators and their communities.</p>
            <p className="text-xs text-muted/70">QRIS payments settle in Indonesian Rupiah.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}

function FooterColumn({ title, links }: { title: string; links: Array<{ label: string; to: string }> }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/70">{title}</p>
      <ul className="mt-4 space-y-2.5">
        {links.map((link) => (
          <li key={link.label}>
            <Link to={link.to} className="text-sm text-muted transition-colors hover:text-ink">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function PublicContainer({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-[1240px] px-5 sm:px-8', className)}>{children}</div>
}
