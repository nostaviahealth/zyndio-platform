// TC-011 / TC-026 / R-AUTH-M8: which Edge Functions skip the gateway JWT check,
// and the Cloudflare proxy worker taking its target from the Worker env.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module without types
import worker, { supabaseOrigin } from '../../supabase/proxy-worker.js';

const toml = readFileSync(resolve(__dirname, '../../supabase/config.toml'), 'utf8');

describe('supabase/config.toml verify_jwt', () => {
  it('only the three partner/webhook functions with their own auth turn the JWT check off', () => {
    const off = [...toml.matchAll(/^\[functions\.([\w-]+)\]\s*\nverify_jwt\s*=\s*false\s*$/gm)].map((m) => m[1]).sort();
    expect(off).toEqual(['handle-revenuecat-webhook', 'partner-api', 'treatment-events']);
    expect(toml.match(/verify_jwt\s*=\s*false/g)).toHaveLength(3);
  });

  it('the RevenueCat handler still checks its shared secret itself', () => {
    const src = readFileSync(resolve(__dirname, '../../supabase/functions/handle-revenuecat-webhook/index.ts'), 'utf8');
    expect(src).toContain("isAuthorizedRevenueCatRequest(req.headers.get('Authorization'), expectedSecret)");
  });
});

describe('supabase/proxy-worker.js', () => {
  it('reads SUPABASE_URL from the Worker env (https only), never a placeholder', () => {
    expect(supabaseOrigin({ SUPABASE_URL: 'https://fictional-ref.supabase.co/' })).toBe('https://fictional-ref.supabase.co');
    expect(supabaseOrigin({})).toBeNull();
    expect(supabaseOrigin(undefined)).toBeNull();
    expect(supabaseOrigin({ SUPABASE_URL: 'http://fictional-ref.supabase.co' })).toBeNull();
    expect(supabaseOrigin({ SUPABASE_URL: 'not a url' })).toBeNull();
    const src = readFileSync(resolve(__dirname, '../../supabase/proxy-worker.js'), 'utf8');
    expect(src).not.toContain('YOUR-PROJECT-REF');
    expect(src).not.toContain('globalThis.SUPABASE_URL');
  });

  it('answers 500 when SUPABASE_URL is not set, without forwarding', async () => {
    const res = await worker.fetch(new Request('https://proxy.example.test/rest/v1/'), {}, {});
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('proxy_not_configured');
  });

  it('still blocks direct GoTrue password updates (R-AUTH-M8)', async () => {
    const req = new Request('https://proxy.example.test/auth/v1/user', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'fictional-password-123' }),
    });
    const res = await worker.fetch(req, { SUPABASE_URL: 'https://fictional-ref.supabase.co' }, {});
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('direct_password_update_disabled');
  });
});
