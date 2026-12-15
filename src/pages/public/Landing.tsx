import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ArrowUpRight, Check, Image as ImageIcon, ListMusic, Plus, QrCode, Radio, Target, Trophy } from 'lucide-react'
import { Marquee, Reveal, StaggerGroup, StaggerItem } from '@/components/motion'
import { buttonClasses } from '@/components/ui'
import { LogoMark } from '@/components/Logo'
import { cn } from '@/lib/utils'

const marqueeItems = [
  'QRIS payments',
  'Media sharing',
  'OBS overlays',
  'Smart queue',
  'Goals & milestones',
  'Supporter achievements',
  'Community challenges',
  'Stream recaps',
]

const steps = [
  {
    number: '01',
    title: 'Claim your handle',
    body: 'Create your account and get a public page at /@username. Add a bio, links, and a goal so people know what they are supporting.',
  },
  {
    number: '02',
    title: 'Share one link',
    body: 'Put your DONET page in your bio, stream description, or live chat. Viewers can support you without creating an account.',
  },
  {
    number: '03',
    title: 'Viewers pay with QRIS',
    body: 'Every checkout is a dynamic QRIS code in Indonesian Rupiah. Foreign currency amounts are shown as clear estimates, never charged directly.',
  },
  {
    number: '04',
    title: 'Go live with the moment',
    body: 'Donations trigger alerts, update goals, and enter the media queue. Your OBS overlays update in real time over Socket.IO.',
  },
]

const features = [
  {
    number: '01',
    title: 'QRIS checkout',
    body: 'One payment method, handled properly. Dynamic QRIS codes, verified webhook signatures, expired-payment handling, and multi-currency estimates stored with each transaction.',
    icon: QrCode,
    tag: 'Payments',
  },
  {
    number: '02',
    title: 'Media from anyone',
    body: 'Viewers can upload images and short videos from their device or share YouTube, Shorts, and TikTok links. Every attachment waits for your approval before it reaches the queue.',
    icon: ImageIcon,
    tag: 'Media share',
  },
  {
    number: '03',
    title: 'OBS overlays that just work',
    body: 'Alerts, goals, media players, recent supporters, top supporters, and leaderboards as transparent browser sources. Change the look, copy the URL, add it to OBS.',
    icon: Radio,
    tag: 'Live studio',
  },
  {
    number: '04',
    title: 'Goals with milestones',
    body: 'Run a funding goal for a project, equipment, or a community target. Milestones celebrate progress on stream and in the dashboard as the total grows.',
    icon: Target,
    tag: 'Growth',
  },
  {
    number: '05',
    title: 'Smart media queue',
    body: 'Approved media enters an ordered queue with now-playing controls. Prioritise higher donations, pause, skip, replay, or move items before they go live.',
    icon: ListMusic,
    tag: 'Moderation',
  },
  {
    number: '06',
    title: 'Supporters worth remembering',
    body: 'Supporters earn levels and achievements such as First Support, Goal Breaker, and Community Legend. Their public passport shows contributions without exposing private details.',
    icon: Trophy,
    tag: 'Community',
  },
]

const faqs = [
  {
    q: 'Which payment methods does DONET support?',
    a: 'QRIS only. Every donation creates a dynamic QRIS code through KiPay and is settled in Indonesian Rupiah. Donors can view amounts in IDR, USD, MYR, SGD, EUR, GBP, or JPY, but the payment itself is always charged in IDR with the applied exchange rate stored on the transaction.',
  },
  {
    q: 'Do viewers need an account to donate?',
    a: 'No. Viewers open your public page, enter their name or stay anonymous, choose an amount, and pay with their preferred QRIS-enabled banking or e-wallet app. Signing in is only required for creators and administrators.',
  },
  {
    q: 'How are media attachments moderated?',
    a: 'Every image, video, or media link submitted with a donation starts as pending. You can preview, approve, or reject it from the Media Share dashboard. Only approved media enters the smart queue and OBS overlay.',
  },
  {
    q: 'Is the QR code in my dashboard a payment code?',
    a: 'No. The downloadable QR code on your dashboard points to your public DONET page so people can find and share it. The payment QRIS is generated separately by the payment gateway for each checkout.',
  },
  {
    q: 'How do payouts work?',
    a: 'Paid donations are recorded in an immutable ledger. After the payment settles, the net balance becomes available in your wallet. You can request a withdrawal to a saved payout account, and every status change is recorded and visible.',
  },
  {
    q: 'Can I run DONET locally?',
    a: 'Yes. The project ships with a Node.js API, Prisma schema, and MySQL setup. Links and QR codes use your configured application URL, so everything works on localhost during development.',
  },
]

const activity = [
  { name: 'Alya', amount: 'Rp50.000', note: 'Good luck on the stream tonight!', tone: 'image' },
  { name: 'Rizky', amount: 'Rp125.000', note: 'Request: play the new track', tone: 'song' },
  { name: 'Anonymous', amount: 'Rp25.000', note: 'Keep going.', tone: 'anon' },
]

export function LandingPage() {
  const reduce = useReducedMotion()
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  return (
    <div className="relative">
      {/* ------------------------------------------------------------- hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[620px] bg-[radial-gradient(ellipse_62%_52%_at_50%_-6%,rgba(255,255,255,.1),transparent_72%)]" />
        <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 pb-20 pt-14 sm:px-8 sm:pb-24 sm:pt-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:pb-28 lg:pt-24">
          <div className="max-w-[640px]">
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center gap-2.5 rounded-full border border-white/[0.1] bg-white/[0.035] px-3.5 py-1.5 text-[11px] font-medium text-muted backdrop-blur"
            >
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/50 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-ink" />
              </span>
              Live support platform for creators
            </motion.div>

            <motion.h1
              initial={reduce ? false : { opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="mt-7 max-w-[12ch] font-display text-[44px] font-extrabold leading-[0.98] tracking-[-0.048em] text-ink sm:text-[62px] lg:text-[74px]"
            >
              Your audience. Your moments. Your support.
            </motion.h1>

            <motion.p
              initial={reduce ? false : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="mt-7 max-w-[500px] text-[15px] leading-[1.75] text-muted sm:text-base"
            >
              Give your audience a better way to support you. Bring donations, media requests, and live interactions together in one place.
            </motion.p>

            <motion.div
              initial={reduce ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="mt-10 flex flex-wrap items-center gap-3"
            >
              <Link to="/register" className={buttonClasses('primary', 'lg', 'group')}>
                Create your page
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
              </Link>
              <Link to="/explore" className={buttonClasses('outline', 'lg')}>
                Explore DONET
              </Link>
            </motion.div>

            <motion.div
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1, delay: 0.4 }}
              className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-muted"
            >
              {['No viewer account needed', 'QRIS checkout', 'English interface'].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-ink/70" />
                  {item}
                </span>
              ))}
            </motion.div>
          </div>

          {/* Product preview */}
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 36, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.95, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative mx-auto w-full max-w-[520px] lg:ml-auto lg:mr-0"
          >
            <div className="pointer-events-none absolute -inset-10 -z-10 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.09),transparent_65%)] blur-2xl" />
            <motion.div
              whileHover={reduce ? undefined : { y: -4 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="relative rounded-[22px] border border-white/[0.11] bg-[#101010]/92 p-2 shadow-card backdrop-blur-xl"
            >
              <div className="rounded-[16px] border border-white/[0.06] bg-[#0C0C0C] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <LogoMark size={26} />
                    <div>
                      <p className="text-[11px] font-semibold text-ink">donet / @creator</p>
                      <p className="text-[9px] uppercase tracking-[0.18em] text-muted">Public donation page</p>
                    </div>
                  </div>
                  <span className="rounded-full border border-white/[0.09] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
                    Preview
                  </span>
                </div>

                <div className="mt-6 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[11px] font-medium text-muted">Studio equipment goal</p>
                    <p className="font-mono text-[11px] text-ink/80">68%</p>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-white to-[#A8A8A8]"
                      initial={reduce ? false : { width: 0 }}
                      animate={{ width: '68%' }}
                      transition={{ duration: 1.5, delay: 0.6, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </div>
                  <div className="mt-3 flex items-baseline justify-between">
                    <p className="font-display text-2xl font-bold tracking-tight text-ink">Rp6.800.000</p>
                    <p className="text-[10px] text-muted">of Rp10.000.000</p>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5">
                  {activity.map((item, index) => (
                    <motion.div
                      key={item.name}
                      initial={reduce ? false : { opacity: 0, x: 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.6, delay: 0.55 + index * 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] text-[9px] font-bold text-ink">
                          {item.name.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-semibold text-ink">
                            {item.name}
                            <span className="ml-2 font-normal text-muted">{item.note}</span>
                          </p>
                        </div>
                      </div>
                      <p className="shrink-0 font-mono text-[11px] text-ink/85">{item.amount}</p>
                    </motion.div>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-[1fr_auto] gap-2.5">
                  <div className="flex h-10 items-center justify-between rounded-xl border border-white/[0.08] bg-[#0D0D0D] px-3.5 text-[11px] text-muted">
                    One-time support in IDR
                    <span className="font-medium text-ink">Rp50.000</span>
                  </div>
                  <div className="flex h-10 items-center gap-1.5 rounded-xl bg-[#F4F4F2] px-4 text-[11px] font-semibold text-[#0B0B0B]">
                    <QrCode className="h-3.5 w-3.5" />
                    QRIS
                  </div>
                </div>
              </div>
            </motion.div>

            <motion.div
              animate={reduce ? undefined : { y: [0, -7, 0] }}
              transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -bottom-5 -left-3 hidden items-center gap-2.5 rounded-xl border border-white/[0.1] bg-[#111]/95 px-3.5 py-2.5 shadow-card backdrop-blur-xl sm:flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-mint" />
              <span className="text-[10px] font-medium text-ink/85">Payment confirmed</span>
              <span className="font-mono text-[10px] text-muted">Rp50.000</span>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ---------------------------------------------------------- marquee */}
      <div className="border-y border-white/[0.06] bg-[#080808]/70 py-4 backdrop-blur-sm">
        <Marquee items={marqueeItems} />
      </div>

      {/* ---------------------------------------------------------- product */}
      <section id="product" className="scroll-mt-24 py-24 sm:py-28 lg:py-32">
        <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
          <div className="grid gap-12 lg:grid-cols-[0.84fr_1.16fr] lg:gap-14">
            <Reveal>
              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-muted">The product</p>
              <h2 className="mt-4 max-w-md font-display text-3xl font-bold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[42px]">
                One link your audience can actually use.
              </h2>
              <p className="mt-5 max-w-md text-[14px] leading-relaxed text-muted">
                DONET is built around a single idea: supporting a creator should be as simple as scanning a code and writing a message. Everything else = media, alerts, goals, supporter history = stays connected to that moment.
              </p>
              <div className="mt-8 flex items-center gap-4">
                <Link to="/register" className="group inline-flex items-center gap-2 text-[13px] font-semibold text-ink">
                  Start your page
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
                <span className="h-4 w-px bg-white/10" />
                <Link to="/explore" className="text-[13px] text-muted transition-colors hover:text-ink">
                  See public pages
                </Link>
              </div>
            </Reveal>

            <div id="how" className="scroll-mt-28">
              <div className="grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.06] sm:grid-cols-2">
                {steps.map((step, index) => (
                  <Reveal key={step.number} delay={index * 0.06} className="h-full">
                    <div className="group h-full bg-[#0E0E0E]/95 p-6 transition-all duration-300 hover:-translate-y-[2px] hover:bg-[#131313] sm:p-7">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] text-muted">{step.number}</span>
                        <span className="h-1 w-1 rounded-full bg-white/20 transition-colors duration-300 group-hover:bg-white/70" />
                      </div>
                      <h3 className="mt-8 font-display text-[19px] font-bold tracking-tight text-ink">{step.title}</h3>
                      <p className="mt-3 text-[13px] leading-[1.75] text-muted">{step.body}</p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- features */}
      <section id="features" className="relative scroll-mt-24 border-y border-white/[0.06] bg-[#090909]/60 py-24 backdrop-blur-sm sm:py-28 lg:py-32">
        <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
          <Reveal className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-muted">Features</p>
              <h2 className="mt-4 max-w-xl font-display text-3xl font-bold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[42px]">
                Built for the way live communities actually behave.
              </h2>
            </div>
            <p className="max-w-sm text-[13px] leading-relaxed text-muted">
              Fewer moving parts, more useful details. Each feature connects to the same ledger, queue, and realtime channel.
            </p>
          </Reveal>

          <StaggerGroup className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.06] md:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => {
              const Icon = feature.icon
              return (
                <StaggerItem key={feature.number} className="h-full">
                  <div className="group relative flex h-full flex-col bg-[#0D0D0D] p-7 transition-all duration-300 hover:-translate-y-[2px] hover:bg-[#131313] sm:p-8">
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] text-ink/80 transition-all duration-300 group-hover:border-white/20 group-hover:bg-white/[0.06] group-hover:text-ink">
                        <Icon className="h-4 w-4" strokeWidth={1.6} />
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">{feature.tag}</span>
                    </div>
                    <h3 className="mt-9 font-display text-[20px] font-bold tracking-tight text-ink">{feature.title}</h3>
                    <p className="mt-3 flex-1 text-[13px] leading-[1.75] text-muted">{feature.body}</p>
                    <span className="mt-8 block font-mono text-[10px] text-muted/45">{feature.number}</span>
                  </div>
                </StaggerItem>
              )
            })}
          </StaggerGroup>
        </div>
      </section>

      {/* ------------------------------------------------- media spotlight */}
      <section className="py-24 sm:py-28 lg:py-32">
        <div className="mx-auto grid max-w-[1240px] gap-12 px-5 sm:px-8 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-14">
          <Reveal>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-muted">Media sharing</p>
            <h2 className="mt-4 max-w-md font-display text-3xl font-bold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[40px]">
              Let your audience send something worth playing.
            </h2>
            <p className="mt-5 max-w-md text-[14px] leading-relaxed text-muted">
              Attach a photo, a short clip, or a media link directly to a donation. Files are validated on the server, stored securely, and held for your review before anything appears on stream.
            </p>
            <ul className="mt-8 space-y-3.5">
              {[
                'Device uploads: JPG, PNG, WEBP, MP4, and WEBM with drag-and-drop previews.',
                'Validated links from YouTube, YouTube Shorts, and TikTok = no arbitrary embeds.',
                'Creator controls for image, video, and link permissions, file size, and duration.',
                'Approve, reject, preview, reorder, or remove media in the smart queue.',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-[13px] leading-relaxed text-ink/80">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-ink/60" />
                  {item}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="relative rounded-2xl border border-white/[0.08] bg-[#0D0D0D]/90 p-5 shadow-card sm:p-6">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Media review</p>
                <span className="rounded-full border border-amber-400/25 bg-amber-400/[0.08] px-2.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-amber-200">
                  2 pending
                </span>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                  <div className="flex aspect-[4/3] items-center justify-center rounded-lg border border-white/[0.07] bg-[linear-gradient(135deg,#1d1d1d,#0f0f0f)]">
                    <ImageIcon className="h-7 w-7 text-white/30" strokeWidth={1.4} />
                  </div>
                  <p className="mt-3 truncate text-[11px] font-semibold text-ink">studio-setup.jpg</p>
                  <p className="mt-0.5 text-[10px] text-muted">From Alya · Rp50.000</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <span className="rounded-lg bg-[#F4F4F2] py-1.5 text-center text-[10px] font-semibold text-[#0B0B0B]">Approve</span>
                    <span className="rounded-lg border border-white/[0.1] py-1.5 text-center text-[10px] font-medium text-muted">Reject</span>
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                  <div className="flex aspect-[4/3] items-center justify-center rounded-lg border border-white/[0.07] bg-[linear-gradient(135deg,#171717,#0c0c0c)]">
                    <div className="text-center">
                      <Radio className="mx-auto h-6 w-6 text-white/30" strokeWidth={1.4} />
                      <p className="mt-2 text-[9px] uppercase tracking-[0.16em] text-muted">youtube.com</p>
                    </div>
                  </div>
                  <p className="mt-3 truncate text-[11px] font-semibold text-ink">Late night session = clip</p>
                  <p className="mt-0.5 text-[10px] text-muted">From Rizky · Rp125.000</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <span className="rounded-lg bg-[#F4F4F2] py-1.5 text-center text-[10px] font-semibold text-[#0B0B0B]">Approve</span>
                    <span className="rounded-lg border border-white/[0.1] py-1.5 text-center text-[10px] font-medium text-muted">Reject</span>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                <div>
                  <p className="text-[11px] font-semibold text-ink">Now playing</p>
                  <p className="mt-0.5 text-[10px] text-muted">Queue holds approved items in order</p>
                </div>
                <span className="flex items-center gap-1.5 text-[10px] font-medium text-muted">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink/70" />
                  Live queue
                </span>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------------ for creators */}
      <section id="creators" className="scroll-mt-24 border-y border-white/[0.06] bg-[#090909]/60 py-24 backdrop-blur-sm sm:py-28 lg:py-32">
        <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
          <div className="grid gap-12 lg:grid-cols-[1.04fr_0.96fr] lg:items-center lg:gap-14">
            <Reveal>
              <div className="rounded-2xl border border-white/[0.08] bg-[#0D0D0D]/90 p-5 shadow-card sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">Creator dashboard</p>
                    <p className="mt-1 font-display text-lg font-bold text-ink">Good evening, creator.</p>
                  </div>
                  <span className="rounded-full border border-white/[0.08] px-3 py-1 text-[10px] text-muted">Preview</span>
                </div>

                <div className="mt-6 grid gap-px overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.06] sm:grid-cols-3">
                  {[
                    { label: 'Total received', value: 'Rp12.480.000', hint: 'Ledger balance' },
                    { label: 'Supporters', value: '184', hint: 'Unique donors' },
                    { label: 'Pending media', value: '3', hint: 'Awaiting review' },
                  ].map((stat) => (
                    <div key={stat.label} className="bg-[#0E0E0E] p-4">
                      <p className="text-[10px] uppercase tracking-[0.14em] text-muted">{stat.label}</p>
                      <p className="mt-2 font-display text-lg font-bold tracking-tight text-ink">{stat.value}</p>
                      <p className="mt-1 text-[10px] text-muted/80">{stat.hint}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-6 rounded-xl border border-white/[0.07] bg-white/[0.02] p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-medium text-muted">Last 7 days</p>
                    <p className="text-[10px] text-muted">Donation volume</p>
                  </div>
                  <div className="mt-6 flex h-28 items-end gap-2.5">
                    {[34, 52, 41, 68, 58, 84, 72].map((height, index) => (
                      <motion.div
                        key={index}
                        initial={reduce ? false : { height: 0 }}
                        whileInView={{ height: `${height}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.8, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
                        className={cn(
                          'flex-1 rounded-t-md transition-colors duration-300',
                          index === 5 ? 'bg-[#F4F4F2]' : 'bg-white/[0.12] hover:bg-white/[0.22]',
                        )}
                      />
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-muted">Live overlay</p>
                    <p className="mt-2 text-[12px] font-semibold text-ink">Donation alert</p>
                    <div className="mt-3 flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#0D0D0D] px-3 py-2 text-[10px] text-muted">
                      <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                      Browser source ready
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-muted">Payout</p>
                    <p className="mt-2 font-mono text-[16px] font-semibold text-ink">Rp4.120.000</p>
                    <p className="mt-1 text-[10px] text-muted">Available after settlement</p>
                  </div>
                </div>
              </div>
            </Reveal>

            <Reveal delay={0.08}>
              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-muted">For creators</p>
              <h2 className="mt-4 max-w-md font-display text-3xl font-bold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[40px]">
                A quieter backstage, so the stream stays the main event.
              </h2>
              <p className="mt-5 max-w-md text-[14px] leading-relaxed text-muted">
                Track donations, moderate media, run goals, manage overlays, and request payouts from one dashboard. Every number comes from your own database = nothing is decorative.
              </p>
              <div className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.06] sm:grid-cols-2">
                {[
                  ['Donation page', 'Profile, social links, QR access code, and page visibility.'],
                  ['Wallet & ledger', 'Available, pending, and withdrawn balances with an immutable record.'],
                  ['Overlays', 'Transparent OBS sources for alerts, goals, media, and leaderboards.'],
                  ['Stream recaps', 'Post-stream summaries with totals, supporters, and unlocks.'],
                ].map(([title, body]) => (
                  <div key={title} className="bg-[#0E0E0E] p-5">
                    <p className="text-[12px] font-semibold text-ink">{title}</p>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{body}</p>
                  </div>
                ))}
              </div>
              <Link to="/register" className={buttonClasses('primary', 'md', 'mt-8 group')}>
                Create your page
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
              </Link>
            </Reveal>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------------- FAQ */}
      <section id="faq" className="scroll-mt-24 py-24 sm:py-28 lg:py-32">
        <div className="mx-auto grid max-w-[1240px] gap-10 px-5 sm:px-8 lg:grid-cols-[0.74fr_1.26fr] lg:gap-14">
          <Reveal>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-muted">Questions</p>
            <h2 className="mt-4 font-display text-3xl font-bold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[40px]">
              Straight answers before you start.
            </h2>
            <p className="mt-5 max-w-sm text-[13px] leading-relaxed text-muted">
              Everything you need to know about payments, media, and how the platform handles your audience's support.
            </p>
          </Reveal>

          <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
            {faqs.map((faq, index) => {
              const open = openFaq === index
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : index)}
                    className="flex w-full items-center justify-between gap-6 py-5 text-left transition-colors hover:text-white"
                    aria-expanded={open}
                  >
                    <span className="font-display text-[15px] font-semibold tracking-tight text-ink">{faq.q}</span>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.1] text-muted">
                      <Plus className={cn('h-3.5 w-3.5 transition-transform duration-300', open && 'rotate-45')} />
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {open ? (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="max-w-2xl pb-6 pr-8 text-[13px] leading-relaxed text-muted">{faq.a}</p>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- final CTA */}
      <section className="pb-24 sm:pb-32">
        <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
          <Reveal>
            <div className="relative overflow-hidden rounded-[24px] border border-white/[0.09] bg-[#0D0D0D]/85 px-6 py-14 text-center shadow-card backdrop-blur-xl sm:px-14 sm:py-20">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_90%_at_50%_0%,rgba(255,255,255,.08),transparent_70%)]" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
              <div className="relative">
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-muted">Start today</p>
                <h2 className="mx-auto mt-5 max-w-2xl font-display text-3xl font-bold leading-[1.06] tracking-[-0.04em] text-ink sm:text-[46px]">
                  Share your DONET page wherever your audience finds you.
                </h2>
                <p className="mx-auto mt-5 max-w-lg text-[14px] leading-relaxed text-muted">
                  Create your account in a minute, finish your page, and start accepting support with QRIS.
                </p>
                <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                  <Link to="/register" className={buttonClasses('primary', 'lg', 'group')}>
                    Get started free
                    <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                  </Link>
                  <Link to="/login" className={buttonClasses('outline', 'lg')}>
                    Sign in
                  </Link>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  )
}
