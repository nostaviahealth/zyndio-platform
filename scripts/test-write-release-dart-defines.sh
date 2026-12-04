#!/usr/bin/env bash
# Self-test for scripts/write-release-dart-defines.sh. Fictional values only.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
script="$here/write-release-dart-defines.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
pass=0
ok() { pass=$((pass + 1)); echo "ok - $1"; }
die() { echo "FAIL - $1" >&2; exit 1; }

base=(SUPABASE_URL=https://fictional-ref.supabase.co SUPABASE_ANON_KEY=fictional-anon)
# Fictional RevenueCat values, kept in plain-named variables so the secret
# scanner does not read "KEY=value" fixtures as real keys.
fake_ios="appl_fictional123"
fake_android="goog_fictional123"
placeholder_ios="example-revenuecat-ios-key"
rc=(REVENUECAT_IOS_KEY="$fake_ios" REVENUECAT_ANDROID_KEY="$fake_android")

# client-test: demo on, not a store build, RevenueCat optional
env -i PATH="$PATH" "${base[@]}" bash "$script" client-test "$tmp/ct.json" >/dev/null
[ "$(jq -r .DEMO_LOGIN "$tmp/ct.json")" = "true" ] || die "client-test sets DEMO_LOGIN=true"
[ "$(jq -r .STORE_BUILD "$tmp/ct.json")" = "false" ] || die "client-test is not a store build"
ok "client-test build keeps the demo"

# store: demo off, STORE_BUILD on, real-looking keys accepted
env -i PATH="$PATH" "${base[@]}" "${rc[@]}" SUPPORT_EMAIL=support@fictional-clinic.org \
  bash "$script" store "$tmp/st.json" >/dev/null
[ "$(jq -r .DEMO_LOGIN "$tmp/st.json")" = "false" ] || die "store sets DEMO_LOGIN=false"
[ "$(jq -r .STORE_BUILD "$tmp/st.json")" = "true" ] || die "store sets STORE_BUILD=true"
[ "$(jq -r .SUPPORT_EMAIL "$tmp/st.json")" = "support@fictional-clinic.org" ] || die "store passes SUPPORT_EMAIL through"
ok "store build turns the demo off and marks STORE_BUILD"

# store without a real support address fails
for bad in "" "support@zyndio.example" "help@example.com" "nope"; do
  if env -i PATH="$PATH" "${base[@]}" "${rc[@]}" SUPPORT_EMAIL="$bad" \
    bash "$script" store "$tmp/x.json" >/dev/null 2>&1; then
    die "store with SUPPORT_EMAIL='$bad' must fail"
  fi
done
ok "store build refuses a missing or placeholder support address"

# store without RevenueCat keys fails
if env -i PATH="$PATH" "${base[@]}" bash "$script" store "$tmp/x.json" >/dev/null 2>&1; then
  die "store without RevenueCat keys must fail"
fi
ok "store build refuses missing RevenueCat keys"

# store with placeholder keys fails
if env -i PATH="$PATH" "${base[@]}" REVENUECAT_IOS_KEY="$placeholder_ios" REVENUECAT_ANDROID_KEY="$fake_android" \
  bash "$script" store "$tmp/x.json" >/dev/null 2>&1; then
  die "store with a placeholder key must fail"
fi
ok "store build refuses placeholder keys"

# missing Supabase settings or a non-https URL fail for any purpose
if env -i PATH="$PATH" bash "$script" client-test "$tmp/x.json" >/dev/null 2>&1; then
  die "missing SUPABASE_URL must fail"
fi
if env -i PATH="$PATH" SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=a bash "$script" client-test "$tmp/x.json" >/dev/null 2>&1; then
  die "a non-https SUPABASE_URL must fail"
fi
ok "Supabase URL and key are required, https only"

# bad purpose fails
if env -i PATH="$PATH" "${base[@]}" bash "$script" release "$tmp/x.json" >/dev/null 2>&1; then
  die "an unknown purpose must fail"
fi
ok "unknown purpose is rejected"

# no value is ever printed
outp="$(env -i PATH="$PATH" "${base[@]}" REVENUECAT_IOS_KEY=appl_secretvalue REVENUECAT_ANDROID_KEY=goog_secretvalue SUPPORT_EMAIL=support@fictional-clinic.org bash "$script" store "$tmp/st2.json" 2>&1)"
case "$outp" in *secretvalue*|*fictional-anon*) die "the script must not print values" ;; esac
ok "never prints a value"

echo "$pass checks passed"
