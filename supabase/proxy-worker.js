/**
 * Supabase Reverse Proxy Worker (Cloudflare)
 * Puts the Zyndio hostname in front of the Supabase project and enforces the
 * R-AUTH-M8 guard below (no direct GoTrue password updates).
 *
 * Instructions:
 * 1. Create a new Worker in the Cloudflare dashboard and paste this code.
 * 2. Set SUPABASE_URL as a Worker environment variable (Settings -> Variables),
 *    e.g. https://<project-ref>.supabase.co. Module Workers receive variables
 *    in `env`, not on globalThis.
 * 3. Deploy and point the app at the Worker's URL; set TRUSTED_PROXY_HOPS=1 on
 *    the Supabase project.
 *
 * Without SUPABASE_URL the Worker answers 500 rather than guessing a target.
 */

export function supabaseOrigin(env) {
    const raw = env && typeof env.SUPABASE_URL === 'string' ? env.SUPABASE_URL.trim() : '';
    if (!raw) return null;
    try {
        const parsed = new URL(raw);
        return parsed.protocol === 'https:' ? parsed.origin : null;
    } catch (_) {
        return null;
    }
}

export default {
    async fetch(request, env, ctx) {
        const SUPABASE_URL = supabaseOrigin(env);
        if (!SUPABASE_URL) {
            return new Response(
                JSON.stringify({ error: 'proxy_not_configured', message: 'Set the SUPABASE_URL Worker variable.' }),
                { status: 500, headers: { 'Content-Type': 'application/json' } },
            );
        }
        const url = new URL(request.url);

        // R-AUTH-M8: Block direct GoTrue password updates so callers cannot
        // bypass the password blocklist and audit log in /functions/v1/change-password.
        if (
            (request.method === 'PUT' || request.method === 'PATCH') &&
            url.pathname.replace(/\/+$/, '') === '/auth/v1/user'
        ) {
            try {
                const bodyClone = await request.clone().json();
                if (bodyClone && typeof bodyClone === 'object' && 'password' in bodyClone) {
                    return new Response(
                        JSON.stringify({
                            error: 'direct_password_update_disabled',
                            message: 'Direct password updates are disabled. Use /functions/v1/change-password.',
                        }),
                        {
                            status: 403,
                            headers: { 'Content-Type': 'application/json' },
                        },
                    );
                }
            } catch (_) {
                // Non-JSON body; let GoTrue validate/reject normally.
            }
        }

        // Construct the destination URL
        const destinationUrl = new URL(SUPABASE_URL);
        destinationUrl.pathname = url.pathname;
        destinationUrl.search = url.search;

        // Never pass the caller's own x-forwarded-for / x-real-ip through:
        // Edge Functions rate-limit per IP (supabase/functions/_shared/clientIp.ts).
        // Replace them with the visitor address Cloudflare observed; the
        // Supabase gateway appends this worker's address after it, so set
        // TRUSTED_PROXY_HOPS=1 on the project when traffic goes through here.
        const headers = new Headers(request.headers);
        headers.delete('x-real-ip');
        const visitor = request.headers.get('CF-Connecting-IP');
        if (visitor) headers.set('x-forwarded-for', visitor);
        else headers.delete('x-forwarded-for');

        // Clone the request with the new URL
        const modifiedRequest = new Request(destinationUrl, {
            method: request.method,
            headers,
            body: request.body,
            redirect: 'follow'
        });

        // Add necessary headers if needed, or just forward
        // Ensure Host header is correct for Supabase
        modifiedRequest.headers.set('Host', new URL(SUPABASE_URL).host);

        try {
            const response = await fetch(modifiedRequest);

            // Clone response to add CORS headers if necessary
            const newResponse = new Response(response.body, response);

            return newResponse;
        } catch (err) {
            return new Response(`Proxy Error: ${err.message}`, { status: 502 });
        }
    },
};
