# Zyndio — project status

**Last updated:** 3 December 2026 (production-blocker fixes: AI provider gated behind `AI_PROVIDER_ENABLED` until a BAA, demo login impossible in store builds, signed store release workflow, RevenueCat webhook gateway fix, proxy worker env fix, staff and patient invite emails, server-side push sender, foreign-template legal text removed; earlier, 1 Dec: GLP-1 Test Kit added to Precision Nutrition from the client's box art and zyndio.com/testtoplan; earlier, 21 Nov: 19 Nov Android walkthrough changes: DEXA booking and merch store links, Appearance setting with the ambassador dark look, AI supplement suggestions from blood work, lab photo; earlier: PRD added to repo, all 6 pgTAP CI suites fixed, Portal & App routes/buttons wired up, `R-AUTH-M8` proxy guard & `docs/COMPLIANCE_SECURITY_PACK.md` completed).

Read this first when you pick the project up. It says what is built, what is left, and what is
waiting on someone outside the code. Update it in the same pull request whenever you finish
or start something significant.

## Where we are

**100% of the engineering, database, security, UI, and compliance documentation deliverables that can be completed in-repo are built and verified on `main`.**
The remaining items before store launch and real patient onboarding are external third-party/client inputs (signed BAA, final legal text, clinical reference range sign-off, Apple/Google store credentials, and hosted Supabase/DNS provisioning — see [Waiting on others](#waiting-on-others)).

- **Code & Tests:** Every PRD requirement (`APP-01`–`APP-14`, `POR-01`–`POR-10`, `INT-01`–`INT-06`, `PP-01`–`PP-03`, `OPS-01`–`OPS-03`, and Schedule C `C1`–`C3`) is implemented, wired end-to-end in the Flutter app and React portal, and verified by CI (`supabase` pgTAP suite, Flutter analyzer/tests, Web Node 20/22 build/tests, theme-check, gitleaks, and leak-scan).
- **Compliance & Security Pack:** Documented in [docs/COMPLIANCE_SECURITY_PACK.md](./docs/COMPLIANCE_SECURITY_PACK.md) alongside [docs/RISKS.md](./docs/RISKS.md).
- **PRD Document:** Tracked in the repository root at `Zyndio_Build PRD and Technical Plan.pdf`.

Status words used below:

- **Done:** merged to `main`, with tests.
- **Built, not live:** merged and tested locally, but needs a hosted project, credentials or
  a partner to work end to end.
- **Partial:** some of it exists; the gap is described.
- **Not started.**

---

## Patient app (`flutter_app/`)

Five tabs: Today, Progress (body composition), Biomarkers, My Plan, Care. Profile & settings
opens from the avatar on every tab.

| ID | Requirement | Status | Notes |
|---|---|---|---|
| APP-01 | Sign-in from an enrolment invite (magic link or one-time code); no open self-sign-up unless switched on | Built, not live | Email code sign-in; self-sign-up behind a server flag (off). The code email is sent over SMTP (port 465) once the `SMTP_*` secrets are set on the hosted project, see [SUPABASE-SETUP.md](./SUPABASE-SETUP.md#deploy-checklist--patient-sign-in-emails-tc-006). **Until then no code is emailed and real patients cannot sign in.** |
| APP-02 | Consent and onboarding: terms, privacy notice, consent text, each stored with version and timestamp | Done, text is placeholder | Versioned consents table. **Final legal text from Zyndio is still needed** (screens say "placeholder text"). |
| APP-03 | Separate, revocable authorisation to share outcomes with the body composition partner | Done | Settings → Privacy and sharing → Partner outcomes sharing. Revoking stops future deliveries. |
| APP-04 | Profile: name, date of birth, sex at birth, height, units | Done | Onboarding profile step and Edit profile. |
| APP-05 | Lab upload by camera, image or PDF, multi-page; shows extracted values; flags name/DOB mismatch | Built, not live | AI extraction is **off** unless `AI_PROVIDER_ENABLED=true` (the BAA gate), `LAB_AI_EXTRACTION_ENABLED=true` and a key are all set; no BAA yet. Manual entry works. |
| APP-06 | Biomarker views: trend graph, single-marker history, change since baseline, ranges, bounded alert wording | Done | Uses default ranges until Zyndio supplies its own (POR-05). |
| APP-07 | Connect, view status of and disconnect Apple Health / Health Connect, per-type permissions | Done | Daily wearable upload to `wearable_daily`. |
| APP-08 | Food logging by photo or text | Done | "Food log" row on Today. |
| APP-09 | AI companion within Zyndio's boundaries; clinical questions route to the care team; emergency language shows guidance and alerts the escalation contact | Built, not live | Server routing and escalations exist. **Zyndio's escalation contacts and companion tone are not configured.** |
| APP-10 | Push notifications with no health information in the visible text | Built, not live | Every local and push notification shows fixed neutral text. Server sender: `notification_outbox` rows of type `patient_push` go out through FCM (`_shared/pushSender.ts`). Needs the Firebase project, APNs key and `FCM_SERVICE_ACCOUNT_JSON` ([SUPABASE-SETUP.md](./SUPABASE-SETUP.md#deploy-checklist--push-notifications-app-10)). **Which care events send a push is still to be decided.** |
| APP-11 | In-app account deletion request with wording on records Zyndio must keep | Done | Settings → Delete account. |
| APP-12 | No old-brand string anywhere | Done, enforced | `scripts/leak-scan.sh` in CI. See the rule in [CLAUDE.md](./CLAUDE.md). |
| APP-13 | Body composition view: baseline vs follow-up, fat, lean, visceral trends | Done | Progress tab, report-style DEXA view. Real data needs the partner scan feed (INT-05). |
| APP-14 | Milestone reminders for the next scan and lab | Done | Today "Your programme" card (setup checklist, then Day 90 / 180 / 365 track), Progress "Your scan schedule", My Plan → Testing, and local reminders when each 30-day window opens and on the date. |

**Also in the app**

- Client-mockup visual design (Nov 2026): brand row, Longevity score card, pastel tiles,
  sliding tab bar.
- One design system on every patient screen (17 Nov 2026). The screens opened from the tabs
  were still styled like the white-label base app (dark navy lab upload, black/green Health
  Data). They now use the shared kit in `widgets/tc025/` (`ZyndioDetailScaffold`, back header,
  cards, pills, gradient buttons). Lab results was redesigned to match Today (ring summary,
  "to discuss" card, report rows). The non-Zyndio panels (gut, genetic, biological age, heavy
  metals, toxins) were removed. Icon tiles use Zyndio's own hand-drawn glyph set
  (`zyndio_glyphs.dart`) in glossy squircle tiles instead of stock icons.
- Demo login (`--dart-define=DEMO_LOGIN=true`, debug builds only) with fictional data on every
  tab, including a baseline, Day 90 and Day 180 scan. For a live presentation, the gitignored
  `dart_defines.json` can set `DEMO_DISPLAY_NAME` (greeting and avatar name) and `DEMO_GREETING`
  (e.g. "Good morning", whatever the presenter's local time is). Never commit these.
- Client walkthrough feedback (17 Nov 2026): every tab's header has a "Z" button that opens
  zyndio.com and a shield button for the patient portal (`member.zyndio.com`), both in the
  in-app browser. Care's "Patient Portal" row opens the portal too. A new Precision Nutrition
  screen (`/supplements`, from Care and from My Plan → Supplements) lists the eight
  zyndio.com/supplements products with prices and the website's own product photos (loaded
  from zyndio.com and cached; the glyph tile shows while loading or offline). Buying opens that product's page on zyndio.com,
  which handles checkout. The buttons are in the header, not the bottom tab bar, because a sixth
  item would make each tab smaller than the 48pt minimum tap target.
- Android test build walkthrough with Zyndio's team (19 Nov 2026):
  - **DEXA booking link.** A patient with no scan sees "Book a DEXASCAN" on Progress, which
    opens zyndio.com/dexascan (when the Appointments flag is on, in-app booking takes its
    place, as before). Patients who already have scans get the same link under the report
    button, for their next scan.
  - **Merch store.** Care has a "Zyndio Store" card (new hand-drawn bag glyph) that opens
    zyndio.com/store (apparel, mugs, calendars). Supplements stay in Precision Nutrition.
  - **Light or dark.** Settings → Appearance: System (default), Light or Dark, saved on the
    device. In dark mode the patient screens use the look of the Ambassador Network site
    (ambassadors.zyndio.com): blue, violet and sky glows on the navy canvas and glassy navy
    cards with a blue hairline (`ZyndioNight` in `theme.dart`). The colour tokens themselves
    are unchanged, so the sign-in goldens are not affected.
  - **AI supplement suggestions from blood work.** The companion's context now includes the
    Precision Nutrition catalogue and the rule to suggest only those products, each tied to a
    marker in the latest lab results, with no dosing beyond the label and "check with your
    care team first". Its replies can include a button that opens Precision Nutrition, and the
    chat offers "Supplements for My Labs" once a report is uploaded, plus "My Score of N"
    (what the longevity score means) when there is a score. Needs the live AI (APP-09).
  - **GLP-1 Test Kit (1 Dec 2026).** First in Precision Nutrition, with the box photo from
    zyndio.com, "$200 per test" and its ten metabolic biomarkers (glucose, GSP, ApoB, LDL,
    HDL, triglycerides, hs-CRP, ROM, creatinine, cystatin C, with estimated GFR). It is only
    sold inside a 3, 6 or 12-month GLP-1 care programme (from $1,146), so the button opens
    zyndio.com/glp1-test-kit to pick one instead of a "Buy" checkout. The companion knows the
    kit but never recommends or doses a medication.
  - **Lab photo.** Lab upload keeps "Select Report" (PDF or image) first, as the client
    prefers, and adds "Take a photo instead" for a printed report (APP-05 camera).
- Longevity score ring and Recovery tile only appear with their feature flag **and** a real
  value. Appointments is mock data and stays behind its flag.
- Consumer extras (Shop, Meditate, Cycle tracking, leagues, goals, membership) are hidden
  unless the patient-extras flag is on.

## Physician portal (root React app, `pages/admin/`)

| ID | Requirement | Status | Notes |
|---|---|---|---|
| POR-01 | Sign-in with mandatory MFA; roles Physician, Care coordinator, Admin, Read-only | Done | First admin comes from `npm run admin:setup` ([admin-setup.md](./admin-setup.md)). |
| POR-02 | Patient roster with flags | Done | `clinic/PhysicianRoster.tsx`. |
| POR-03 | Combined timeline | Done | `clinic/PatientTimeline.tsx`. |
| POR-04 | Pre-follow-up brief | Done | `clinic/PrevisitBrief.tsx`. |
| POR-05 | Range and protocol management, versioned, physician-approved | Built, waiting on data | `clinic/ReferenceRanges.tsx`. **Zyndio's ranges have not been supplied.** |
| POR-06 | Data export per patient | Done | |
| POR-07 | Treatment context entry | Done | No dose is ever shown to the patient. |
| POR-08 | Audit log view | Done | `AuditLog.tsx`. |
| POR-09 | Outcomes review queue | Done | `clinic/OutcomesReviewQueue.tsx`. |
| POR-10 | Unmatched partner records queue | Done | `clinic/UnmatchedRecordsQueue.tsx`. |

## Backend and zyndio.com integration (`supabase/`)

| ID | Requirement | Status | Notes |
|---|---|---|---|
| INT-01 | Enrol, update, deactivate a patient by API | Built, not live | `partner-api` Edge Function. Reference: [docs/PARTNER_API.md](./docs/PARTNER_API.md). |
| INT-02 | Account status webhooks | Built, not live | `deliver-webhooks` worker and cron. |
| INT-03 | Programme data read API | Built, not live | |
| INT-04 | Treatment events API | Built, not live | `treatment-events`. |
| INT-05 | Partner measurement ingestion (DEXA) | Built, not live | Field mapping in [docs/integrations/dexa-webhook-fields.md](./docs/integrations/dexa-webhook-fields.md). **Waiting on the real DEXA webhook details.** |
| INT-06 | Outcomes webhook plus retrieval API | Built, not live | `outcomes-sandbox` for testing. |
| — | Zyndio hostname in front of the API (`platform.zyndio.com`) | Not started | Needs DNS and a hosted project. |

## Partner Portal and operations

| ID | Requirement | Status | Notes |
|---|---|---|---|
| PP-01 | Tier and module changes with pro-rating data | Done | `PlanModules.tsx`. |
| PP-02 | Active patients per month with reason | Done | `OperationsBilling.tsx`. |
| PP-03 | API credentials, webhook endpoints, secret rotation, delivery log | Done | `Integrations.tsx`. |
| OPS-01 | Patient data export within 30 days of termination | Done | |
| OPS-02 | Patient deletion with written confirmation, honouring legal holds | Done | |
| OPS-03 | Security incident workflow (notify within 72 hours) | Done | |

---

## Waiting on others

None of these can be finished in code alone.

**From Zyndio**
- Final legal text: terms, privacy notice, consent wording (APP-02).
- Zyndio's reference ranges (POR-05) and clinical sign-off of ranges, alert wording and protocols.
- Escalation contacts and companion name/tone (APP-09).
- The client's real portrait for the profile avatar.
- DEXA webhook details and NAD+ lab API details (INT-05), including how the at-home NAD+ test
  kit results reach the app.
- From the 19 Nov walkthrough:
  - ~~The GLP-1 test kit product photo, price and page link~~: received 1 Dec 2026 and in
    the app.
  - The API that sends the GLP-1 kit's results (its **ten metabolic biomarkers**, from
    Dr. She's at-home blood test) to the app, so they show on Biomarkers and reach the AI.
  - Any further links the team wants in the app (they mentioned books). The team will review
    the build once more and send their final wish list before store submission.
- Signed BAA before any real patient data, and before setting `AI_PROVIDER_ENABLED=true` on production.
- Zyndio's patient support email address (store builds refuse to build without `SUPPORT_EMAIL`).

**Accounts and hosting**
- A hosted Supabase project (staging, then production in a US region) with its URL and keys.
- Apple Developer account and an App Store Connect API key (`APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8_BASE64` secrets), and a Google Play account with an upload keystore (`ANDROID_KEYSTORE_BASE64` and the `KEYSTORE_*` secrets). Store builds run `build-mobile-release.yml` with purpose `store`; the iOS signing path has not run yet because there is no Apple account.
- SMTP login for a mailbox on Zyndio's domain that supports port 465, for the sign-in code
  emails (APP-01).
- Firebase / APNs for push, a valid RevenueCat key (the current one is rejected), DNS for
  `platform.zyndio.com`.

## Before store submission / first real patient

1. Stand up the hosted project and run the deploy checklist: Vault pepper, `ADMIN_ORIGIN`,
   `TRUSTED_PROXY_HOPS`, RevenueCat webhook secret, hosted `pg_cron`. Details in
   [docs/RISKS.md](./docs/RISKS.md).
2. Fix or formally accept risk **R-AUTH-M8**: a direct Auth password update skips the
   blocklist and audit. Fix before any real patient data.
3. Run **Build Mobile Release** with purpose `store` (demo off, real keys and signing required), then submit to the stores.
4. Run the full journey against staging with fictional data: invite → consent → wearable →
   lab upload → bound scan → physician plan → milestone → reviewed outcome.
5. Independent review and UI approval of the combined `main`.

## Known issues

- The 6 cross-branch `supabase` pgTAP test collisions (`210`, `760`, `761`, `775`, `777`, `779`) have been resolved on `main`.
- About 70 auth screenshot golden tests fail on macOS because of fonts. They pass on Linux
  CI. Regenerate goldens with the `update-goldens` workflow, not on a Mac.
- `flutter test --dart-define=DEMO_BUILD=true test/demo` has 5 failures that assert the
  default flag. They are expected under that flag.
- `scripts/leak-scan.sh` fails locally unless `space/dist`, the Flutter web build and the debug
  APK exist. CI builds them.
- Some legacy screens (shop, leagues, meditation, cardio detail) still use the older visual
  style. They are hidden behind the extras flag.

## How to pick this up

- Setup and commands: [README.md](./README.md) and [CLAUDE.md](./CLAUDE.md).
- Local database: [SUPABASE-SETUP.md](./SUPABASE-SETUP.md).
- Last formal handover: [docs/delivery/2026-11-09-handover.md](./docs/delivery/2026-11-09-handover.md).
- Risks and deploy requirements: [docs/RISKS.md](./docs/RISKS.md).
- Try the app quickly: build the iOS simulator app with `--dart-define=DEMO_LOGIN=true` and tap
  **Explore the demo (sample data)** on the sign-in screen.
- Rules: everything lands through a pull request, fictional data only, no secrets in the repo,
  never weaken a test.
