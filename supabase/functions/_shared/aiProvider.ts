// The AI provider (Gemini) gate. Patient data reaches the provider only when
// AI_PROVIDER_ENABLED is exactly "true" AND GEMINI_API_KEY is set. Setting the
// key alone never switches AI on.
//
// Production: set AI_PROVIDER_ENABLED=true only once a signed BAA covers the
// provider (docs/COMPLIANCE_SECURITY_PACK.md). Local/dev/staging projects with
// fictional data only may set it to try the AI features.
//
// The per-feature, per-clinic kill switch (aiFeatureSwitch.ts) still applies on
// top of this gate. No Deno/npm imports, so it is testable from both runtimes.

export const AI_PROVIDER_FLAG = 'AI_PROVIDER_ENABLED'
export const AI_PROVIDER_DISABLED_ERROR = 'ai_provider_disabled'
export const AI_PROVIDER_NOT_CONFIGURED_ERROR = 'AI service not configured'

type Env = { get(key: string): string | undefined }

export type AiProviderKey =
  | { ok: true; apiKey: string }
  | { ok: false; error: typeof AI_PROVIDER_DISABLED_ERROR | typeof AI_PROVIDER_NOT_CONFIGURED_ERROR; status: 503 | 500 }

/** The Gemini key, or why the provider may not be called. */
export function aiProviderKey(env: Env): AiProviderKey {
  if (env.get(AI_PROVIDER_FLAG) !== 'true') {
    return { ok: false, error: AI_PROVIDER_DISABLED_ERROR, status: 503 }
  }
  const apiKey = env.get('GEMINI_API_KEY') ?? ''
  if (!apiKey) return { ok: false, error: AI_PROVIDER_NOT_CONFIGURED_ERROR, status: 500 }
  return { ok: true, apiKey }
}
