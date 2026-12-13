import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// A dashed outline around a panel.
///
/// **Dashes say the space is reserved for something that is not there.** A solid card
/// reads as a thing that exists; the references use this frame for the empty document
/// preview and for a booking link that cannot be used, and in both the point is the
/// absence rather than the box.
class QDashedFrame extends StatelessWidget {
  const QDashedFrame({
    super.key,
    required this.child,
    this.padding,
    this.colour,
  });

  /// The dash colour; the quiet outline when null.
  final Color? colour;

  final Widget child;

  /// Inside the frame. Defaults to a card's own padding, so a framed panel and a card
  /// set their contents at the same inset.
  final EdgeInsets? padding;

  @override
  Widget build(BuildContext context) => CustomPaint(
    painter: _DashedBorder(
      colour: colour ?? Theme.of(context).colorScheme.outlineVariant,
    ),
    child: Padding(
      padding: padding ?? const EdgeInsets.all(AppSpacing.md),
      child: child,
    ),
  );
}

class _DashedBorder extends CustomPainter {
  const _DashedBorder({required this.colour});

  final Color colour;

  /// Dash and gap, in points. Short enough to read as a dashed line at a card's radius.
  static const double _dash = 6;
  static const double _gap = 5;

  @override
  void paint(Canvas canvas, Size size) {
    final Path outline = Path()
      ..addRRect(
        RRect.fromRectAndRadius(
          Offset.zero & size,
          const Radius.circular(AppRadius.card),
        ),
      );
    final Paint paint = Paint()
      ..color = colour
      ..strokeWidth = AppSizing.borderWidth
      ..style = PaintingStyle.stroke;

    for (final ui.PathMetric metric in outline.computeMetrics()) {
      double start = 0;
      while (start < metric.length) {
        canvas.drawPath(
          metric.extractPath(start, math.min(start + _dash, metric.length)),
          paint,
        );
        start += _dash + _gap;
      }
    }
  }

  @override
  bool shouldRepaint(_DashedBorder oldDelegate) => oldDelegate.colour != colour;
}
