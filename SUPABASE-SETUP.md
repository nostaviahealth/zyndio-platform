# Supabase Setup

This repo runs against a **local-only** Supabase project. There is no hosted/linked Supabase project
for this card — `supabase link` must never be run here, and `supabase/config.toml` has no project
ref or hosted URL (`project_id = "zyndio-local"` is a local-only identifier). A live dev project is
tracked separately and out of scope until it exists.

## 1. Prerequisites

- [Supabase CLI](https://supabase.com/docs/guides/cli) (`supabase --version`)
- Docker (the CLI runs Postgres/GoTrue/Storage/etc. in containers)
- Deno (for Edge Functions — `which deno`)

## 2. Start the local stack

From the repo root:

```bash
supabase start
```

This brings up Postgres, GoTrue (auth), Storage, Studio, Inbucket, and the Edge Functions runtime
from `supabase/config.toml`. Notable local-only settings in that file:

- `[auth] enable_signup = false` — the web admin is invite-only; there is no public sign-up route
  (GoTrue's own `/signup` endpoint is also closed, not just hidden in the UI).
- `[auth.mfa] max_enrolled_factors = 1`, `[auth.mfa.totp] enroll_enabled = true` /
  `verify_enabled = true` — one TOTP authenticator per account.
- `[auth.hook.mfa_verification_attempt]` — a Postgres function hook backs the server-side
  5-attempt/15-minute lockout shared across password, TOTP, and recovery-code checks.

Get your local URL/keys at any time with:

```bash
supabase status
```

CI may start the stack with `-x <service>` to skip services this card doesn't exercise (e.g.
`storage`, `inbucket`) — the defaults in `config.toml` are the full local-dev set.

## 3. Apply the schema

```bash
supabase db reset
```

Applies every migration in `supabase/migrations/` (in order) to a fresh local database. This is the
**only** supported way to get the TC-005 schema/RLS policies into your local database — do not run
anything under `supabase/_legacy/` (pre-TC-005 SQL for tables the old patient-app pages still use;
kept for reference only, `git mv`'d out of the active migration path, see
[`supabase/_legacy/README.md`](./supabase/_legacy/README.md)). Re-run `supabase db reset` any time
you pull new migrations or want a clean slate.

## 4. Run the test suites

```bash
supabase test db                   # pgTAP: schema, RLS, role matrix, lockout, recovery codes, audit log
npm run lint && npm test           # web admin unit/component tests
bash scripts/integration-local.sh  # vitest integration tests against this local stack + Edge Functions
```

See the root [README.md](./README.md#local-supabase--integration-tests) for what each of these
covers and how `scripts/integration-local.sh` sources its own env.

## 5. Configure environment variables

```bash
cp .env.example .env
```

Fill in `.env` with the values from `supabase status`:

```
VITE_SUPABASE_URL=<API URL from `supabase status`>
VITE_SUPABASE_ANON_KEY=<anon key from `supabase status`>
SUPABASE_SERVICE_KEY=<service_role key from `supabase status`>
ADMIN_EMAIL=<email for your local admin account>
ADMIN_PASSWORD=<strong password — 12+ chars, upper/lower/number/symbol, not on the common-password blocklist>
```

Never commit `.env` (it's gitignored) and never put a real/shared password in it.

For the Flutter app, also copy and fill `flutter_app/dart_defines.example.json` →
`flutter_app/dart_defines.json` (gitignored) with the same Supabase URL/anon key, pointed at your
local stack (`http://127.0.0.1:54321` by default) for local runs.

## 6. Create the first admin

```bash
npm run admin:setup
```

See [admin-setup.md](./admin-setup.md) for what this does, the credentials model, and how every
subsequent account is created via an in-app invite instead.

## 7. Stop the stack

```bash
supabase stop
```

`supabase stop --no-backup` also discards the local database if you want a truly clean restart
(equivalent to never having run `supabase db reset`).

## Deploy checklist — patient sign-in emails (TC-006)

Patients sign in with a 6-digit code that the `patient-request-login-code` Edge Function
emails to them. Until the SMTP secrets below are set, nothing is sent (the code only sits in
`notification_outbox`), so **real patients cannot sign in**.

1. Pick a mailbox that can send over **SMTP on port 465 (implicit TLS)**. Supabase Edge
   Functions block outbound ports 25 and 587, so a provider that only offers 587 (for example
   Microsoft 365) will not work. Google Workspace (`smtp.gmail.com`, with an app password),
   Zoho, Amazon SES, Brevo, Postmark and Resend all offer 465.
2. Send from your own domain and set up SPF, DKIM and DMARC for it, or codes will land in spam.
3. Set the secrets on the hosted project (values never go in the repo):

   ```bash
   supabase secrets set SMTP_HOST=smtp.example.com SMTP_PORT=465 \
     SMTP_USERNAME=<smtp login> SMTP_PASSWORD=<smtp password> \
     SMTP_FROM=<from address on your domain> SMTP_FROM_NAME=Zyndio
   ```

4. Redeploy `patient-request-login-code` and `process-outbox`, then sign in with an enrolled
   test patient. Each `notification_outbox` row for the code should end as `status = 'sent'`;
   `failed` means the mail server refused. The function logs the SMTP stage and code, never the
   recipient or the code.

The code system itself is unchanged: 10-minute expiry, single use, 5 wrong tries lock the
account for 15 minutes, and a per-IP failure throttle. The email goes out after the response
is sent, so response timing still doesn't reveal which emails are enrolled.

Real templates: the sign-in code, the **patient enrolment invite** (install the app, sign in
with this email) and the **care-team (staff) invite**. The staff invite links to
`<ADMIN_ORIGIN>/#/admin/invite/<token>`, so also set
`supabase secrets set ADMIN_ORIGIN=https://<deployed admin portal>`; without it staff invites
are not sent (the function logs `template_unrenderable`). Email-verification, password-reset
and email-change rows still use the logged stub: they belong to the password sign-up flow,
which is off.

The admin portal's own "Forgot password" uses Supabase Auth's built-in email, not this outbox.
On the hosted project set **Authentication → SMTP** to the same mailbox, and set
**Authentication → URL configuration** (Site URL = the admin portal origin, redirect URL
`<admin origin>/#/admin/reset-password`). `supabase/config.toml` only covers the local stack.

## Deploy checklist — AI provider (Gemini) and the BAA

No patient data reaches the AI provider unless **both** secrets are set:

```bash
supabase secrets set GEMINI_API_KEY=<key> AI_PROVIDER_ENABLED=true
```

`AI_PROVIDER_ENABLED=true` is the BAA gate: on the production project set it only once a
signed BAA covers the provider. Dev/staging projects with fictional data only may set it to
try the AI features. Without it the companion, food analysis, memory and lab extraction
answer `503 ai_provider_disabled` and never call the provider. Lab extraction additionally
needs `LAB_AI_EXTRACTION_ENABLED=true` (optional: `LAB_EXTRACTION_MODEL`,
`LAB_CONFIDENCE_THRESHOLD`). The per-clinic kill switch in
[docs/ops/ai-kill-switch.md](./docs/ops/ai-kill-switch.md) still applies on top.

## Deploy checklist — push notifications (APP-10)

1. Create a Firebase project, add the iOS (`com.zyndio.app`) and Android (`com.zyndio.app`)
   apps, upload the **APNs auth key** under Cloud Messaging, and put
   `GoogleService-Info.plist` / `google-services.json` in the app (not in the repo).
2. Create a service account key with the *Firebase Cloud Messaging API Admin* role and set it:
   `supabase secrets set FCM_SERVICE_ACCOUNT_JSON="$(base64 < key.json)"`.
3. Redeploy `process-outbox`. Anything that should notify a patient inserts a
   `notification_outbox` row with `type = 'patient_push'` and `user_id` = the patient; the
   push always shows the fixed neutral text "You have a new update in the Zyndio app."
   Without the secret, push rows end as `sent_stub`.
4. Set `aps-environment` to `production` in `ios/Runner/Runner.entitlements` for App Store
   builds.

## Deploy checklist — other Edge Function secrets

| Secret | Needed for |
|---|---|
| `JWT_SECRET` | `process-outbox` verifies the service-role JWT itself (TC-011) |
| `PARTNER_API_TOKEN` or `OUTCOMES_PARTNER_API_KEY`, `PARTNER_ORG_ID` or `OUTCOMES_PARTNER_ORG_ID`, `OUTCOMES_PARTNER_SECRET` | `treatment-events`, `outcomes-sandbox` |
| `ZYNDIO_DEFAULT_ORG_ID` | default clinic for enrolment |
| `TELEHEALTH_ADAPTER`, `TELEHEALTH_LIVE_ALLOW` | telehealth connector (leave unset until a partner is live) |
| `WEBHOOKS_ALLOW_LOCAL_RECEIVERS` | **must stay unset in production** |

## Deploy checklist — client IP behind the Cloudflare proxy

If an environment's apps reach Supabase through `supabase/proxy-worker.js`, set the Worker's
`SUPABASE_URL` variable in Cloudflare (the Worker answers 500 without it), and
set `supabase secrets set TRUSTED_PROXY_HOPS=1` so per-IP rate limits key on the
visitor rather than the worker. Leave it unset when apps call Supabase directly.
See [docs/RISKS.md § R-CLIENT-IP](./docs/RISKS.md).

## Deploy checklist (Henry) — TC-026 RevenueCat webhook

Before any environment that receives RevenueCat webhooks goes live:

1. Set the `REVENUECAT_WEBHOOK_AUTH` secret on the `handle-revenuecat-webhook`
   Edge Function (`supabase secrets set REVENUECAT_WEBHOOK_AUTH=<a long random
   value>` — never commit the real value) to the same shared secret configured
   as the Authorization header value in the RevenueCat dashboard's webhook
   settings. Missing/unset = every request is rejected with 401 (fail closed).

## Deploy checklist (Henry) — TC-012 record matching

Before any environment that issues or redeems link codes goes live:

1. **Create the Vault pepper** (fictional example value shown — use a long random secret per env; **never commit the real value**):

   ```sql
   -- Run as a privileged role against the target database (once per environment).
   select vault.create_secret(
     '<generate-a-long-random-pepper-per-environment>',
     'link_code_pepper',
     'HMAC pepper for patient link codes (TC-012)'
   );
   ```

   Verify (should return one row; do not select `decrypted_secret` into logs):

   ```sql
   select name, created_at from vault.secrets where name = 'link_code_pepper';
   ```

   If this secret is missing, `issue_telehealth_link_otp` / `issue_clinic_link_code` /
   `redeem_*` refuse with `link_code_pepper secret is not configured in Vault`.

2. **Edge env — org id (Clara L19):** set `ZYNDIO_DEFAULT_ORG_ID` to the clinic org UUID
   for this environment, **or** ensure the telehealth connector `locateForCodeRequest`
   returns `orgId` on a unique match. There is no hard-coded fallback UUID.

   APP-01 reuses the same variable. Patients join only from a care-team invite and sign
   in with an emailed 6-digit code (`patient-request-login-code` /
   `patient-verify-login-code`). Open self-sign-up (`patient-signup`) stays refused with
   `signup_disabled` unless that org turns it on:

   ```sql
   update public.organizations set patient_self_signup_enabled = true where id = '<org uuid>';
   ```

   If `ZYNDIO_DEFAULT_ORG_ID` is unset, self-sign-up is closed. Deploy the three new
   functions (`patient-request-login-code`, `patient-verify-login-code`,
   `patient-auth-config`) the same way as the other public `patient-*` functions. The app
   calls them with only the anon key.

3. **Optional — clinic-code breaker (Clara L20):** documented default is **100 failures /
   15 minutes**. Override with GUC if needed:

   ```sql
   alter database postgres set app.clinic_code_breaker_threshold = '100';
   ```

4. Confirm `TELEHEALTH_ADAPTER=fake` (or unset) for non-production; live adapter stays
   refused without `TELEHEALTH_LIVE_ALLOW=1` (phase 2).

5. **Stale-OTP outbox scrub (Clara L21) is automatic via pg_cron** — job
   `tc012_scrub_stale_otp` runs every 5 minutes and calls
   `public.scrub_stale_telehealth_outbox()` (via a SECURITY DEFINER wrapper, since
   pg_cron jobs run outside `service_role`). No manual scheduling needed on the
   local stack. **Hosted Supabase projects must enable the `pg_cron` extension**
   (Dashboard → Database → Extensions) before this migration applies — if it's
   not enabled, the migration enabling it will fail and must be applied after
   turning pg_cron on for that project.

