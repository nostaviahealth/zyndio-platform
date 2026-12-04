/// Zyndio's patient support mailbox, set per build with
/// `--dart-define=SUPPORT_EMAIL=...` (in the gitignored dart_defines.json, or
/// the SUPPORT_EMAIL secret for CI release builds). A store build refuses to
/// build without it (scripts/write-release-dart-defines.sh).
///
/// Empty means "not configured": the app then hides its "Contact support"
/// rows instead of showing a made-up address.
const String kSupportEmail = String.fromEnvironment('SUPPORT_EMAIL');

bool get kSupportEmailConfigured => isPlausibleSupportEmail(kSupportEmail);

bool isPlausibleSupportEmail(String value) {
  final v = value.trim();
  return RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(v) &&
      !v.endsWith('.example') &&
      !v.endsWith('.test') &&
      !v.contains('example.com');
}
