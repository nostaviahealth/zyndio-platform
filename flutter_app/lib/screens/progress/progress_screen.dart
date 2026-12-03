
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../data/body_composition.dart';
import '../../data/dexa_measures.dart';
import '../../data/dexa_compare.dart';
import '../../config/theme.dart';
import '../../providers/body_composition_provider.dart';
import '../../providers/feature_flags_provider.dart';
import '../../services/zyndio_links.dart';
import '../../widgets/programme_journey_card.dart';
import '../../widgets/tc025/tc025_widgets.dart';

/// Progress tab (client mockup "Body Composition"): segment pills, baseline vs
/// latest scan, four change cards per segment, and the full report. Values are
/// the stored scan measures only; no clinical score or recommendation.
class ProgressScreen extends ConsumerStatefulWidget {
  const ProgressScreen({super.key});

  @override
  ConsumerState<ProgressScreen> createState() => _ProgressScreenState();
}

class _ProgressScreenState extends ConsumerState<ProgressScreen> {
  int _segment = 0;

  @override
  Widget build(BuildContext context) {
    final scans = ref.watch(bodyCompositionScansProvider);
    final appointmentsEnabled =
        ref.watch(featureFlagsProvider).appointmentsEnabled;
    final segments = dexaSegments.keys.toList();
    return ZyndioTabScaffold(
      title: 'Body Composition',
      subtitle: 'DEXASCAN · Measurable results. Real progress.',
      onRefresh: () => ref.refresh(bodyCompositionScansProvider.future),
      children: scans.when(
        loading: () => const [
          ZyndioStateCard(
            icon: LucideIcons.activity,
            title: 'Loading body composition',
            body: 'Checking for scans your care team has released.',
          ),
        ],
        error: (_, __) => [
          ZyndioStateCard(
            icon: LucideIcons.triangleAlert,
            title: "We couldn't load body composition",
            body: 'Check your connection and try again.',
            actionLabel: 'Try again',
            onAction: () => ref.invalidate(bodyCompositionScansProvider),
          ),
        ],
        data: (rows) {
          if (rows.isEmpty) {
            return [
              // Client walkthrough (19 Nov): someone with the app but no
              // scan books one on zyndio.com/dexascan. In-app booking
              // replaces it only once Appointments ships (feature flag;
              // mock data until then).
              ZyndioStateCard(
                icon: LucideIcons.activity,
                title: 'No DEXASCAN results yet',
                body: appointmentsEnabled
                    ? 'Your body composition will appear here after a scan has been bound to your record.'
                    : 'Your body composition will appear here after a scan has been bound to your record. No scan yet? Book one at zyndio.com.',
                actionLabel: appointmentsEnabled
                    ? 'Book my baseline scan'
                    : 'Book a DEXASCAN',
                onAction: appointmentsEnabled
                    ? () => context.pushNamed('appointments')
                    : () => openZyndioLink(context, ZyndioLinks.dexaScan),
              ),
            ];
          }
          final pair = baselineAndLatest(rows);
          final latest = pair.latest!;
          final compare = compareSegment(segments[_segment], latest, pair.baseline);
          return [
            ZyndioSegmentedTabs(
              labels: segments,
              selected: _segment,
              onSelected: (i) => setState(() => _segment = i),
            ),
            const SizedBox(height: 16),
            _ScanPanels(baseline: pair.baseline, latest: latest),
            const SizedBox(height: 12),
            if (compare.isEmpty)
              ZyndioStateCard(
                icon: LucideIcons.info,
                title: 'Not measured in this scan',
                body: '${segments[_segment]} values weren\'t included in your latest scan.',
              )
            else
              _CompareGrid(rows: compare),
            const SizedBox(height: 20),
            // Baseline, Day 90, 180 and 365 with what has arrived (APP-14).
            const ProgrammeScheduleCard(),
            const SizedBox(height: 20),
            ZyndioGradientButton(
              label: 'View Full DEXASCAN Report',
              onTap: () => Navigator.of(context).push(MaterialPageRoute(
                builder: (_) => DexaReportPage(scans: rows),
              )),
            ),
            const SizedBox(height: 12),
            ZyndioListRow(
              icon: LucideIcons.scanLine,
              tint: ZyndioTint.teal,
              title: 'Book a DEXASCAN',
              subtitle: 'Schedule your next scan at zyndio.com/dexascan.',
              onTap: () => openZyndioLink(context, ZyndioLinks.dexaScan),
            ),
          ];
        },
      ),
    );
  }
}

/// Baseline and latest scan side by side (mockup body figures) on a soft
/// lavender-to-sky panel with a faint scan grid; dates under each title.
class _ScanPanels extends StatelessWidget {
  const _ScanPanels({required this.baseline, required this.latest});
  final StoredBodyScan? baseline;
  final StoredBodyScan latest;

  static String _pretty(String iso) {
    final d = DateTime.tryParse(iso);
    return d == null ? iso : DateFormat('d MMM y').format(d);
  }

  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).extension<ZyndioColors>()!;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final titleColor = dark ? Colors.white : c.textPrimary;
    final dateColor = dark ? Colors.white.withValues(alpha: 0.65) : c.textSecondary;
    Widget figure(String title, String date) => Expanded(
          child: Column(
            children: [
              Text(title,
                  style: TextStyle(
                      fontFamily: ZyndioType.family,
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: titleColor)),
              const SizedBox(height: 2),
              Text(_pretty(date),
                  style: TextStyle(
                      fontFamily: ZyndioType.family,
                      fontSize: 12.5,
                      color: dateColor)),
              const SizedBox(height: 14),
              const SizedBox(
                width: 92,
                height: 176,
                child: CustomPaint(painter: _BodyScanPainter()),
              ),
            ],
          ),
        );
    return Semantics(
      container: true,
      label: baseline == null
          ? 'Latest scan ${latest.scanDate}'
          : 'Baseline scan ${baseline!.scanDate}, latest scan ${latest.scanDate}',
      child: ExcludeSemantics(
        child: ClipRRect(
          borderRadius: BorderRadius.circular(28),
          child: Container(
            padding: const EdgeInsets.fromLTRB(12, 20, 12, 22),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: dark
                    ? const [Color(0xFF151A3E), Color(0xFF0B0F26)]
                    : const [Color(0xFFF1EDFF), Color(0xFFE6F1FF)],
              ),
            ),
            child: Stack(
              children: [
                // Faint scan grid behind the figures.
                Positioned.fill(child: CustomPaint(painter: _GridPainter(dark: dark))),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    if (baseline != null) ...[
                      figure('Baseline', baseline!.scanDate),
                      Icon(LucideIcons.arrowRight, size: 22, color: dark ? Colors.white.withValues(alpha: 0.7) : c.textTertiary),
                    ],
                    figure('Latest Scan', latest.scanDate),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _GridPainter extends CustomPainter {
  const _GridPainter({required this.dark});
  final bool dark;

  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = dark ? Colors.white.withValues(alpha: 0.05) : const Color(0xFF4F57EE).withValues(alpha: 0.07)
      ..strokeWidth = 1;
    for (double x = 0; x < size.width; x += 22) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), p);
    }
    for (double y = 0; y < size.height; y += 22) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), p);
    }
  }

  @override
  bool shouldRepaint(covariant _GridPainter old) => old.dark != dark;
}

class _CompareGrid extends StatelessWidget {
  const _CompareGrid({required this.rows});
  final List<DexaCompareRow> rows;

  @override
  Widget build(BuildContext context) {
    final cards = [for (final r in rows) _CompareCard(row: r)];
    final out = <Widget>[];
    for (var i = 0; i < cards.length; i += 2) {
      out.add(IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(child: cards[i]),
            const SizedBox(width: 12),
            Expanded(child: i + 1 < cards.length ? cards[i + 1] : const SizedBox()),
          ],
        ),
      ));
      if (i + 2 < cards.length) out.add(const SizedBox(height: 12));
    }
    return Column(children: out);
  }
}

class _CompareCard extends StatelessWidget {
  const _CompareCard({required this.row});
  final DexaCompareRow row;

  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).extension<ZyndioColors>()!;
    final z = context.z25;
    return Semantics(
      container: true,
      label: [
        row.label,
        if (row.baseline != null) 'baseline ${row.baseline}',
        'latest ${row.latest}',
        if (row.change != null) row.change!,
      ].join(', '),
      child: ExcludeSemantics(
        child: Container(
          padding: const EdgeInsets.fromLTRB(14, 14, 14, 16),
          decoration: zyndioCard(context, radius: 22),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(row.label,
                  style: TextStyle(
                      fontFamily: ZyndioType.family,
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: c.textSecondary)),
              const SizedBox(height: 10),
              Wrap(
                crossAxisAlignment: WrapCrossAlignment.end,
                spacing: 8,
                children: [
                  if (row.baseline != null)
                    Text(row.baseline!,
                        style: TextStyle(
                            fontFamily: ZyndioType.family,
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                            fontFeatures: ZyndioType.tabular,
                            color: c.textTertiary)),
                  ShaderMask(
                    shaderCallback: (r) => ZyndioGradients.brand.createShader(r),
                    child: Text(row.latest,
                        style: const TextStyle(
                            fontFamily: ZyndioType.family,
                            fontSize: 20,
                            fontWeight: FontWeight.w700,
                            letterSpacing: -0.3,
                            fontFeatures: ZyndioType.tabular,
                            color: Colors.white)),
                  ),
                ],
              ),
              if (row.change != null) ...[
                const SizedBox(height: 8),
                Text(row.change!,
                    style: TextStyle(
                        fontFamily: ZyndioType.family,
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        fontFeatures: ZyndioType.tabular,
                        color: z.deltaNeutral)),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Full DEXASCAN report: every stored measure, newest scan first, in report
/// sections (dexa_measures.dart).
class DexaReportPage extends StatelessWidget {
  const DexaReportPage({super.key, required this.scans});
  final List<StoredBodyScan> scans;

  @override
  Widget build(BuildContext context) {
    final sorted = [...scans]..sort((a, b) => b.scanDate.compareTo(a.scanDate));
    return Scaffold(
      backgroundColor: context.z25.screenBg,
      appBar: AppBar(
        title: const Text('DEXASCAN Report'),
        backgroundColor: context.z25.screenBg,
        surfaceTintColor: Colors.transparent,
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 40),
        children: [for (final scan in sorted) _ScanCard(scan: scan)],
      ),
    );
  }
}

class _ScanCard extends StatelessWidget {
  const _ScanCard({required this.scan});

  final StoredBodyScan scan;

  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).extension<ZyndioColors>()!;
    final device = scan.deviceLine;
    final groups = groupDexaMeasures(scan.measures);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: zyndioCard(context, radius: 22),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(LucideIcons.activity, size: 20, color: c.brandPrimary),
                const SizedBox(width: 8),
                Expanded(
                  child: Semantics(
                    header: true,
                    child: Text(
                      scan.scanDate.isEmpty ? 'DEXA scan' : 'DEXA scan · ${scan.scanDate}',
                      style: TextStyle(
                        fontFamily: ZyndioType.family,
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: c.textPrimary,
                      ),
                    ),
                  ),
                ),
              ],
            ),
            if (device.isNotEmpty) ...[
              const SizedBox(height: 4),
              Text(device, style: TextStyle(fontSize: 13, color: c.textTertiary)),
            ],
            if (groups.isEmpty) ...[
              const SizedBox(height: 12),
              Text('No measures were stored with this scan.',
                  style: TextStyle(fontSize: 15, color: c.textSecondary)),
            ],
            for (final g in groups) ...[
              const SizedBox(height: 16),
              Semantics(
                header: true,
                child: Text(
                  g.section.title.toUpperCase(),
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                    color: c.textSecondary,
                  ),
                ),
              ),
              const SizedBox(height: 6),
              for (final r in g.rows)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 5),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Text(r.label,
                            style: TextStyle(fontSize: 15, color: c.textSecondary)),
                      ),
                      const SizedBox(width: 12),
                      Text(
                        r.value,
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                          color: c.textPrimary,
                        ),
                      ),
                    ],
                  ),
                ),
            ],
            const SizedBox(height: 12),
            Text(
              'Values are as reported by the scan provider. Review them with your care team.',
              style: TextStyle(fontSize: 12, color: c.textTertiary),
            ),
          ],
        ),
      ),
    );
  }
}

/// One cubic segment of an outline: two control points and the end point, in
/// figure units (x as a fraction of the width from the centre line, y as a
/// fraction of the height).
class _Seg {
  const _Seg(this.c1x, this.c1y, this.c2x, this.c2y, this.x, this.y);
  final double c1x, c1y, c2x, c2y, x, y;
}

/// Right half of the head-to-foot outline, from the right of the neck down the
/// outside of the body and back up the inside of the leg to the crotch. The
/// left half is its mirror image.
const _bodyStart = (0.045, 0.112);
const List<_Seg> _bodyRight = [
  _Seg(0.045, 0.125, 0.048, 0.138, 0.050, 0.145), // neck
  _Seg(0.070, 0.158, 0.170, 0.160, 0.215, 0.176), // trapezius to shoulder
  _Seg(0.238, 0.184, 0.247, 0.198, 0.245, 0.215), // shoulder cap
  _Seg(0.243, 0.240, 0.215, 0.262, 0.205, 0.285), // under the arm
  _Seg(0.200, 0.330, 0.166, 0.370, 0.166, 0.405), // ribs to waist
  _Seg(0.166, 0.440, 0.210, 0.462, 0.214, 0.500), // waist to hip
  _Seg(0.222, 0.560, 0.172, 0.650, 0.150, 0.715), // outer thigh to knee
  _Seg(0.143, 0.748, 0.166, 0.770, 0.162, 0.800), // knee to calf
  _Seg(0.160, 0.855, 0.112, 0.890, 0.100, 0.935), // calf to ankle
  _Seg(0.108, 0.958, 0.152, 0.968, 0.150, 0.990), // top of the foot
  _Seg(0.150, 1.000, 0.062, 1.000, 0.046, 0.995), // sole
  _Seg(0.040, 0.970, 0.056, 0.950, 0.055, 0.930), // inner ankle
  _Seg(0.062, 0.860, 0.040, 0.780, 0.046, 0.720), // inner calf to knee
  _Seg(0.050, 0.640, 0.030, 0.540, 0.000, 0.530), // inner thigh to crotch
];

/// The right arm, closed: deltoid, upper arm, elbow, forearm, hand and back up
/// the inside to the armpit. It hangs a little away from the waist.
const _armStart = (0.205, 0.175);
const List<_Seg> _armRight = [
  _Seg(0.262, 0.172, 0.292, 0.200, 0.290, 0.235), // deltoid
  _Seg(0.290, 0.280, 0.305, 0.330, 0.305, 0.375), // upper arm to elbow
  _Seg(0.310, 0.420, 0.330, 0.460, 0.325, 0.500), // forearm to wrist
  _Seg(0.336, 0.530, 0.336, 0.565, 0.315, 0.578), // outer hand
  _Seg(0.300, 0.590, 0.272, 0.584, 0.268, 0.560), // fingertips
  _Seg(0.268, 0.540, 0.278, 0.520, 0.278, 0.500), // inner hand to wrist
  _Seg(0.272, 0.460, 0.248, 0.420, 0.248, 0.380), // inner forearm
  _Seg(0.250, 0.330, 0.233, 0.290, 0.225, 0.270), // inner upper arm
  _Seg(0.215, 0.240, 0.200, 0.200, 0.205, 0.175), // armpit to shoulder
];

/// A front-view human silhouette with a DEXA-style heat gradient (cool blue at
/// the extremities, violet to rose through the core), standing in for the
/// mockup's scan imagery. Decorative only; it does not encode any values.
class _BodyScanPainter extends CustomPainter {
  const _BodyScanPainter();

  /// The full body outline (head, torso and legs, both arms) for [size].
  static Path silhouette(Size size) {
    final w = size.width;
    final h = size.height;
    final cx = w / 2;
    Offset at(double x, double y) => Offset(cx + x * w, y * h);

    void cubic(Path p, Offset c1, Offset c2, Offset end) =>
        p.cubicTo(c1.dx, c1.dy, c2.dx, c2.dy, end.dx, end.dy);

    // Torso and legs: down the right side, then the same segments reversed
    // and mirrored back up the left side.
    final body = Path();
    final s = at(_bodyStart.$1, _bodyStart.$2);
    body.moveTo(s.dx, s.dy);
    for (final g in _bodyRight) {
      cubic(body, at(g.c1x, g.c1y), at(g.c2x, g.c2y), at(g.x, g.y));
    }
    for (var i = _bodyRight.length - 1; i >= 0; i--) {
      final g = _bodyRight[i];
      final (px, py) = i == 0 ? _bodyStart : (_bodyRight[i - 1].x, _bodyRight[i - 1].y);
      cubic(body, at(-g.c2x, g.c2y), at(-g.c1x, g.c1y), at(-px, py));
    }
    body.close();

    // Head: a slightly tall oval above the neck.
    var figure = Path.combine(
      PathOperation.union,
      body,
      Path()..addOval(Rect.fromCenter(center: at(0, 0.066), width: w * 0.21, height: h * 0.124)),
    );

    // Arms, right then mirrored left.
    for (final side in const [1.0, -1.0]) {
      final arm = Path();
      final a = at(side * _armStart.$1, _armStart.$2);
      arm.moveTo(a.dx, a.dy);
      for (final g in _armRight) {
        cubic(arm, at(side * g.c1x, g.c1y), at(side * g.c2x, g.c2y), at(side * g.x, g.y));
      }
      arm.close();
      // A true union: the arm overlaps the shoulder and winds the other way,
      // so simply adding it would punch a hole where they overlap.
      figure = Path.combine(PathOperation.union, figure, arm);
    }
    return figure;
  }

  @override
  void paint(Canvas canvas, Size size) {
    final body = silhouette(size);
    final heat = Paint()
      ..shader = const RadialGradient(
        center: Alignment(0, -0.05),
        radius: 0.75,
        colors: [Color(0xFFFF5C7A), Color(0xFFB05CF0), Color(0xFF5B6CFF), Color(0xFF2E9BEA)],
        stops: [0.0, 0.35, 0.65, 1.0],
      ).createShader(Offset.zero & size);
    // Soft glow behind, then the body.
    canvas.drawPath(
      body,
      Paint()
        ..color = const Color(0xFF6A4CF5).withValues(alpha: 0.18)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 8),
    );
    canvas.drawPath(body, heat);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
