import { assert, assertEquals, assertStringIncludes } from 'https://deno.land/std@0.168.0/testing/asserts.ts'
import {
  normaliseAdminOrigin,
  renderLoginCodeEmail,
  renderNotificationEmail,
  renderPatientInviteEmail,
  renderStaffInviteEmail,
} from './emailTemplates.ts'

Deno.test('login code email: code, expiry and safety line in both parts', () => {
  const email = renderLoginCodeEmail({ code: '482913', expiresInMinutes: 10 })!
  assertEquals(email.subject, '482913 is your Zyndio sign-in code')
  for (const body of [email.text, email.html]) {
    assertStringIncludes(body, '482 913')
    assertStringIncludes(body, '10 minutes')
    assertStringIncludes(body, 'never ask you for')
  }
})

Deno.test('login code email: no health information (APP-10)', () => {
  const email = renderLoginCodeEmail({ code: '482913', expiresInMinutes: 10 })!
  // What the reader sees: subject, text part and the HTML with markup (and
  // its CSS, e.g. font-weight) stripped.
  const visibleHtml = email.html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')
  const all = `${email.subject} ${email.text} ${visibleHtml}`.toLowerCase()
  for (const word of ['lab', 'result', 'biomarker', 'glp', 'weight', 'diagnos', 'clinic', 'treatment', 'scan']) {
    assert(!all.includes(word), `email must not mention "${word}"`)
  }
})

Deno.test('login code email: refuses a malformed code or expiry', () => {
  assertEquals(renderLoginCodeEmail({ code: '12345', expiresInMinutes: 10 }), null)
  assertEquals(renderLoginCodeEmail({ code: '12345a', expiresInMinutes: 10 }), null)
  assertEquals(renderLoginCodeEmail({ code: '123456', expiresInMinutes: 0 }), null)
})

Deno.test('renderNotificationEmail: maps the outbox payload; unknown types stay on the stub', () => {
  const email = renderNotificationEmail('patient_login_code', { email: 'a@example.test', token: '482913', expires_in_minutes: 10 })
  assertStringIncludes(email!.text, '482 913')
  assertEquals(renderNotificationEmail('patient_login_code', { token: null, expires_in_minutes: 10 }), null)
  assertEquals(renderNotificationEmail('invite', { token: 'x' }), null)
})

const FICTIONAL_TOKEN = 'ab'.repeat(32)

function visibleText(email: { subject: string; text: string; html: string }): string {
  const visibleHtml = email.html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')
  return `${email.subject} ${email.text} ${visibleHtml}`.toLowerCase()
}

Deno.test('staff invite: links to the portal accept-invite route on ADMIN_ORIGIN', () => {
  const email = renderStaffInviteEmail({ token: FICTIONAL_TOKEN, adminOrigin: 'https://portal.example.test/' })!
  const url = `https://portal.example.test/#/admin/invite/${FICTIONAL_TOKEN}`
  assertStringIncludes(email.text, url)
  assertStringIncludes(email.html, `href="${url}"`)
  assertStringIncludes(email.subject, 'care team portal')
})

Deno.test('staff invite: no link to send without a valid origin or token', () => {
  assertEquals(renderStaffInviteEmail({ token: FICTIONAL_TOKEN, adminOrigin: null }), null)
  assertEquals(renderStaffInviteEmail({ token: FICTIONAL_TOKEN, adminOrigin: 'http://portal.example.test' }), null)
  assertEquals(renderStaffInviteEmail({ token: FICTIONAL_TOKEN, adminOrigin: 'not a url' }), null)
  assertEquals(renderStaffInviteEmail({ token: 'short', adminOrigin: 'https://portal.example.test' }), null)
  assertEquals(renderStaffInviteEmail({ token: `${FICTIONAL_TOKEN}"><script>`, adminOrigin: 'https://portal.example.test' }), null)
  // Local stacks may use http on localhost.
  assert(renderStaffInviteEmail({ token: FICTIONAL_TOKEN, adminOrigin: 'http://localhost:3000' }) !== null)
})

Deno.test('patient invite: install-and-sign-in steps, no token, no health information (APP-10)', () => {
  const email = renderPatientInviteEmail()
  assertStringIncludes(email.text, '6-digit code')
  assertStringIncludes(email.text, 'App Store or Google Play')
  const all = visibleText(email)
  for (const word of ['lab', 'result', 'biomarker', 'glp', 'weight', 'diagnos', 'treatment', 'scan']) {
    assert(!all.includes(word), `email must not mention "${word}"`)
  }
})

Deno.test('renderNotificationEmail: invite needs the admin origin; patient_invite always renders', () => {
  assertEquals(renderNotificationEmail('invite', { email: 'a@example.test', token: FICTIONAL_TOKEN }), null)
  const invite = renderNotificationEmail('invite', { email: 'a@example.test', token: FICTIONAL_TOKEN }, { adminOrigin: 'https://portal.example.test' })
  assertStringIncludes(invite!.text, `/#/admin/invite/${FICTIONAL_TOKEN}`)
  assert(renderNotificationEmail('patient_invite', { email: 'a@example.test', invite_id: 'i' }) !== null)
  for (const t of ['verify_email', 'password_reset', 'patient_email_change']) {
    assertEquals(renderNotificationEmail(t, { token: FICTIONAL_TOKEN }, { adminOrigin: 'https://portal.example.test' }), null, t)
  }
})

Deno.test('normaliseAdminOrigin: https (or local http) origin only', () => {
  assertEquals(normaliseAdminOrigin(' https://portal.example.test/path '), 'https://portal.example.test')
  assertEquals(normaliseAdminOrigin('http://127.0.0.1:3000'), 'http://127.0.0.1:3000')
  assertEquals(normaliseAdminOrigin('ftp://portal.example.test'), null)
  assertEquals(normaliseAdminOrigin(''), null)
  assertEquals(normaliseAdminOrigin(undefined), null)
})
