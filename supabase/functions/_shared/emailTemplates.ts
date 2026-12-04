// TC-006: the emails Zyndio actually sends. Each renderer returns null for a
// payload it can't use, so the caller falls back to the logged stub instead
// of sending a broken email.
//
// APP-10 rule applies to email too: no health information, ever. A sign-in
// email carries the code, its expiry and a safety line; nothing about care,
// results or the clinic.

export interface RenderedEmail {
  subject: string
  text: string
  html: string
}

const BRAND = 'Zyndio'

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

/** The 6-digit patient sign-in code (APP-01). */
export function renderLoginCodeEmail(params: { code: string; expiresInMinutes: number }): RenderedEmail | null {
  const { code, expiresInMinutes } = params
  if (!/^\d{6}$/.test(code) || !Number.isFinite(expiresInMinutes) || expiresInMinutes <= 0) return null
  const minutes = Math.round(expiresInMinutes)
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`
  const subject = `${code} is your ${BRAND} sign-in code`
  const text = [
    `Your ${BRAND} sign-in code is ${spaced}.`,
    '',
    `Enter it in the ${BRAND} app to sign in. It expires in ${minutes} minutes and works once.`,
    '',
    `If you didn't ask to sign in, you can ignore this email. Your account stays safe, and no one can sign in without this code.`,
    '',
    `${BRAND} will never ask you for this code by phone, text or email.`,
  ].join('\n')

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F6F7F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif;color:#0B1220;">
<div style="display:none;max-height:0;overflow:hidden;">Your code expires in ${minutes} minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F7F9;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border-radius:24px;padding:36px 32px;">
<tr><td style="font-size:14px;font-weight:700;letter-spacing:1.6px;color:#0B1220;">ZYNDIO</td></tr>
<tr><td style="padding-top:28px;font-size:24px;line-height:30px;font-weight:700;letter-spacing:-0.4px;">Your sign-in code</td></tr>
<tr><td style="padding-top:8px;font-size:15px;line-height:22px;color:#4A5365;">Enter this code in the ${BRAND} app to sign in.</td></tr>
<tr><td style="padding-top:24px;">
<div style="background:#F0F2F5;border-radius:16px;padding:20px 0;text-align:center;font-size:36px;line-height:40px;font-weight:700;letter-spacing:10px;color:#0B1220;font-variant-numeric:tabular-nums;">${escapeHtml(spaced)}</div>
</td></tr>
<tr><td style="padding-top:16px;font-size:14px;line-height:20px;color:#4A5365;">It expires in ${minutes} minutes and works once.</td></tr>
<tr><td style="padding-top:24px;border-bottom:1px solid #E6E9EE;"></td></tr>
<tr><td style="padding-top:20px;font-size:13px;line-height:19px;color:#626B7C;">If you didn't ask to sign in, you can ignore this email. No one can sign in without this code. ${BRAND} will never ask you for it by phone, text or email.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
  return { subject, text, html }
}

/** Shared light card layout for the link emails below. Every value is escaped. */
function cardHtml(p: { subject: string; preheader: string; heading: string; intro: string; button?: { label: string; url: string }; after: string[]; footer: string }): string {
  const button = p.button
    ? `<tr><td style="padding-top:24px;"><a href="${escapeHtml(p.button.url)}" style="display:inline-block;background:#061A40;color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:600;padding:14px 28px;border-radius:999px;">${escapeHtml(p.button.label)}</a></td></tr>
<tr><td style="padding-top:16px;font-size:12px;line-height:18px;color:#626B7C;word-break:break-all;">Or paste this link into your browser: ${escapeHtml(p.button.url)}</td></tr>`
    : ''
  const after = p.after.map((line) => `<tr><td style="padding-top:16px;font-size:14px;line-height:20px;color:#4A5365;">${escapeHtml(line)}</td></tr>`).join('\n')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${escapeHtml(p.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F6F7F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif;color:#0B1220;">
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(p.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F7F9;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border-radius:24px;padding:36px 32px;">
<tr><td style="font-size:14px;font-weight:700;letter-spacing:1.6px;color:#0B1220;">ZYNDIO</td></tr>
<tr><td style="padding-top:28px;font-size:24px;line-height:30px;font-weight:700;letter-spacing:-0.4px;">${escapeHtml(p.heading)}</td></tr>
<tr><td style="padding-top:8px;font-size:15px;line-height:22px;color:#4A5365;">${escapeHtml(p.intro)}</td></tr>
${button}
${after}
<tr><td style="padding-top:24px;border-bottom:1px solid #E6E9EE;"></td></tr>
<tr><td style="padding-top:20px;font-size:13px;line-height:19px;color:#626B7C;">${escapeHtml(p.footer)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

/** The admin portal origin as https (or a local http origin), without a trailing slash. */
export function normaliseAdminOrigin(value: string | undefined | null): string | null {
  const raw = (value ?? '').trim()
  if (!raw) return null
  try {
    const url = new URL(raw)
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null
    return url.origin
  } catch {
    return null
  }
}

/**
 * Care-team (staff) invite to the physician portal. The link opens
 * pages/admin/AcceptInvite.tsx (route /admin/invite/:token), where they set a
 * password and then MFA. Needs ADMIN_ORIGIN; without it there is no link to
 * send, so the caller keeps the row on the stub.
 */
export function renderStaffInviteEmail(params: { token: string; adminOrigin: string | null }): RenderedEmail | null {
  const origin = normaliseAdminOrigin(params.adminOrigin)
  if (!origin || !/^[0-9a-f]{64}$/.test(params.token)) return null
  const url = `${origin}/#/admin/invite/${params.token}`
  const subject = `You're invited to the ${BRAND} care team portal`
  const intro = `You've been invited to the ${BRAND} portal. Use the button below to set your password, then set up two-step sign-in.`
  const after = ['This invite works once. If it has expired, ask your administrator to send a new one.']
  const footer = `If you weren't expecting this invite, you can ignore this email. No account is active until you accept it.`
  const text = [intro, '', `Accept your invite: ${url}`, '', ...after, '', footer].join('\n')
  const html = cardHtml({ subject, preheader: 'Set your password to get started.', heading: 'Join the care team portal', intro, button: { label: 'Accept invite', url }, after, footer })
  return { subject, text, html }
}

/**
 * Patient enrolment invite (APP-01). No link or token: the patient installs
 * the app and signs in with this email address, and the app emails them a
 * 6-digit code. Nothing about their care (APP-10).
 */
export function renderPatientInviteEmail(): RenderedEmail {
  const subject = `Welcome to ${BRAND}`
  const intro = `Your ${BRAND} care team has set up your account.`
  const after = [
    `1. Install the ${BRAND} app from the App Store or Google Play.`,
    '2. Open it and enter this email address.',
    `3. We'll email you a 6-digit code to sign in. No password needed.`,
  ]
  const footer = `If you weren't expecting this, you can ignore this email. ${BRAND} will never ask you for a sign-in code by phone, text or email.`
  const text = [intro, '', ...after, '', footer].join('\n')
  const html = cardHtml({ subject, preheader: 'Your account is ready. Install the app to sign in.', heading: 'Your account is ready', intro, after, footer })
  return { subject, text, html }
}

export interface NotificationEmailContext {
  /** ADMIN_ORIGIN (or SITE_URL) of the deployed physician portal. */
  adminOrigin?: string | null
}

/** Types with a real template; with SMTP set, these never fall back silently. */
export const TEMPLATED_TYPES = new Set(['patient_login_code', 'invite', 'patient_invite'])

/**
 * The email for a notification_outbox row, or null when this type has no
 * real template yet (those rows keep going to the logged stub).
 *
 * Still on the stub, on purpose: verify_email, password_reset and
 * patient_email_change belong to the password sign-up flow, which is off
 * (patients sign in with an emailed code; self-sign-up is behind a server
 * flag). Their tokens are redeemed in-app only, with no link target yet.
 */
export function renderNotificationEmail(
  type: string,
  payload: Record<string, unknown>,
  context: NotificationEmailContext = {},
): RenderedEmail | null {
  switch (type) {
    case 'patient_login_code': {
      const code = typeof payload.token === 'string' ? payload.token : ''
      const minutes = typeof payload.expires_in_minutes === 'number' ? payload.expires_in_minutes : NaN
      return renderLoginCodeEmail({ code, expiresInMinutes: minutes })
    }
    case 'invite': {
      const token = typeof payload.token === 'string' ? payload.token : ''
      return renderStaffInviteEmail({ token, adminOrigin: context.adminOrigin ?? null })
    }
    case 'patient_invite':
      return renderPatientInviteEmail()
    default:
      return null
  }
}
