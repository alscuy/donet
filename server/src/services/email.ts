import nodemailer, { type Transporter } from 'nodemailer'
import { env } from '../config.js'

let transporter: Transporter | null = null
let usingJsonTransport = false

function getTransport() {
  if (transporter) return transporter
  if (env.SMTP_HOST && env.SMTP_USER) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    })
  } else {
    usingJsonTransport = true
    transporter = nodemailer.createTransport({ jsonTransport: true })
    if (!env.isProduction) {
      console.info('SMTP is not configured = emails are logged to the console (development mode).')
    }
  }
  return transporter
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function emailShell(title: string, body: string, footer = 'Every contribution counts.') {
  return `<!doctype html><html><body style="margin:0;background:#0B0B0B;font-family:Inter,Arial,sans-serif;color:#F4F4F2">
  <div style="max-width:520px;margin:32px auto;background:#111111;border:1px solid #1F1F1F;border-radius:18px;overflow:hidden">
    <div style="height:3px;background:#F4F4F2"></div>
    <div style="padding:32px">
      <div style="font-weight:800;font-size:22px;letter-spacing:-.03em;margin-bottom:24px;color:#F4F4F2">DONET<span style="color:#8B8B8B">.</span></div>
      <h1 style="font-size:21px;margin:0 0 12px;color:#F4F4F2">${title}</h1>
      ${body}
      <p style="color:#8B8B8B;font-size:12px;margin-top:28px;line-height:1.7">${footer}<br/>DONET = Creator donation &amp; interaction platform</p>
    </div>
  </div>
</body></html>`
}

export async function sendOtpEmail(to: string, code: string, purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET') {
  const title = purpose === 'EMAIL_VERIFICATION' ? 'Verify your email address' : 'Reset your DONET password'
  const intro =
    purpose === 'EMAIL_VERIFICATION'
      ? 'Use the code below to activate your DONET account. The code expires in 10 minutes.'
      : 'Use the code below to set a new password. The code expires in 10 minutes.'
  const html = emailShell(
    title,
    `<p style="color:#8B8B8B;line-height:1.7;font-size:14px">${intro}</p>
     <div style="margin:24px 0;background:#080808;border:1px solid #1F1F1F;border-radius:14px;padding:20px;text-align:center">
       <span style="font-size:34px;font-weight:800;letter-spacing:10px;color:#F4F4F2">${escapeHtml(code)}</span>
     </div>
     <p style="color:#8B8B8B;font-size:12px;line-height:1.7">If you did not request this code, you can ignore this email. Never share this code with anyone.</p>`,
  )
  await sendMail(to, title, html)
}

export async function sendDonationReceiptEmail(to: string, data: { donorName: string; creator: string; amount: string; reference: string }) {
  const html = emailShell(
    'Your donation is confirmed',
    `<p style="color:#8B8B8B;line-height:1.7;font-size:14px">Thank you, ${escapeHtml(data.donorName)}. Your support for <strong style="color:#F4F4F2">${escapeHtml(data.creator)}</strong> has been recorded.</p>
     <div style="margin:20px 0;background:#080808;border-radius:14px;padding:20px">
       <div style="font-size:12px;color:#8B8B8B">Amount</div>
       <div style="font-size:26px;font-weight:800;margin:4px 0 12px;color:#F4F4F2">${escapeHtml(data.amount)}</div>
       <div style="font-size:12px;color:#8B8B8B">Reference</div>
       <div style="font-family:monospace;font-size:13px;color:#F4F4F2">${escapeHtml(data.reference)}</div>
     </div>
     <a href="${env.APP_URL}/receipt/${encodeURIComponent(data.reference)}" style="display:inline-block;background:#F4F4F2;color:#0B0B0B;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:700;font-size:13px">View digital receipt</a>`,
  )
  await sendMail(to, `Donation to ${data.creator} confirmed`, html)
}

export async function sendPayoutStatusEmail(to: string, data: { status: string; amount: string; note?: string }) {
  const html = emailShell(
    `Payout status: ${escapeHtml(data.status)}`,
    `<p style="color:#8B8B8B;line-height:1.7;font-size:14px">Your withdrawal request for <strong style="color:#F4F4F2">${escapeHtml(data.amount)}</strong> has been updated.</p>
     ${data.note ? `<p style="color:#8B8B8B;font-size:13px">Admin note: ${escapeHtml(data.note)}</p>` : ''}
     <a href="${env.APP_URL}/dashboard/wallet" style="display:inline-block;background:#F4F4F2;color:#0B0B0B;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:700;font-size:13px">Open Wallet</a>`,
  )
  await sendMail(to, `DONET payout: ${data.status}`, html)
}

async function sendMail(to: string, subject: string, html: string) {
  try {
    const info = await getTransport().sendMail({ from: env.SMTP_FROM, to, subject, html })
    if (usingJsonTransport) {
      console.info(`[DEV MAIL] To: ${to} | Subject: ${subject}`)
      if (env.exposeOtp) {
        const match = html.match(/>(\d{6})</)
        if (match) console.info(`[DEV OTP] ${match[1]}`)
      }
      return info
    }
    return info
  } catch (error) {
    console.error('Failed to send email:', error)
    if (env.isProduction) throw error
    return null
  }
}
