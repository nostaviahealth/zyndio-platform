import { assert, assertEquals } from 'https://deno.land/std@0.168.0/testing/asserts.ts'
import {
  PUSH_BODY,
  PUSH_TITLE,
  buildPushMessage,
  deliverPush,
  fcmConfigFromEnv,
  resetPushTokenCache,
  sendPush,
  signServiceAccountJwt,
  type FcmConfig,
  type PushAdmin,
} from './pushSender.ts'

// A throwaway key generated per run; fictional project and service account.
async function fictionalConfig(): Promise<{ cfg: FcmConfig; publicKey: CryptoKey }> {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
  let bin = ''
  for (const b of der) bin += String.fromCharCode(b)
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(bin).match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----\n`
  return {
    cfg: { projectId: 'zyndio-fictional', clientEmail: 'push@zyndio-fictional.iam.gserviceaccount.com', privateKeyPem: pem },
    publicKey: pair.publicKey,
  }
}

function b64urlDecode(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

Deno.test('fcmConfigFromEnv: reads raw or base64 service-account JSON, rejects junk', async () => {
  const { cfg } = await fictionalConfig()
  const json = JSON.stringify({ project_id: cfg.projectId, client_email: cfg.clientEmail, private_key: cfg.privateKeyPem })
  assertEquals(fcmConfigFromEnv({ get: () => json })?.projectId, 'zyndio-fictional')
  assertEquals(fcmConfigFromEnv({ get: () => btoa(json) })?.clientEmail, cfg.clientEmail)
  assertEquals(fcmConfigFromEnv({ get: () => undefined }), null)
  assertEquals(fcmConfigFromEnv({ get: () => '{"project_id":"x"}' }), null)
  assertEquals(fcmConfigFromEnv({ get: () => 'not json' }), null)
})

Deno.test('signServiceAccountJwt: RS256, verifiable, scoped to FCM', async () => {
  const { cfg, publicKey } = await fictionalConfig()
  const jwt = await signServiceAccountJwt(cfg, 1_800_000_000)
  const [h, c, s] = jwt.split('.')
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', publicKey, b64urlDecode(s), new TextEncoder().encode(`${h}.${c}`))
  assert(ok, 'signature must verify with the public key')
  const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(c)))
  assertEquals(claims.iss, cfg.clientEmail)
  assertEquals(claims.scope, 'https://www.googleapis.com/auth/firebase.messaging')
  assertEquals(claims.exp - claims.iat, 3600)
})

Deno.test('buildPushMessage: fixed neutral text and nothing else (APP-10)', () => {
  const msg = buildPushMessage('device-token-1') as { message: Record<string, unknown> }
  assertEquals(msg.message.notification, { title: PUSH_TITLE, body: PUSH_BODY })
  assertEquals('data' in msg.message, false)
  assertEquals(PUSH_BODY, 'You have a new update in the Zyndio app.')
})

function fakeFetch(fcmStatus: number, fcmBody = '{}') {
  const calls: Array<{ url: string; init: RequestInit }> = []
  const f = async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    if (url.startsWith('https://oauth2.googleapis.com/')) {
      return new Response(JSON.stringify({ access_token: 'fictional-access', expires_in: 3600 }), { status: 200 })
    }
    return new Response(fcmBody, { status: fcmStatus })
  }
  return { f, calls }
}

Deno.test('sendPush: gets an OAuth token, posts to the project, caches the token', async () => {
  resetPushTokenCache()
  const { cfg } = await fictionalConfig()
  const { f, calls } = fakeFetch(200)
  assertEquals(await sendPush(cfg, 'device-token-1', f, 1_800_000_000_000), 'sent')
  assertEquals(await sendPush(cfg, 'device-token-2', f, 1_800_000_010_000), 'sent')
  assertEquals(calls.filter((c) => c.url.startsWith('https://oauth2')).length, 1)
  const send = calls.find((c) => c.url.includes('fcm.googleapis.com'))!
  assertEquals(send.url, 'https://fcm.googleapis.com/v1/projects/zyndio-fictional/messages:send')
  assertEquals((send.init.headers as Record<string, string>).Authorization, 'Bearer fictional-access')
})

Deno.test('sendPush: 404 or UNREGISTERED means a dead token; other errors fail', async () => {
  resetPushTokenCache()
  const { cfg } = await fictionalConfig()
  assertEquals(await sendPush(cfg, 't', fakeFetch(404).f), 'unregistered')
  assertEquals(await sendPush(cfg, 't', fakeFetch(400, '{"error":{"details":[{"errorCode":"UNREGISTERED"}]}}').f), 'unregistered')
  assertEquals(await sendPush(cfg, 't', fakeFetch(500).f), 'failed')
})

function fakeAdmin(fcmToken: string | null) {
  const updates: Array<{ table: string; vals: Record<string, unknown> }> = []
  const admin: PushAdmin = {
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: fcmToken === null ? null : { fcm_token: fcmToken }, error: null }) }) }),
      update: (vals: Record<string, unknown>) => ({
        eq: async () => {
          updates.push({ table, vals })
          return { error: null }
        },
      }),
    }),
  }
  return { admin, updates }
}

Deno.test('deliverPush: no FCM config stays on the stub and sends nothing', async () => {
  const { admin, updates } = fakeAdmin('device-token-1')
  let called = false
  const status = await deliverPush(admin, { id: 'r1', userId: 'u1' }, {
    env: { get: () => undefined },
    fetch: async () => {
      called = true
      return new Response('{}')
    },
  })
  assertEquals(status, 'sent_stub')
  assertEquals(called, false)
  assertEquals(updates.at(-1)!.vals.status, 'sent_stub')
})

Deno.test('deliverPush: sends to the saved token and marks the row sent', async () => {
  resetPushTokenCache()
  const { cfg } = await fictionalConfig()
  const env = { get: (k: string) => (k === 'FCM_SERVICE_ACCOUNT_JSON' ? JSON.stringify({ project_id: cfg.projectId, client_email: cfg.clientEmail, private_key: cfg.privateKeyPem }) : undefined) }
  const { admin, updates } = fakeAdmin('device-token-1')
  const { f, calls } = fakeFetch(200)
  assertEquals(await deliverPush(admin, { id: 'r1', userId: 'u1' }, { env, fetch: f }), 'sent')
  const body = JSON.parse(String(calls.find((c) => c.url.includes('fcm.googleapis.com'))!.init.body))
  assertEquals(body.message.token, 'device-token-1')
  assertEquals(updates.at(-1), { table: 'notification_outbox', vals: { status: 'sent', scrubbed_at: updates.at(-1)!.vals.scrubbed_at } })
})

Deno.test('deliverPush: a dead token is cleared; no token marks failed', async () => {
  resetPushTokenCache()
  const { cfg } = await fictionalConfig()
  const env = { get: (k: string) => (k === 'FCM_SERVICE_ACCOUNT_JSON' ? JSON.stringify({ project_id: cfg.projectId, client_email: cfg.clientEmail, private_key: cfg.privateKeyPem }) : undefined) }

  const dead = fakeAdmin('device-token-old')
  assertEquals(await deliverPush(dead.admin, { id: 'r2', userId: 'u2' }, { env, fetch: fakeFetch(404).f }), 'failed')
  assertEquals(dead.updates[0], { table: 'patient_accounts', vals: { fcm_token: null } })

  const none = fakeAdmin(null)
  assertEquals(await deliverPush(none.admin, { id: 'r3', userId: 'u3' }, { env, fetch: fakeFetch(200).f }), 'failed')
  assertEquals(none.updates.at(-1)!.vals.status, 'failed')
})
