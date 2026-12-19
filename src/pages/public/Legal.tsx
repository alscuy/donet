import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Mail } from 'lucide-react'
import { PublicContainer } from '@/components/PublicLayout'
import { Badge, Card, CardContent } from '@/components/ui'
import { cn } from '@/lib/utils'

type LegalDoc = {
  slug: string
  title: string
  eyebrow: string
  updated: string
  intro: string
  sections: Array<{ title: string; body: string[] }>
}

const SUPPORT_EMAIL = 'support@localhost'

const documents: Record<string, LegalDoc> = {
  terms: {
    slug: 'terms',
    title: 'Terms of service',
    eyebrow: 'Legal · Terms',
    updated: 'December 1, 2026',
    intro:
      'By using DONET you agree to these terms. They apply to creators, supporters, and visitors of public creator pages.',
    sections: [
      {
        title: '1. What DONET is',
        body: [
          'DONET connects creators with their audience through QRIS donations, live interactions, media sharing, and OBS overlays. DONET is not a fundraising organizer and does not guarantee any outcome for a campaign.',
          'Creators are responsible for their content, the purpose of their donations, and their communication with supporters. Supporters are responsible for checking the amount and recipient before paying.',
        ],
      },
      {
        title: '2. Accounts and security',
        body: [
          'Public registration always creates a standard USER account. Administrator accounts are only created internally through the one-time setup process. Keep your password, OTP codes, and device sessions private.',
          'We may suspend accounts that break the law, attempt fraud, distribute prohibited content, or abuse the payment and webhook systems.',
        ],
      },
      {
        title: '3. Payments and fees',
        body: [
          'All QRIS payments are processed in Indonesian Rupiah. Other currencies are display estimates only; the exchange rate shown before a transaction is created is stored with that transaction.',
          'The default platform fee is 5% and the gateway fee is 0.7%. Gross, fee, and net amounts are shown in the creator wallet and ledger. Completed donations are not automatically refundable; refunds are reviewed manually under the refund policy.',
        ],
      },
      {
        title: '4. Withdrawals',
        body: [
          'Funds move from pending to available after settlement. The minimum withdrawal is Rp50,000 and payouts can only be sent to accounts verified by an administrator.',
          'DONET may temporarily hold a withdrawal when there is a sign of fraud, a dispute, or a breach of these terms.',
        ],
      },
      {
        title: '5. Content and media sharing',
        body: [
          'Creators and supporters may not submit media that infringes copyright, promotes hate, contains pornography, or is otherwise harmful. Creators can reject media, and administrators can moderate the platform.',
          'By submitting media you confirm you have the right to share it and grant a limited permission to display it during the creator’s related live session.',
        ],
      },
      {
        title: '6. Limitation of liability',
        body: [
          'The service is provided as is. DONET is not liable for interruptions from payment gateways, networks, OBS devices, or third parties outside our reasonable control.',
          'If a ledger entry is recorded incorrectly, we will review the ledger and make corrections that remain auditable.',
        ],
      },
    ],
  },
  privacy: {
    slug: 'privacy',
    title: 'Privacy policy',
    eyebrow: 'Legal · Privacy',
    updated: 'December 1, 2026',
    intro:
      'We collect the minimum data needed to run donations, prevent abuse, and meet payment obligations.',
    sections: [
      {
        title: 'Data we collect',
        body: [
          'Account data: name, email, hashed password, avatar, and session metadata such as user agent and IP address. Creator data: username, bio, category, social links, and donation page settings.',
          'Donation data: supporter name, optional email, amount, original currency, exchange rate, message, payment status, and gateway reference. Anonymous donations are not shown in public feeds.',
        ],
      },
      {
        title: 'How we use data',
        body: [
          'To process payments, send receipts, render leaderboards, run overlays, detect abuse, and provide support.',
          'We never sell personal data. Email addresses and anonymous amounts are never published on passports or creator pages.',
        ],
      },
      {
        title: 'Payments and third parties',
        body: [
          'Payments are processed through a QRIS payment provider. Only the data needed for a transaction is sent to the gateway. Payment status is confirmed through signed webhooks.',
          'Uploaded media is stored with Cloudinary when configured. Webhook events are retained for audits, duplicate detection, and dispute handling.',
        ],
      },
      {
        title: 'Retention and security',
        body: [
          'Transaction and ledger records are kept as long as needed for legal and audit obligations. Refresh sessions can be revoked at any time from your security settings.',
          'Passwords are hashed with bcrypt. OTP codes are stored as hashes with a short expiry.',
        ],
      },
      {
        title: 'Your rights',
        body: [
          `You can update your profile, change your password, revoke sessions, and request information about stored data. Requests can be sent to ${SUPPORT_EMAIL}.`,
        ],
      },
    ],
  },
  refund: {
    slug: 'refund',
    title: 'Refund policy',
    eyebrow: 'Legal · Refund',
    updated: 'December 1, 2026',
    intro:
      'Donations are voluntary and pass to the creator after settlement. Refunds are only considered in specific situations and are reviewed manually.',
    sections: [
      {
        title: 'When a refund may be considered',
        body: [
          'A duplicate payment for the same reference, a proven amount error, a transaction made without the payment instrument owner’s consent, or a service failure where funds were received without a matching donation.',
        ],
      },
      {
        title: 'When a refund is not available',
        body: [
          'A supporter changes their mind after a successful payment, a creator does not meet subjective expectations, or the donation was already withdrawn without a valid dispute.',
        ],
      },
      {
        title: 'How to request one',
        body: [
          `Email ${SUPPORT_EMAIL} with the donation reference, date, amount, and proof of payment. Explain the reason clearly. We will review the ledger and webhook history.`,
          'If approved, the refund is returned through the original payment route according to the gateway’s policy. Processing time depends on the payment provider.',
        ],
      },
      {
        title: 'Impact on creators',
        body: [
          'An approved refund reduces the creator balance through an auditable ledger entry. Both the creator and administrators are notified.',
        ],
      },
    ],
  },
  contact: {
    slug: 'contact',
    title: 'Contact & support',
    eyebrow: 'Legal · Contact',
    updated: 'December 1, 2026',
    intro:
      'The DONET team helps creators and supporters resolve payment, payout, overlay, and account security issues.',
    sections: [
      {
        title: 'Support channels',
        body: [
          `Email: ${SUPPORT_EMAIL}. For payment issues include the donation reference. For payout issues include the withdrawal ID and the masked account name.`,
          'For content or abuse reports, use the Report button on the creator page. Reports are reviewed privately and the reporter is never shown publicly.',
        ],
      },
      {
        title: 'Response times',
        body: [
          'Weekdays, 09:00–18:00 WIB (UTC+7). Payment and account issues are prioritised. We never ask for your password or OTP code by email.',
        ],
      },
      {
        title: 'Helpful details to include',
        body: [
          'Include the creator username, donation reference, time of the incident, screenshots, and the steps you already tried. Never send full card numbers or banking credentials.',
        ],
      },
    ],
  },
}

const nav = [
  { slug: 'terms', label: 'Terms of service' },
  { slug: 'privacy', label: 'Privacy policy' },
  { slug: 'refund', label: 'Refund policy' },
  { slug: 'contact', label: 'Contact' },
]

export function LegalPage() {
  const { slug = 'terms' } = useParams()
  const doc = documents[slug] ?? documents.terms

  return (
    <div className="pb-20 pt-10">
      <PublicContainer>
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <Link to="/" className="transition-colors hover:text-ink">
            Home
          </Link>
          <span>/</span>
          <span className="text-ink">{doc.title}</span>
        </div>

        <div className="mt-6 grid gap-8 lg:grid-cols-[220px_1fr]">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">Legal documents</p>
            <nav className="mt-3 space-y-1">
              {nav.map((item) => {
                const active = item.slug === doc.slug
                return (
                  <Link
                    key={item.slug}
                    to={`/legal/${item.slug}`}
                    className={cn(
                      'flex items-center gap-2 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors',
                      active ? 'bg-white/[0.07] text-ink ring-1 ring-inset ring-white/[0.12]' : 'text-muted hover:bg-white/[0.04] hover:text-ink',
                    )}
                  >
                    <span className={cn('h-1 w-1 rounded-full', active ? 'bg-ink' : 'bg-white/20')} />
                    {item.label}
                  </Link>
                )
              })}
            </nav>
            <Card className="mt-4">
              <CardContent className="p-4">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Need help?</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">Support can help with payment and account questions.</p>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink underline underline-offset-2"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {SUPPORT_EMAIL}
                </a>
              </CardContent>
            </Card>
          </aside>

          <article className="min-w-0">
            <Badge tone="brand">{doc.eyebrow}</Badge>
            <h1 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-[38px]">{doc.title}</h1>
            <p className="mt-2 text-[13px] text-muted">Last updated {doc.updated}</p>
            <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-muted">{doc.intro}</p>

            <div className="mt-8 space-y-4">
              {doc.sections.map((section) => (
                <section key={section.title} className="rounded-2xl border border-white/[0.07] bg-surface/90 p-5 sm:p-6">
                  <h2 className="font-display text-[15px] font-bold text-ink">{section.title}</h2>
                  <div className="mt-2.5 space-y-2.5">
                    {section.body.map((paragraph, index) => (
                      <p key={index} className="text-sm leading-relaxed text-muted">
                        {paragraph}
                      </p>
                    ))}
                  </div>
                </section>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
              <p className="text-[13px] leading-relaxed text-muted">By using DONET you agree to the current legal documents.</p>
              <Link to="/" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink hover:underline">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to home
              </Link>
            </div>
          </article>
        </div>
      </PublicContainer>
    </div>
  )
}
