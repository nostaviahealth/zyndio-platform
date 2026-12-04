import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AI_PROVIDER_DISABLED_ERROR,
  AI_PROVIDER_FLAG,
  AI_PROVIDER_NOT_CONFIGURED_ERROR,
  aiProviderKey,
} from '../../supabase/functions/_shared/aiProvider.ts';

const env = (vars: Record<string, string>) => ({ get: (k: string) => vars[k] });

describe('AI provider gate (no health data to the provider until a BAA covers it)', () => {
  it('a key alone never switches the provider on', () => {
    expect(aiProviderKey(env({ GEMINI_API_KEY: 'k' }))).toEqual({ ok: false, error: AI_PROVIDER_DISABLED_ERROR, status: 503 });
  });

  it('only the exact value "true" enables it', () => {
    for (const v of ['1', 'TRUE', 'yes', 'on', ' true', 'false', '']) {
      expect(aiProviderKey(env({ [AI_PROVIDER_FLAG]: v, GEMINI_API_KEY: 'k' })).ok, v).toBe(false);
    }
  });

  it('enabled without a key is "not configured"', () => {
    expect(aiProviderKey(env({ [AI_PROVIDER_FLAG]: 'true' }))).toEqual({ ok: false, error: AI_PROVIDER_NOT_CONFIGURED_ERROR, status: 500 });
  });

  it('enabled with a key returns the key', () => {
    expect(aiProviderKey(env({ [AI_PROVIDER_FLAG]: 'true', GEMINI_API_KEY: 'fictional' }))).toEqual({ ok: true, apiKey: 'fictional' });
  });

  it('every Edge Function that calls Gemini reads the key through the gate, never directly', () => {
    for (const fn of ['intelligence', 'embed-memory', 'search-memory']) {
      const src = readFileSync(`supabase/functions/${fn}/index.ts`, 'utf8');
      expect(src, fn).toContain('aiProviderKey(Deno.env)');
      expect(src, fn).not.toContain("Deno.env.get('GEMINI_API_KEY')");
    }
    const extractor = readFileSync('supabase/functions/_shared/labExtractor.ts', 'utf8');
    expect(extractor).toContain('aiProviderKey(env)');
    expect(extractor).not.toContain("env.get('GEMINI_API_KEY')");
  });
});

describe('push text (APP-10)', () => {
  it('the server push text is the same neutral line the app shows for local notifications', async () => {
    const { PUSH_BODY, buildPushMessage } = await import('../../supabase/functions/_shared/pushSender.ts');
    const dart = readFileSync('flutter_app/lib/services/notification_service.dart', 'utf8');
    expect(dart).toContain(`const kNotificationBody = '${PUSH_BODY}';`);
    expect(Object.keys((buildPushMessage('t') as { message: object }).message).sort()).toEqual(['android', 'apns', 'notification', 'token']);
  });
});
