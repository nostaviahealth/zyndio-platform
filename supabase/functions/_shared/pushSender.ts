// APP-10: server-side push through Firebase Cloud Messaging (HTTP v1), which
// also carries iOS pushes through the APNs key uploaded to the Firebase project.
//
// Any Edge Function (or SQL) queues a push by inserting a notification_outbox
// row with type 'patient_push' and user_id = the patient; process-outbox
// delivers it to the device token the app saved in patient_accounts.fcm_token.
//
// The visible text is FIXED and neutral, the same line the app shows for local
// notifications (flutter_app/lib/services/notification_service.dart,
// kNotificationBody). No health information ever goes in a push: the payload
// of the outbox row is ignored and nothing else is sent, not even as data.
//
// Configuration: FCM_SERVICE_ACCOUNT_JSON = the Firebase service account key
// (JSON, or the same JSON base64-encoded). Without it pushes stay on the
// logged stub, like email without SMTP.
//
// Never logs the device token, the key or the recipient.

export const PUSH_TYPE = 'patient_push'
export const PUSH_TITLE = 'Zyndio'
export const PUSH_BODY = 'You have a new update in the Zyndio app.'

const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging'
const PUSH_TIMEOUT_MS = 10_000

type Env = { get(key: string): string | undefined }
export type Fetch = (input: string, init: RequestInit) => Promise<Response>

export interface FcmConfig {
  projectId: string
  clientEmail: string
  privateKeyPem: string
}

export function fcmConfigFromEnv(env: Env): FcmConfig | null {
  const raw = (env.get('FCM_SERVICE_ACCOUNT_JSON') ?? '').trim()
  if (!raw) return null
  let json: unknown
  try {
    json = JSON.parse(raw.startsWith('{') ? raw : atob(raw))
  } catch {
    return null
  }
  if (!json || typeof json !== 'object') return null
  const o = json as Record<string, unknown>
  const projectId = typeof o.project_id === 'string' ? o.project_id : ''
  const clientEmail = typeof o.client_email === 'string' ? o.client_email : ''
  const privateKeyPem = typeof o.private_key === 'string' ? o.private_key : ''
  if (!/^[a-z0-9-]+$/.test(projectId) || !clientEmail.includes('@') || !privateKeyPem.includes('PRIVATE KEY')) return null
  return { projectId, clientEmail, privateKeyPem }
}

/** The FCM v1 message: fixed neutral text only (APP-10). */
export function buildPushMessage(deviceToken: string): Record<string, unknown> {
  return {
    message: {
      token: deviceToken,
      notification: { title: PUSH_TITLE, body: PUSH_BODY },
      android: { priority: 'high' },
      apns: { payload: { aps: { sound: 'default' } } },
    },
  }
}

function base64UrlFromBytes(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlFromString(s: string): string {
  return base64UrlFromBytes(new TextEncoder().encode(s))
}

function pemToDer(pem: string): Uint8Array<ArrayBuffer> {
  const b64 = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\\n/g, '').replace(/\s+/g, '')
  const bin = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** RS256-signed service-account assertion for Google's OAuth token endpoint. */
export async function signServiceAccountJwt(cfg: FcmConfig, nowSeconds: number): Promise<string> {
  const header = { alg: 'RS256', typ: 'JWT' }
  const claims = {
    iss: cfg.clientEmail,
    scope: FCM_SCOPE,
    aud: OAUTH_TOKEN_URL,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  }
  const unsigned = `${base64UrlFromString(JSON.stringify(header))}.${base64UrlFromString(JSON.stringify(claims))}`
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(cfg.privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned))
  return `${unsigned}.${base64UrlFromBytes(new Uint8Array(sig))}`
}

let cachedToken: { value: string; expiresAt: number; clientEmail: string } | null = null

/** Test hook: forget the cached OAuth token. */
export function resetPushTokenCache(): void {
  cachedToken = null
}

async function accessToken(cfg: FcmConfig, fetchImpl: Fetch, nowMs: number): Promise<string> {
  if (cachedToken && cachedToken.clientEmail === cfg.clientEmail && cachedToken.expiresAt - 60_000 > nowMs) {
    return cachedToken.value
  }
  const assertion = await signServiceAccountJwt(cfg, Math.floor(nowMs / 1000))
  const res = await fetchImpl(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
    signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`push: oauth status ${res.status}`)
  const body = await res.json() as { access_token?: unknown; expires_in?: unknown }
  if (typeof body.access_token !== 'string') throw new Error('push: oauth response without a token')
  const ttl = typeof body.expires_in === 'number' ? body.expires_in : 3600
  cachedToken = { value: body.access_token, expiresAt: nowMs + ttl * 1000, clientEmail: cfg.clientEmail }
  return body.access_token
}

export type PushResult = 'sent' | 'unregistered' | 'failed'

/** Sends one push. 'unregistered' means the device token is dead and should be cleared. */
export async function sendPush(
  cfg: FcmConfig,
  deviceToken: string,
  fetchImpl: Fetch,
  nowMs: number = Date.now(),
): Promise<PushResult> {
  const bearer = await accessToken(cfg, fetchImpl, nowMs)
  const res = await fetchImpl(`https://fcm.googleapis.com/v1/projects/${cfg.projectId}/messages:send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${bearer}` },
    body: JSON.stringify(buildPushMessage(deviceToken)),
    signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
  })
  if (res.ok) return 'sent'
  // 404 UNREGISTERED: the app was uninstalled or the token rotated.
  if (res.status === 404) return 'unregistered'
  if (res.status === 400) {
    const text = await res.text().catch(() => '')
    if (text.includes('UNREGISTERED') || text.includes('registration token is not a valid')) return 'unregistered'
  }
  console.error('push delivery failed', { reason: `fcm status ${res.status}` })
  return 'failed'
}

// Minimal structural type so this file stays free of npm imports (testable from both runtimes).
export interface PushAdmin {
  from(table: string): {
    select(cols: string): { eq(col: string, v: string): { maybeSingle(): PromiseLike<{ data: Record<string, unknown> | null; error: unknown }> } }
    update(vals: Record<string, unknown>): { eq(col: string, v: string): PromiseLike<{ error: unknown }> }
  }
}

export interface PushDeps {
  env: Env
  fetch: Fetch
}

/**
 * Delivers one 'patient_push' outbox row. Returns the status written to the row:
 * 'sent', 'failed' (no device token, or FCM refused), or 'sent_stub' when FCM
 * is not configured. A dead token is cleared from patient_accounts.
 */
export async function deliverPush(
  admin: PushAdmin,
  row: { id: string; userId: string | null },
  deps: PushDeps,
): Promise<'sent' | 'failed' | 'sent_stub'> {
  const cfg = fcmConfigFromEnv(deps.env)
  let status: 'sent' | 'failed' | 'sent_stub' = 'failed'

  if (!cfg) {
    console.log(`[push-stub] sent_stub template=${PUSH_TYPE}`)
    status = 'sent_stub'
  } else if (!row.userId) {
    console.error('push delivery failed', { reason: 'no_recipient' })
  } else {
    const { data, error } = await admin.from('patient_accounts').select('fcm_token').eq('patient_id', row.userId).maybeSingle()
    const deviceToken = !error && typeof data?.fcm_token === 'string' ? data.fcm_token : ''
    if (!deviceToken) {
      console.error('push delivery failed', { reason: error ? 'token_lookup_failed' : 'no_device_token' })
    } else {
      try {
        const result = await sendPush(cfg, deviceToken, deps.fetch)
        if (result === 'sent') {
          status = 'sent'
        } else if (result === 'unregistered') {
          console.error('push delivery failed', { reason: 'unregistered_token' })
          await admin.from('patient_accounts').update({ fcm_token: null }).eq('patient_id', row.userId)
        }
      } catch (err) {
        console.error('push delivery failed', { reason: err instanceof Error ? err.message : 'send_error' })
      }
    }
  }

  const { error } = await admin
    .from('notification_outbox')
    .update({ status, scrubbed_at: new Date().toISOString() })
    .eq('id', row.id)
  if (error) throw error
  return status
}
