#!/usr/bin/env bash
# Writes the Flutter dart_defines.json for a CI mobile build.
#
#   bash scripts/write-release-dart-defines.sh <client-test|store> <out.json>
#
# Reads SUPABASE_URL, SUPABASE_ANON_KEY, REVENUECAT_IOS_KEY, REVENUECAT_ANDROID_KEY
# SUPPORT_EMAIL and (optional) SHOPIFY_STOREFRONT_TOKEN from the environment.
#
#   client-test  DEMO_LOGIN=true so the walkthrough build has "Explore the demo".
#                RevenueCat keys are optional.
#   store        STORE_BUILD=true and DEMO_LOGIN=false (the app never offers the
#                demo in a store build). Both RevenueCat keys and a real
#                SUPPORT_EMAIL are required; example/placeholder values are refused.
#
# Never prints a value. Self-test: scripts/test-write-release-dart-defines.sh
set -euo pipefail

purpose="${1:-}"
out="${2:-}"
if [ "$purpose" != "client-test" ] && [ "$purpose" != "store" ] || [ -z "$out" ]; then
  echo "usage: $0 <client-test|store> <out.json>" >&2
  exit 2
fi

fail() { echo "::error::$1" >&2; exit 1; }

[ -n "${SUPABASE_URL:-}" ] || fail "Set the SUPABASE_URL secret before running a mobile build."
[ -n "${SUPABASE_ANON_KEY:-}" ] || fail "Set the SUPABASE_ANON_KEY secret before running a mobile build."
case "$SUPABASE_URL" in
  https://*) ;;
  *) fail "SUPABASE_URL must be an https URL of the hosted project." ;;
esac

looks_placeholder() {
  case "$1" in
    *example*|*placeholder*|*changeme*|*YOUR-*|*your-*|*xxxx*) return 0 ;;
    *) return 1 ;;
  esac
}

if [ "$purpose" = "store" ]; then
  for v in REVENUECAT_IOS_KEY REVENUECAT_ANDROID_KEY; do
    [ -n "${!v:-}" ] || fail "A store build needs the $v secret."
    if looks_placeholder "${!v}"; then fail "$v looks like a placeholder, not a real key."; fi
  done
  case "${SUPPORT_EMAIL:-}" in
    *@*.*) ;;
    *) fail "A store build needs the SUPPORT_EMAIL secret (Zyndio's patient support mailbox)." ;;
  esac
  case "$SUPPORT_EMAIL" in
    *.example|*.test|*example.com*) fail "SUPPORT_EMAIL looks like a placeholder address." ;;
  esac
  demo=false
  store=true
else
  demo=true
  store=false
fi

jq -n \
  --arg url "$SUPABASE_URL" \
  --arg anon "$SUPABASE_ANON_KEY" \
  --arg rc_ios "${REVENUECAT_IOS_KEY:-}" \
  --arg rc_android "${REVENUECAT_ANDROID_KEY:-}" \
  --arg shopify "${SHOPIFY_STOREFRONT_TOKEN:-}" \
  --arg support "${SUPPORT_EMAIL:-}" \
  --argjson demo "$demo" \
  --argjson store "$store" \
  '{
     SUPABASE_URL: $url,
     SUPABASE_ANON_KEY: $anon,
     DEMO_LOGIN: $demo,
     STORE_BUILD: $store,
     REVENUECAT_IOS_KEY: $rc_ios,
     REVENUECAT_ANDROID_KEY: $rc_android,
     SHOPIFY_STOREFRONT_TOKEN: $shopify,
     SUPPORT_EMAIL: $support
   }' > "$out"

echo "Wrote $out for a $purpose build (DEMO_LOGIN=$demo, STORE_BUILD=$store)."
