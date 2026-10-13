import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/enp_theme.dart';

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
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Center(
          child: SizedBox(
            width: 176,
            height: 176,
            child: Stack(
              alignment: Alignment.center,
              children: [
                Positioned.fill(child: CustomPaint(painter: _Donut(items))),
                Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      '$total',
                      style: const TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    Text(
                      context.l10n.enpChartsTotal,
                      style: const TextStyle(
                        fontSize: 10,
                        color: EnpTheme.muted,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        for (var i = 0; i < items.length; i++)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 5),
            child: Row(
              children: [
                Container(
                  width: 8,
                  height: 8,
                  decoration: BoxDecoration(
                    color: chartColors[i % chartColors.length],
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    items[i]['label'].toString(),
                    style: const TextStyle(fontSize: 12, color: EnpTheme.muted),
                  ),
                ),
                Text(
                  context.l10n.enpChartsValueShare(
                    items[i]['value'].toString(),
                    ((items[i]['value'] as num) / total * 100).round(),
                  ),
                  style: const TextStyle(fontWeight: FontWeight.w600),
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
          245 +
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
                          fontSize: 10,
                          color: EnpTheme.muted,
                        ),
                      ),
                    ),
                    const SizedBox(height: 6),
                    Container(
                      width: 25,
                      height: v.amount == 0 ? 1 : 175 * v.amount / max,
                      decoration: const BoxDecoration(
                        color: EnpTheme.accent,
                        borderRadius: BorderRadius.vertical(
                          top: Radius.circular(4),
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      DateFormat('MMM').format(v.month),
                      style: const TextStyle(
                        fontSize: 11,
                        color: EnpTheme.muted,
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
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: EnpTheme.background,
      border: Border.all(color: EnpTheme.border),
      borderRadius: BorderRadius.circular(12),
    ),
    child: Text(
      message,
      textAlign: TextAlign.center,
      style: const TextStyle(fontSize: 12, color: EnpTheme.muted),
    ),
  );
}
