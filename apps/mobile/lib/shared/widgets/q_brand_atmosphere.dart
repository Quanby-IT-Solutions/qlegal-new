import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// The graph-paper ground the web's hero sits on.
///
/// **Painted, not an image.** The web draws this with two CSS gradients and a
/// `background-image` of repeating lines; a photograph of that would be a file to ship, a
/// budget to spend and a thing to re-export every time the palette moves. A painter takes
/// its colours from the theme, so the dark appearance is the same code.
///
/// **Masked to two corners, and the reason matters.** The grid fades in at the
/// bottom-left and the upper-right only, leaving the middle clear. That is not a flourish:
/// the hero puts its lockup in the centre and its words down the left, and a grid running
/// under either would fight the thing the screen exists to show. The web masks the same
/// two corners for the same reason.
class QBrandAtmosphere extends StatelessWidget {
  const QBrandAtmosphere({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final ColorScheme colours = Theme.of(context).colorScheme;

    return CustomPaint(
      painter: _Atmosphere(
        wash: colours.surface,
        tint: colours.primary,
        line: colours.primary,
      ),
      child: child,
    );
  }
}

class _Atmosphere extends CustomPainter {
  const _Atmosphere({
    required this.wash,
    required this.tint,
    required this.line,
  });

  /// The page's own ground, which the wash resolves to at the far corner.
  final Color wash;

  /// Tints the near corner of the wash.
  final Color tint;

  /// The grid lines.
  final Color line;

  /// The web's grid pitch. Read as paper rather than as a pattern.
  ///
  /// A token, not a number: DES-23 has no exception for a painter, and the token gate's
  /// patterns happen not to reach inside one — which makes writing `32` here a rule broken
  /// quietly rather than loudly.
  static const double _pitch = AppSpacing.xxl;

  /// How much brand tint the wash carries at its strongest, and how faint the lines are.
  /// Both deliberately low: this is a ground, and a ground that competes is a mistake.
  static const double _washTint = 0.10;
  static const double _lineAlpha = 0.16;

  /// How far from its corner each grid patch reaches, as a fraction of the frame.
  ///
  /// **Bounds the work, not just the look.** Ruling the whole canvas and masking it twice
  /// means two offscreen layers the size of the entire scrolling page — on the screen the
  /// app opens to. Each patch is drawn and masked inside its own corner instead, so the
  /// cost is a fraction of the page rather than twice all of it.
  static const double _reach = 0.62;

  @override
  void paint(Canvas canvas, Size size) {
    final Rect area = Offset.zero & size;

    // The 165° wash: strongest tint at the top-left, resolving to the page's own colour.
    canvas.drawRect(
      area,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: <Color>[
            Color.lerp(wash, tint, _washTint)!,
            Color.lerp(wash, tint, _washTint / 2)!,
            wash,
          ],
          stops: const <double>[0, 0.42, 1],
        ).createShader(area),
    );

    _paintGrid(canvas, size, topLeft: false);
    _paintGrid(canvas, size, topLeft: true);
  }

  /// One corner's worth of grid, faded out by a radial mask.
  ///
  /// Drawn into a layer so the mask applies to the lines rather than to the wash beneath
  /// them — `dstIn` against the whole canvas would take the wash with it. The layer is the
  /// corner patch, not the frame.
  void _paintGrid(Canvas canvas, Size size, {required bool topLeft}) {
    final Size patch = Size(size.width * _reach, size.height * _reach);
    // Upper-right and bottom-left, as the web masks them.
    final Rect area = topLeft
        ? Rect.fromLTWH(size.width - patch.width, 0, patch.width, patch.height)
        : Rect.fromLTWH(
            0,
            size.height - patch.height,
            patch.width,
            patch.height,
          );

    canvas.saveLayer(area, Paint());

    final Paint stroke = Paint()
      ..color = line.withValues(alpha: _lineAlpha)
      ..strokeWidth = AppSizing.borderWidth
      ..style = PaintingStyle.stroke;

    // Ruled from the frame's own origin so the two patches share one grid rather than
    // each starting its own — a seam where they meet would read as a rendering fault.
    for (
      double x = (area.left / _pitch).ceilToDouble() * _pitch;
      x <= area.right;
      x += _pitch
    ) {
      canvas.drawLine(Offset(x, area.top), Offset(x, area.bottom), stroke);
    }
    for (
      double y = (area.top / _pitch).ceilToDouble() * _pitch;
      y <= area.bottom;
      y += _pitch
    ) {
      canvas.drawLine(Offset(area.left, y), Offset(area.right, y), stroke);
    }

    // Keeps only what lies near the corner. Centred on the corner of the patch that sits
    // at the frame's corner, so the fade runs inward however tall the page is.
    canvas.drawRect(
      area,
      Paint()
        ..blendMode = BlendMode.dstIn
        // Only the alpha of these two stops is read — `dstIn` keeps the destination in
        // proportion to the source's alpha and ignores its channels. Derived from the
        // line colour rather than written as black so no literal enters the file.
        ..shader = RadialGradient(
          center: topLeft ? Alignment.topRight : Alignment.bottomLeft,
          radius: 1,
          colors: <Color>[line.withValues(alpha: 1), line.withValues(alpha: 0)],
        ).createShader(area),
    );

    canvas.restore();
  }

  @override
  bool shouldRepaint(_Atmosphere old) =>
      old.wash != wash || old.tint != tint || old.line != line;
}
