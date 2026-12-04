// Settings → Privacy policy, Terms, Refund policy, Informed consent, Help
// centre and Subscription details.
//
// Zyndio's final legal text has not been supplied yet (APP-02, "Waiting on
// others" in PROJECT_STATUS.md). Until it is, these screens say so plainly
// instead of showing a template written for another product and country.
// When the text arrives, replace the matching [_LegalDocument] body; keep it
// accurate about the AI provider (Google Gemini, server side, only once a BAA
// covers it) and US law.
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../config/support_contact.dart';
import '../../config/theme.dart';
import '../../widgets/tc025/tc025_widgets.dart';

/// Shown on every legal screen until Zyndio's final text is in the app.
const String kLegalTextPendingNotice =
    'Zyndio is finalising this document. The final version will appear here '
    'before your data is used for care, and you will be asked to review it.';

class _LegalDocument extends StatelessWidget {
  const _LegalDocument({required this.title, required this.summary, this.points = const []});

  final String title;
  final String summary;
  final List<String> points;

  @override
  Widget build(BuildContext context) {
    final body = TextStyle(fontSize: 14, height: 1.6, color: context.zc.textSecondary);
    return ZyndioDetailScaffold(
      title: title,
      onBack: () => context.canPop() ? context.pop() : context.go('/settings'),
      trailing: const ZyndioPill('DRAFT', tone: ZyndioPillTone.warning, icon: LucideIcons.fileClock),
      children: [
        ZyndioCard(
          child: Text(kLegalTextPendingNotice, style: body),
        ),
        const SizedBox(height: 16),
        ZyndioCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(summary, style: body),
              for (final p in points) ...[
                const SizedBox(height: 10),
                Text('•  $p', style: body),
              ],
            ],
          ),
        ),
        if (kSupportEmailConfigured) ...[
          const SizedBox(height: 16),
          Text('Questions: $kSupportEmail', style: body),
        ],
      ],
    );
  }
}

class PrivacyPolicyScreen extends StatelessWidget {
  const PrivacyPolicyScreen({super.key});

  @override
  Widget build(BuildContext context) => const _LegalDocument(
        title: 'Privacy policy',
        summary: 'In short, until the full policy is published:',
        points: [
          'Zyndio does not sell your data.',
          'Your care team sees the health information you share in the app so they can look after you.',
          'You can ask for a copy of your data or ask us to delete your account from Settings.',
        ],
      );
}

class TermsOfServiceScreen extends StatelessWidget {
  const TermsOfServiceScreen({super.key});

  @override
  Widget build(BuildContext context) => const _LegalDocument(
        title: 'Terms of service',
        summary: 'Zyndio is not for emergencies. If you think you have a medical emergency, call 911 or your local emergency number.',
      );
}

class RefundPolicyScreen extends StatelessWidget {
  const RefundPolicyScreen({super.key});

  @override
  Widget build(BuildContext context) => const _LegalDocument(
        title: 'Refund policy',
        summary: 'Purchases made through the App Store or Google Play are refunded through that store, under its own policy.',
      );
}

class InformedConsentScreen extends StatelessWidget {
  const InformedConsentScreen({super.key});

  @override
  Widget build(BuildContext context) => const _LegalDocument(
        title: 'Informed consent',
        summary: 'The consents you agreed to when you joined are listed, with their dates, under Settings → Privacy and sharing.',
      );
}

class HelpCenterScreen extends StatelessWidget {
  const HelpCenterScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final body = TextStyle(fontSize: 14, height: 1.6, color: context.zc.textSecondary);
    return ZyndioDetailScaffold(
      title: 'Help centre',
      onBack: () => context.canPop() ? context.pop() : context.go('/settings'),
      children: [
        ZyndioCard(
          child: Text(
            'Questions about your care, results or plan go to your care team, from the Care tab. '
            'If you think you have a medical emergency, call 911 or your local emergency number.',
            style: body,
          ),
        ),
        if (kSupportEmailConfigured) ...[
          const SizedBox(height: 16),
          ZyndioCard(
            onTap: () => launchUrl(Uri(scheme: 'mailto', path: kSupportEmail, query: 'subject=Support request')),
            child: Row(
              children: [
                const Icon(LucideIcons.mail, size: 20),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Email app support', style: TextStyle(fontWeight: FontWeight.w600)),
                      Text(kSupportEmail, style: body),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

class SubscriptionDetailsScreen extends StatelessWidget {
  const SubscriptionDetailsScreen({super.key});

  @override
  Widget build(BuildContext context) => const _SubscriptionTerms();
}

class _SubscriptionTerms extends StatelessWidget {
  const _SubscriptionTerms();

  @override
  Widget build(BuildContext context) {
    final body = TextStyle(fontSize: 14, height: 1.6, color: context.zc.textSecondary);
    const terms = [
      'Payment is charged to your Apple Account or Google Play account when you confirm the purchase.',
      'A subscription renews automatically unless auto-renew is turned off at least 24 hours before the end of the current period.',
      'Your account is charged for renewal within 24 hours before the end of the current period.',
      'You can manage the subscription and turn off auto-renew in your store account settings after purchase.',
      'Any unused part of a free trial, if offered, ends when you buy a subscription.',
    ];
    return ZyndioDetailScaffold(
      title: 'Subscription details',
      onBack: () => context.canPop() ? context.pop() : context.go('/settings'),
      children: [
        ZyndioCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final t in terms) ...[
                Text('•  $t', style: body),
                const SizedBox(height: 10),
              ],
            ],
          ),
        ),
      ],
    );
  }
}
