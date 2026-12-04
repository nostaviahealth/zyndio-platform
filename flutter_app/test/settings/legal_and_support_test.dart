// The legal screens and support rows must not carry template content from
// another product or country, or a made-up support address/phone number.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:zyndio_patient/config/support_contact.dart';

void main() {
  final legal = File('lib/screens/settings/legal_screens.dart').readAsStringSync();
  final settings = File('lib/screens/settings/settings_screen.dart').readAsStringSync();

  test('legal screens: no foreign-template law, AI vendor or contact details', () {
    for (final banned in ['India', 'Lucknow', 'Azure', 'OpenAI', '+91', 'zyndio.example', 'Genius Doctor', 'SPDI']) {
      expect(legal.contains(banned), isFalse, reason: 'legal_screens.dart still mentions "$banned"');
    }
    expect(legal.contains('kLegalTextPendingNotice'), isTrue);
  });

  test('support address comes only from SUPPORT_EMAIL; the row hides when unset', () {
    expect(settings.contains('zyndio.example'), isFalse);
    expect(settings.contains('if (kSupportEmailConfigured)'), isTrue);
    expect(kSupportEmail, isEmpty, reason: 'tests run without SUPPORT_EMAIL');
    expect(kSupportEmailConfigured, isFalse);
  });

  test('isPlausibleSupportEmail rejects placeholders', () {
    expect(isPlausibleSupportEmail('support@fictional-clinic.org'), isTrue);
    for (final bad in ['', 'support@zyndio.example', 'a@example.com', 'x@y.test', 'nope']) {
      expect(isPlausibleSupportEmail(bad), isFalse, reason: bad);
    }
  });
}
