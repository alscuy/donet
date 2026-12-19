import { Suspense, lazy, useEffect } from 'react'
import type { ReactNode } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { PublicLayout } from '@/components/PublicLayout'
import { FullPageLoader, GuestOnly, RequireAuth } from '@/components/guards'
import { useSessionBootstrap } from '@/hooks/useSession'
import { useAuthStore } from '@/stores/auth'

const LandingPage = lazy(() => import('@/pages/public/Landing').then((module) => ({ default: module.LandingPage })))
const DashboardLayout = lazy(() =>
  import('@/components/DashboardLayout').then((module) => ({ default: module.DashboardLayout })),
)
const ExplorePage = lazy(() => import('@/pages/public/Explore').then((module) => ({ default: module.ExplorePage })))
const CreatorPage = lazy(() => import('@/pages/public/Creator').then((module) => ({ default: module.CreatorPage })))
const CheckoutPage = lazy(() => import('@/pages/public/Checkout').then((module) => ({ default: module.CheckoutPage })))
const PassportPage = lazy(() => import('@/pages/public/Passport').then((module) => ({ default: module.PassportPage })))
const LegalPage = lazy(() => import('@/pages/public/Legal').then((module) => ({ default: module.LegalPage })))
const LoginPage = lazy(() => import('@/pages/auth/Auth').then((module) => ({ default: module.LoginPage })))
const RegisterPage = lazy(() => import('@/pages/auth/Auth').then((module) => ({ default: module.RegisterPage })))
const VerifyEmailPage = lazy(() => import('@/pages/auth/Auth').then((module) => ({ default: module.VerifyEmailPage })))
const ForgotPasswordPage = lazy(() => import('@/pages/auth/Auth').then((module) => ({ default: module.ForgotPasswordPage })))
const ResetPasswordPage = lazy(() => import('@/pages/auth/Auth').then((module) => ({ default: module.ResetPasswordPage })))
const OverviewPage = lazy(() => import('@/pages/dashboard/Overview').then((module) => ({ default: module.OverviewPage })))
const DonationsPage = lazy(() => import('@/pages/dashboard/Donations').then((module) => ({ default: module.DonationsPage })))
const SupportersPage = lazy(() => import('@/pages/dashboard/Supporters').then((module) => ({ default: module.SupportersPage })))
const GoalsPage = lazy(() => import('@/pages/dashboard/Goals').then((module) => ({ default: module.GoalsPage })))
const AchievementsPage = lazy(() => import('@/pages/dashboard/Achievements').then((module) => ({ default: module.AchievementsPage })))
const EngagementPage = lazy(() => import('@/pages/dashboard/Engagement').then((module) => ({ default: module.EngagementPage })))
const RecapsPage = lazy(() => import('@/pages/dashboard/Recaps').then((module) => ({ default: module.RecapsPage })))
const MediaPage = lazy(() => import('@/pages/dashboard/Media').then((module) => ({ default: module.MediaPage })))
const PlaylistPage = lazy(() => import('@/pages/dashboard/Playlist').then((module) => ({ default: module.PlaylistPage })))
const OverlaysPage = lazy(() => import('@/pages/dashboard/Overlays').then((module) => ({ default: module.OverlaysPage })))
const WebhooksPage = lazy(() => import('@/pages/dashboard/Webhooks').then((module) => ({ default: module.WebhooksPage })))
const WalletPage = lazy(() => import('@/pages/dashboard/Wallet').then((module) => ({ default: module.WalletPage })))
const NotificationsPage = lazy(() => import('@/pages/dashboard/Notifications').then((module) => ({ default: module.NotificationsPage })))
const SettingsPage = lazy(() => import('@/pages/dashboard/Settings').then((module) => ({ default: module.SettingsPage })))
const ShopPage = lazy(() => import('@/pages/dashboard/Shop').then((module) => ({ default: module.ShopPage })))
const SchedulePage = lazy(() => import('@/pages/dashboard/Schedule').then((module) => ({ default: module.SchedulePage })))
const StreamAlertsPage = lazy(() => import('@/pages/dashboard/StreamAlerts').then((module) => ({ default: module.StreamAlertsPage })))
const AdminOverviewPage = lazy(() => import('@/pages/admin/Overview').then((module) => ({ default: module.AdminOverviewPage })))
const AdminUsersPage = lazy(() => import('@/pages/admin/People').then((module) => ({ default: module.AdminUsersPage })))
const AdminCreatorsPage = lazy(() => import('@/pages/admin/People').then((module) => ({ default: module.AdminCreatorsPage })))
const AdminAccountsPage = lazy(() => import('@/pages/admin/People').then((module) => ({ default: module.AdminAccountsPage })))
const AdminPaymentsPage = lazy(() => import('@/pages/admin/Finance').then((module) => ({ default: module.AdminPaymentsPage })))
const AdminPayoutsPage = lazy(() => import('@/pages/admin/Finance').then((module) => ({ default: module.AdminPayoutsPage })))
const AdminMediaPage = lazy(() => import('@/pages/admin/Moderation').then((module) => ({ default: module.AdminMediaPage })))
const AdminReportsPage = lazy(() => import('@/pages/admin/Moderation').then((module) => ({ default: module.AdminReportsPage })))
const AdminWebhooksPage = lazy(() => import('@/pages/admin/System').then((module) => ({ default: module.AdminWebhooksPage })))
const AdminSettingsPage = lazy(() => import('@/pages/admin/System').then((module) => ({ default: module.AdminSettingsPage })))
const AdminLogsPage = lazy(() => import('@/pages/admin/System').then((module) => ({ default: module.AdminLogsPage })))
const OverlayPage = lazy(() => import('@/pages/overlays/Overlay').then((module) => ({ default: module.OverlayPage })))
const NotFoundPage = lazy(() => import('@/pages/NotFound').then((module) => ({ default: module.NotFoundPage })))

function Page({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<FullPageLoader />}>
      {children}
    </Suspense>
  )
}

function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const element = document.getElementById(hash.slice(1))
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }
    }
    window.scrollTo({ top: 0 })
  }, [pathname, hash])
  return null
}

export function App() {
  const { ready } = useSessionBootstrap()
  const token = useAuthStore((state) => state.token)

  return (
    <>
      <ScrollManager />
      {token && !ready ? (
        <FullPageLoader />
      ) : (
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<Page><LandingPage /></Page>} />
            <Route path="explore" element={<Page><ExplorePage /></Page>} />
            <Route path=":username" element={<Page><CreatorPage /></Page>} />
            <Route path="pay/:reference" element={<Page><CheckoutPage /></Page>} />
            <Route path="receipt/:reference" element={<Page><CheckoutPage receipt /></Page>} />
            <Route path="passport/:id" element={<Page><PassportPage /></Page>} />
            <Route path="legal/:slug" element={<Page><LegalPage /></Page>} />
          </Route>

          <Route path="/overlay/:slug/:token" element={<Page><OverlayPage /></Page>} />

          <Route
            path="/login"
            element={
              <GuestOnly>
                <Page><LoginPage /></Page>
              </GuestOnly>
            }
          />
          <Route
            path="/register"
            element={
              <GuestOnly>
                <Page><RegisterPage /></Page>
              </GuestOnly>
            }
          />
          <Route path="/verify" element={<Page><VerifyEmailPage /></Page>} />
          <Route
            path="/forgot-password"
            element={
              <GuestOnly>
                <Page><ForgotPasswordPage /></Page>
              </GuestOnly>
            }
          />
          <Route path="/reset-password" element={<Page><ResetPasswordPage /></Page>} />

          <Route
            path="/dashboard"
            element={
              <RequireAuth role="USER">
                <Suspense fallback={<FullPageLoader />}>
                  <DashboardLayout />
                </Suspense>
              </RequireAuth>
            }
          >
            <Route index element={<Page><OverviewPage /></Page>} />
            <Route path="donations" element={<Page><DonationsPage /></Page>} />
            <Route path="supporters" element={<Page><SupportersPage /></Page>} />
            <Route path="goals" element={<Page><GoalsPage /></Page>} />
            <Route path="achievements" element={<Page><AchievementsPage /></Page>} />
            <Route path="engagement" element={<Page><EngagementPage /></Page>} />
            <Route path="recaps" element={<Page><RecapsPage /></Page>} />
            <Route path="media" element={<Page><MediaPage /></Page>} />
            <Route path="playlist" element={<Page><PlaylistPage /></Page>} />
            <Route path="overlays" element={<Page><OverlaysPage /></Page>} />
            <Route path="webhooks" element={<Page><WebhooksPage /></Page>} />
            <Route path="wallet" element={<Page><WalletPage /></Page>} />
            <Route path="notifications" element={<Page><NotificationsPage /></Page>} />
            <Route path="settings" element={<Page><SettingsPage /></Page>} />
            <Route path="shop" element={<Page><ShopPage /></Page>} />
            <Route path="schedule" element={<Page><SchedulePage /></Page>} />
            <Route path="stream-alerts" element={<Page><StreamAlertsPage /></Page>} />
          </Route>

          <Route
            path="/admin"
            element={
              <RequireAuth role="ADMIN">
                <Suspense fallback={<FullPageLoader />}>
                  <DashboardLayout />
                </Suspense>
              </RequireAuth>
            }
          >
            <Route index element={<Page><AdminOverviewPage /></Page>} />
            <Route path="users" element={<Page><AdminUsersPage /></Page>} />
            <Route path="creators" element={<Page><AdminCreatorsPage /></Page>} />
            <Route path="payments" element={<Page><AdminPaymentsPage /></Page>} />
            <Route path="payouts" element={<Page><AdminPayoutsPage /></Page>} />
            <Route path="accounts" element={<Page><AdminAccountsPage /></Page>} />
            <Route path="media" element={<Page><AdminMediaPage /></Page>} />
            <Route path="reports" element={<Page><AdminReportsPage /></Page>} />
            <Route path="webhooks" element={<Page><AdminWebhooksPage /></Page>} />
            <Route path="settings" element={<Page><AdminSettingsPage /></Page>} />
            <Route path="logs" element={<Page><AdminLogsPage /></Page>} />
            <Route path="notifications" element={<Page><NotificationsPage /></Page>} />
          </Route>

          <Route path="*" element={<Page><NotFoundPage /></Page>} />
        </Routes>
      )}
      <Toaster theme="dark" position="top-right" richColors closeButton toastOptions={{ style: { background: '#141414', border: '1px solid rgba(255,255,255,.1)', color: '#F4F4F2' } }} />
    </>
  )
}
