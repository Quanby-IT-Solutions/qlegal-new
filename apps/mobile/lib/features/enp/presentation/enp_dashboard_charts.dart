import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_typography.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

const chartColors = EnpTheme.chartColors;

class DashboardDonut extends StatelessWidget {
  const DashboardDonut({super.key, required this.items, required this.total});
  final List<Map<String, dynamic>> items;
  final num total;
  @override
  Widget build(BuildContext context) {
    if (total == 0 || items.every((e) => (e['value'] as num? ?? 0) <= 0)) {
      return ChartEmpty(context.l10n.enpDashChartsNoNotarizationDataYet);
    }
    // At large text the share moves under its label, so the label has the row's width
    // and its words stay whole: at 200% "Acknowledgment" was split "Acknowledg / ment"
    // beside "32 / 100%" (MQA-10, iOS 11/3).
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) >= 1.5;
    Widget label(int i) => QWordSafeText(
      items[i]['label'].toString(),
      style: const TextStyle(
        fontSize: AppTypeScale.sizeCompact,
        color: EnpTheme.muted,
      ),
    );
    Widget share(int i) => Text(
      context.l10n.enpChartsValueShare(
        items[i]['value'].toString(),
        ((items[i]['value'] as num) / total * 100).round(),
      ),
      style: const TextStyle(fontWeight: FontWeight.w600),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Center(
          child: SizedBox(
            width: AppSizing.chartDonutSize,
            height: AppSizing.chartDonutSize,
            child: Stack(
              alignment: Alignment.center,
              children: [
                Positioned.fill(child: CustomPaint(painter: _Donut(items))),
                Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      '$total',
                      style: TextStyle(
                        fontSize: AppTypeScale.headingMedium.fontSize,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    Text(
                      context.l10n.enpChartsTotal,
                      style: const TextStyle(
                        fontSize: AppTypeScale.sizeMicro,
                        color: EnpTheme.muted,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        for (var i = 0; i < items.length; i++)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: AppSpacing.xxs),
            child: Row(
              crossAxisAlignment: stacked
                  ? CrossAxisAlignment.start
                  : CrossAxisAlignment.center,
              children: [
                Padding(
                  // Level with the label's first line when the share sits below it.
                  padding: EdgeInsets.only(top: stacked ? AppSpacing.sm : 0),
                  child: Container(
                    width: AppSpacing.xs,
                    height: 8,
                    decoration: BoxDecoration(
                      color: chartColors[i % chartColors.length],
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: stacked
                      ? Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [label(i), share(i)],
                        )
                      : Row(
                          children: [
                            Expanded(child: label(i)),
                            share(i),
                          ],
                        ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class _Donut extends CustomPainter {
  _Donut(this.items);
  final List<Map<String, dynamic>> items;
  @override
  void paint(Canvas canvas, Size size) {
    final sum = items.fold<num>(0, (s, e) => s + (e['value'] as num? ?? 0));
    if (sum <= 0) return;
    var angle = -math.pi / 2;
    for (var i = 0; i < items.length; i++) {
      final sweep = (items[i]['value'] as num? ?? 0) / sum * math.pi * 2;
      canvas.drawArc(
        Rect.fromLTWH(15, 15, size.width - 30, size.height - 30),
        angle,
        sweep,
        false,
        Paint()
          ..color = chartColors[i % chartColors.length]
          ..style = PaintingStyle.stroke
          ..strokeWidth = 28,
      );
      angle += sweep;
    }
  }

  @override
  bool shouldRepaint(_Donut oldDelegate) => oldDelegate.items != items;
}

class DashboardBars extends StatelessWidget {
  const DashboardBars({super.key, required this.values});
  final List<({DateTime month, num amount})> values;
  @override
  Widget build(BuildContext context) {
    if (values.every((v) => v.amount == 0)) {
      return ChartEmpty(context.l10n.enpDashChartsNoQuotedEarningsYet);
    }
    final max = values.fold<num>(1, (m, v) => math.max(m, v.amount));
    return SizedBox(
      height:
          AppSizing.chartBarsHeight +
          math.max(0, MediaQuery.textScalerOf(context).scale(24) - 24) * 4,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (final v in values)
            Expanded(
              child: Tooltip(
                message: context.l10n.enpChartsBarTooltip(
                  DateFormat('MMM').format(v.month),
                  v.amount.toString(),
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    FittedBox(
                      child: Text(
                        '₱${NumberFormat.compact().format(v.amount)}',
                        style: const TextStyle(
                          fontSize: AppTypeScale.sizeMicro,
                          color: EnpTheme.muted,
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Container(
                      width: AppSpacing.xl,
                      height: v.amount == 0 ? 1 : 175 * v.amount / max,
                      decoration: const BoxDecoration(
                        color: EnpTheme.accent,
                        borderRadius: BorderRadius.vertical(
                          top: Radius.circular(AppRadius.control),
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    // A sixth of the card is narrower than "Oct" at 200%, and a
                    // plain Text broke the month mid-word (MQA-10, Android 11/3). The
                    // padding keeps a gap: filling its column, "Aug" touched "Sep" (iOS).
                    Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: AppSpacing.xxs,
                      ),
                      child: QWordSafeText(
                        DateFormat('MMM').format(v.month),
                        style: const TextStyle(
                          fontSize: AppTypeScale.sizeCompact,
                          color: EnpTheme.muted,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class ChartEmpty extends StatelessWidget {
  const ChartEmpty(this.message, {super.key});
  final String message;
  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minHeight: 220),
    alignment: Alignment.center,
    padding: const EdgeInsets.all(AppSpacing.md),
    decoration: BoxDecoration(
      color: EnpTheme.background,
      border: Border.all(color: EnpTheme.border),
      borderRadius: BorderRadius.circular(AppRadius.card),
    ),
    child: Text(
      message,
      textAlign: TextAlign.center,
      style: const TextStyle(
        fontSize: AppTypeScale.sizeCompact,
        color: EnpTheme.muted,
      ),
    ),
  );
}
