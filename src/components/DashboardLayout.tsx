import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  BadgeCheck,
  Banknote,
  Bell,
  CalendarDays,
  ChevronDown,
  Clapperboard,
  CreditCard,
  ExternalLink,
  Flag,
  HandCoins,
  Landmark,
  Layers,
  LayoutDashboard,
  ListMusic,
  LogOut,
  Menu,
  ScrollText,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Target,
  Trophy,
  Users,
  Wallet,
  Webhook,
  X,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Avatar, Badge, buttonClasses } from '@/components/ui'
import { NotificationBell } from '@/components/NotificationBell'
import { useAuthStore } from '@/stores/auth'
import { useDashboardRealtime, useLogout } from '@/hooks/useDashboardSession'
import { cn } from '@/lib/utils'

type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; end?: boolean }
type NavGroup = { title: string; items: NavItem[] }

const creatorNav: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/dashboard/donations', label: 'Donations', icon: HandCoins },
      { to: '/dashboard/supporters', label: 'Supporters', icon: Users },
    ],
  },
  {
    title: 'Growth',
    items: [
      { to: '/dashboard/goals', label: 'Goals & milestones', icon: Target },
      { to: '/dashboard/achievements', label: 'Achievements', icon: Trophy },
      { to: '/dashboard/engagement', label: 'Engagement', icon: Sparkles },
      { to: '/dashboard/recaps', label: 'Stream recaps', icon: Clapperboard },
      { to: '/dashboard/shop', label: 'Shop', icon: ShoppingBag },
      { to: '/dashboard/schedule', label: 'Schedule', icon: CalendarDays },
    ],
  },
  {
    title: 'Live studio',
    items: [
      { to: '/dashboard/media', label: 'Media share', icon: Clapperboard },
      { to: '/dashboard/playlist', label: 'Playlist', icon: ListMusic },
      { to: '/dashboard/stream-alerts', label: 'Stream alerts', icon: Bell },
      { to: '/dashboard/overlays', label: 'Overlay studio', icon: Layers },
      { to: '/dashboard/webhooks', label: 'Webhooks', icon: Webhook },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/dashboard/wallet', label: 'Wallet & payouts', icon: Wallet },
      { to: '/dashboard/notifications', label: 'Notifications', icon: Bell },
      { to: '/dashboard/settings', label: 'Settings', icon: Settings },
    ],
  },
]

const adminNav: NavGroup[] = [
  {
    title: 'Operations',
    items: [
      { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/admin/users', label: 'Users', icon: Users },
      { to: '/admin/creators', label: 'Creators', icon: BadgeCheck },
    ],
  },
  {
    title: 'Finance',
    items: [
      { to: '/admin/payments', label: 'Payments', icon: CreditCard },
      { to: '/admin/payouts', label: 'Payouts', icon: Banknote },
      { to: '/admin/accounts', label: 'Bank accounts', icon: Landmark },
    ],
  },
  {
    title: 'Moderation',
    items: [
      { to: '/admin/media', label: 'Media queue', icon: ShieldAlert },
      { to: '/admin/reports', label: 'Reports', icon: Flag },
    ],
  },
  {
    title: 'System',
    items: [
      { to: '/admin/webhooks', label: 'Webhooks', icon: Webhook },
      { to: '/admin/settings', label: 'Settings', icon: Settings },
      { to: '/admin/logs', label: 'Activity log', icon: ScrollText },
      { to: '/admin/notifications', label: 'Notifications', icon: Bell },
    ],
  },
]

export function DashboardLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const user = useAuthStore((state) => state.user)
  const logout = useLogout()
  const navigate = useNavigate()
  const location = useLocation()
  useDashboardRealtime()

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [mobileOpen])

  const isAdmin = user?.role === 'ADMIN'
  const nav = isAdmin ? adminNav : creatorNav
  const flat = nav.flatMap((group) => group.items)
  const active =
    flat.find((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to))) ?? flat[0]
  const publicPath = user?.creator?.username ? `/@${user.creator.username}` : '/explore'

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo />
        <button
          type="button"
          className="rounded-lg p-1.5 text-muted hover:text-ink lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mx-4 mb-4 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2">
        <span className={cn('h-1.5 w-1.5 rounded-full', isAdmin ? 'bg-coral' : 'bg-mint')} />
        <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
          {isAdmin ? 'Admin workspace' : 'Creator workspace'}
        </span>
      </div>

      <nav className="hide-scrollbar flex-1 overflow-y-auto px-3 pb-4">
        {nav.map((group) => (
          <div key={group.title} className="mb-5">
            <p className="mb-2 px-3 text-[11px] font-semibold tracking-[0.02em] text-muted/70">{group.title}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors',
                        isActive ? 'bg-white/[0.07] text-ink' : 'text-muted hover:bg-white/[0.04] hover:text-ink',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive ? <span className="absolute inset-y-2.5 left-0 w-0.5 rounded-full bg-[#F4F4F2]" /> : null}
                        <Icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-ink' : 'text-muted/80 group-hover:text-ink')} />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-2.5 border-t border-white/[0.06] p-3">
        {!isAdmin && user?.creator ? (
          <Link
            to={publicPath}
            target="_blank"
            className="block rounded-xl border border-white/[0.08] bg-white/[0.04] p-3 transition-colors hover:border-white/[0.16] hover:bg-white/[0.07]"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Donation page</p>
              <ExternalLink className="h-3.5 w-3.5 text-muted" />
            </div>
            <p className="mt-1.5 truncate text-[13px] font-semibold text-ink">@{user.creator.username}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">Share it with viewers while you are live.</p>
          </Link>
        ) : (
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-3">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Admin support
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Every financial action is written to the activity log and ledger.
            </p>
          </div>
        )}
        <p className="px-1 text-[11px] text-muted/60">DONET v1.0 · Ledger-backed</p>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[#0A0A0A]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[236px] border-r border-white/[0.06] bg-[#0D0D0D] lg:block">{sidebar}</aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu overlay"
          />
          <aside className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] border-r border-white/[0.08] bg-[#0D0D0D] shadow-card">{sidebar}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[236px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#0A0A0A]/85 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-white/[0.08] p-2 text-muted transition-colors hover:text-ink lg:hidden"
              aria-label="Open menu"
              aria-expanded={mobileOpen}
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold text-ink">{active?.label ?? 'Dashboard'}</p>
              <p className="hidden truncate text-xs text-muted sm:block">
                {isAdmin
                  ? 'Platform operations'
                  : `Welcome back, ${user?.creator?.displayName ?? user?.name ?? 'Creator'}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isAdmin ? (
              <Link to={publicPath} target="_blank" className={cn(buttonClasses('outline', 'sm'), 'hidden sm:inline-flex')}>
                <ExternalLink className="h-3.5 w-3.5" />
                Creator page
              </Link>
            ) : null}
            <NotificationBell />
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] py-1 pl-1 pr-2.5 transition-colors hover:bg-white/[0.07]"
                >
                  <Avatar src={user?.avatarUrl} name={user?.name} size={30} />
                  <span className="hidden max-w-[140px] truncate text-xs font-semibold text-ink sm:block">{user?.name}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={8}
                  className="z-50 w-60 rounded-xl border border-white/[0.1] bg-[#141414] p-1.5 shadow-card"
                >
                  <div className="border-b border-white/[0.07] px-3 py-2.5">
                    <p className="truncate text-[13px] font-semibold text-ink">{user?.name}</p>
                    <p className="truncate text-xs text-muted">{user?.email}</p>
                    <Badge tone={isAdmin ? 'coral' : 'brand'} className="mt-2">
                      {isAdmin ? 'Administrator' : 'Creator'}
                    </Badge>
                  </div>
                  <DropdownMenu.Item
                    className="mt-1 cursor-pointer rounded-lg px-3 py-2.5 text-[13px] font-medium text-muted outline-none data-[highlighted]:bg-white/[0.06] data-[highlighted]:text-ink"
                    onSelect={() => navigate(isAdmin ? '/admin/settings' : '/dashboard/settings')}
                  >
                    Account settings
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    className="cursor-pointer rounded-lg px-3 py-2.5 text-[13px] font-medium text-muted outline-none data-[highlighted]:bg-white/[0.06] data-[highlighted]:text-ink"
                    onSelect={() => navigate(isAdmin ? '/admin/logs' : '/dashboard/webhooks')}
                  >
                    {isAdmin ? 'Activity log' : 'API & webhooks'}
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="my-1 h-px bg-white/[0.07]" />
                  <DropdownMenu.Item
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-[13px] font-semibold text-coral outline-none data-[highlighted]:bg-coral/10"
                    onSelect={() => void logout()}
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </header>

        <main className="relative min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="relative mx-auto w-full max-w-[1200px] animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
