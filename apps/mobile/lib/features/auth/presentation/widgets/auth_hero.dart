import 'dart:math' as math;

import 'package:flutter/material.dart';

/// The auth redesign's palette (login and sign-up). Kept here rather than in the app
/// tokens because nothing outside these two screens uses it yet.
abstract final class AuthPalette {
  static const Color heroTop = Color(0xFF1E5BD8);
  static const Color heroBottom = Color(0xFF0B2A6B);
  static const Color highlight = Color(0xFF4FC3F7);
  static const Color action = Color(0xFF0B4AA2);
  static const Color error = Color(0xFFE5484D);
  static const Color fieldFill = Color(0xFFF2F4F7);
  static const Color googleFill = Color(0xFFF2F2F2);
  static const Color ink = Color(0xFF101828);
  static const Color muted = Color(0xFF667085);
  static const double sheetRadius = 32;
}

/// The deep blue hero at the top of Login and Sign up: gradient, soft glowing waves in
/// the corners, sparkles, a two-line headline with one word picked out in cyan, and the
/// in-house illustration.
class AuthHero extends StatelessWidget {
  const AuthHero({
    super.key,
    required this.lineOne,
    required this.lineTwo,
    required this.highlight,
    required this.heightFraction,
    required this.illustrationHeight,
    this.illustrationBeside = false,
    this.fitParent = false,
  });

  /// "Sign in to get your".
  final String lineOne;

  /// "documents notarized": the second line, which contains [highlight].
  final String lineTwo;

  /// The word in [lineTwo] drawn in cyan.
  final String highlight;

  /// Share of the screen height the hero takes before the sheet overlaps it.
  final double heightFraction;
  final double illustrationHeight;

  /// Sign up's shorter hero puts the illustration beside the headline.
  final bool illustrationBeside;

  /// Login: the hero is given its height by the parent (the space the sheet leaves)
  /// instead of sizing itself, and the illustration shrinks to fit that height.
  final bool fitParent;

  @override
  Widget build(BuildContext context) {
    final double screen = MediaQuery.sizeOf(context).height;
    final double top = MediaQuery.paddingOf(context).top;
    final TextStyle base =
        (Theme.of(context).textTheme.headlineMedium ?? const TextStyle())
            .copyWith(
              color: Colors.white,
              fontWeight: FontWeight.w800,
              height: 1.15,
            );
    final Widget headline = Semantics(
      header: true,
      label: '$lineOne $lineTwo',
      excludeSemantics: true,
      child: Text.rich(
        key: const Key('auth-hero-headline'),
        TextSpan(
          style: base,
          children: <InlineSpan>[
            TextSpan(text: '$lineOne\n'),
            ..._highlighted(lineTwo, highlight),
          ],
        ),
      ),
    );
    Widget artOf(double height) => ExcludeSemantics(
      child: SizedBox(
        height: height,
        width: height * 1.2,
        child: const CustomPaint(painter: AuthIllustrationPainter()),
      ),
    );
    final Widget art = artOf(illustrationHeight);

    if (fitParent) {
      return _decorate(
        LayoutBuilder(
          builder: (BuildContext context, BoxConstraints box) {
            // What the headline, the gaps and the paddings leave for the art.
            final double headlineHeight =
                (base.fontSize ?? 28) *
                (base.height ?? 1.15) *
                2 *
                MediaQuery.textScalerOf(context).scale(1);
            final double room =
                box.maxHeight -
                (top + 20) -
                headlineHeight -
                12 -
                (AuthPalette.sheetRadius + 12);
            final double artHeight = room.clamp(0.0, illustrationHeight);
            return Padding(
              padding: EdgeInsets.fromLTRB(
                24,
                top + 20,
                24,
                AuthPalette.sheetRadius + 12,
              ),
              child: Column(
                mainAxisSize: box.hasTightHeight
                    ? MainAxisSize.max
                    : MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  headline,
                  const SizedBox(height: 12),
                  if (artHeight >= 24)
                    if (box.hasTightHeight)
                      Expanded(
                        child: Center(
                          child: FittedBox(
                            fit: BoxFit.scaleDown,
                            child: artOf(illustrationHeight),
                          ),
                        ),
                      )
                    else
                      // At its natural height the hero keeps a smaller picture, so
                      // the form below fits short screens; it grows back when the
                      // hero is given spare height.
                      Center(
                        child: artOf(
                          artHeight.clamp(0.0, illustrationHeight * 0.7),
                        ),
                      ),
                ],
              ),
            );
          },
        ),
      );
    }

    return ConstrainedBox(
      constraints: BoxConstraints(minHeight: screen * heightFraction),
      child: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: <Color>[AuthPalette.heroTop, AuthPalette.heroBottom],
          ),
        ),
        child: Stack(
          children: <Widget>[
            const Positioned.fill(
              child: ExcludeSemantics(
                child: CustomPaint(painter: AuthHeroBackdropPainter()),
              ),
            ),
            Padding(
              padding: EdgeInsets.fromLTRB(
                24,
                top + 20,
                24,
                // Room for the sheet that overlaps the hero's bottom edge.
                AuthPalette.sheetRadius + 12,
              ),
              child: illustrationBeside
                  ? Row(
                      children: <Widget>[
                        Expanded(child: headline),
                        const SizedBox(width: 8),
                        art,
                      ],
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        headline,
                        const SizedBox(height: 12),
                        Center(child: art),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }

  /// Gradient and the corner waves behind [child].
  static Widget _decorate(Widget child) => DecoratedBox(
    decoration: const BoxDecoration(
      gradient: LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: <Color>[AuthPalette.heroTop, AuthPalette.heroBottom],
      ),
    ),
    child: Stack(
      fit: StackFit.loose,
      children: <Widget>[
        const Positioned.fill(
          child: ExcludeSemantics(
            child: CustomPaint(painter: AuthHeroBackdropPainter()),
          ),
        ),
        child,
      ],
    ),
  );

  static List<InlineSpan> _highlighted(String line, String word) {
    final int at = word.isEmpty ? -1 : line.indexOf(word);
    if (at < 0) return <InlineSpan>[TextSpan(text: line)];
    return <InlineSpan>[
      if (at > 0) TextSpan(text: line.substring(0, at)),
      TextSpan(
        text: word,
        style: const TextStyle(color: AuthPalette.highlight),
      ),
      if (at + word.length < line.length)
        TextSpan(text: line.substring(at + word.length)),
    ];
  }
}

/// The hero's soft translucent waves in the corners and its small white sparkles.
class AuthHeroBackdropPainter extends CustomPainter {
  const AuthHeroBackdropPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final double h = size.height;
    final Paint glow = Paint()
      ..color = Colors.white.withValues(alpha: 0.10)
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 18);
    final Paint wave = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.4
      ..color = Colors.white.withValues(alpha: 0.16);

    // Top-right corner glow and its wave lines.
    canvas.drawCircle(Offset(w * 0.95, h * 0.02), w * 0.32, glow);
    for (int i = 0; i < 3; i++) {
      final double d = i * 14.0;
      final Path p = Path()
        ..moveTo(w * 0.52 + d, -4)
        ..quadraticBezierTo(w * 0.78 + d, h * 0.16 + d, w + 4, h * 0.10 + d);
      canvas.drawPath(p, wave);
    }

    // Bottom-left corner glow and its wave lines.
    canvas.drawCircle(Offset(w * 0.02, h * 0.98), w * 0.34, glow);
    for (int i = 0; i < 3; i++) {
      final double d = i * 14.0;
      final Path p = Path()
        ..moveTo(-4, h * 0.70 + d)
        ..quadraticBezierTo(w * 0.22, h * 0.62 + d, w * 0.46 - d, h + 4);
      canvas.drawPath(p, wave);
    }

    final Paint sparkle = Paint()..color = Colors.white.withValues(alpha: 0.85);
    for (final (double x, double y, double r)
        in const <(double, double, double)>[
          (0.88, 0.16, 5),
          (0.70, 0.08, 3),
          (0.10, 0.46, 3.5),
          (0.93, 0.56, 4),
          (0.30, 0.20, 2.5),
        ]) {
      drawSparkle(canvas, Offset(w * x, h * y), r, sparkle);
    }
  }

  @override
  bool shouldRepaint(covariant AuthHeroBackdropPainter oldDelegate) => false;
}

/// A four-pointed sparkle centred on [c].
void drawSparkle(Canvas canvas, Offset c, double r, Paint paint) {
  final double k = r * 0.28;
  final Path p = Path()
    ..moveTo(c.dx, c.dy - r)
    ..quadraticBezierTo(c.dx + k, c.dy - k, c.dx + r, c.dy)
    ..quadraticBezierTo(c.dx + k, c.dy + k, c.dx, c.dy + r)
    ..quadraticBezierTo(c.dx - k, c.dy + k, c.dx - r, c.dy)
    ..quadraticBezierTo(c.dx - k, c.dy - k, c.dx, c.dy - r)
    ..close();
  canvas.drawPath(p, paint);
}

/// The hero illustration, drawn in house: a glassy document with text lines and a
/// signature, a gold seal with a red ribbon, a fountain pen, a blue lock shield
/// (top-left), a bronze stamp (bottom-right) and gold sparkles.
///
/// Drawn on a 240 x 200 design grid and scaled to whatever box it is given.
class AuthIllustrationPainter extends CustomPainter {
  const AuthIllustrationPainter();

  static const Size _design = Size(240, 200);

  @override
  void paint(Canvas canvas, Size size) {
    final double s = math.min(
      size.width / _design.width,
      size.height / _design.height,
    );
    canvas.save();
    canvas.translate(
      (size.width - _design.width * s) / 2,
      (size.height - _design.height * s) / 2,
    );
    canvas.scale(s);
    _document(canvas);
    _seal(canvas);
    _pen(canvas);
    _shield(canvas);
    _stamp(canvas);
    final Paint gold = Paint()..color = const Color(0xFFFFD36B);
    drawSparkle(canvas, const Offset(212, 28), 7, gold);
    drawSparkle(canvas, const Offset(28, 150), 5, gold);
    drawSparkle(canvas, const Offset(190, 96), 4, gold);
    drawSparkle(canvas, const Offset(64, 14), 4, gold);
    canvas.restore();
  }

  void _document(Canvas canvas) {
    canvas.save();
    canvas.translate(120, 100);
    canvas.rotate(-0.07);
    final RRect page = RRect.fromRectAndRadius(
      const Rect.fromLTWH(-56, -78, 112, 150),
      const Radius.circular(12),
    );
    // Soft shadow, then the frosted glass body and its bright rim.
    canvas.drawRRect(
      page.shift(const Offset(0, 6)),
      Paint()
        ..color = const Color(0xFF061A45).withValues(alpha: 0.35)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 8),
    );
    canvas.drawRRect(
      page,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: <Color>[
            Colors.white.withValues(alpha: 0.95),
            const Color(0xFFDCEBFF).withValues(alpha: 0.80),
          ],
        ).createShader(page.outerRect),
    );
    canvas.drawRRect(
      page,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5
        ..color = Colors.white,
    );
    // Glass sheen.
    final Path sheen = Path()
      ..moveTo(-56, -30)
      ..lineTo(-10, -78)
      ..lineTo(14, -78)
      ..lineTo(-56, -6)
      ..close();
    canvas.drawPath(
      sheen,
      Paint()..color = Colors.white.withValues(alpha: 0.35),
    );

    canvas.drawLine(
      const Offset(-38, -56),
      const Offset(10, -56),
      Paint()
        ..color = const Color(0xFF1E5BD8)
        ..strokeWidth = 5
        ..strokeCap = StrokeCap.round,
    );
    final Paint line = Paint()
      ..color = const Color(0xFF9DB4D8)
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round;
    for (final (double y, double end) in const <(double, double)>[
      (-40, 38),
      (-28, 30),
      (-16, 38),
      (-4, 20),
      (8, 34),
    ]) {
      canvas.drawLine(Offset(-38, y), Offset(end, y), line);
    }
    // The signature, over its line.
    canvas.drawLine(
      const Offset(-38, 50),
      const Offset(8, 50),
      Paint()
        ..color = const Color(0xFFB8C7E0)
        ..strokeWidth = 1.5,
    );
    final Path sign = Path()
      ..moveTo(-36, 44)
      ..cubicTo(-30, 26, -24, 52, -18, 38)
      ..cubicTo(-14, 28, -10, 50, -4, 40)
      ..cubicTo(0, 34, 4, 46, 10, 36);
    canvas.drawPath(
      sign,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.2
        ..strokeCap = StrokeCap.round
        ..color = const Color(0xFF0B2A6B),
    );
    canvas.restore();
  }

  void _seal(Canvas canvas) {
    const Offset c = Offset(150, 150);
    canvas.drawPath(
      Path()
        ..moveTo(c.dx - 12, c.dy + 6)
        ..lineTo(c.dx - 22, c.dy + 40)
        ..lineTo(c.dx - 13, c.dy + 34)
        ..lineTo(c.dx - 6, c.dy + 42)
        ..lineTo(c.dx + 2, c.dy + 8)
        ..close(),
      Paint()..color = const Color(0xFFD62F3A),
    );
    canvas.drawPath(
      Path()
        ..moveTo(c.dx + 12, c.dy + 6)
        ..lineTo(c.dx + 22, c.dy + 40)
        ..lineTo(c.dx + 13, c.dy + 34)
        ..lineTo(c.dx + 6, c.dy + 42)
        ..lineTo(c.dx - 2, c.dy + 8)
        ..close(),
      Paint()..color = const Color(0xFFA51F2A),
    );
    // Scalloped gold rim.
    final Path rim = Path();
    const int points = 24;
    for (int i = 0; i <= points * 2; i++) {
      final double a = i * math.pi / points;
      final double r = i.isEven ? 26 : 23;
      final Offset p = c + Offset(math.cos(a) * r, math.sin(a) * r);
      if (i == 0) {
        rim.moveTo(p.dx, p.dy);
      } else {
        rim.lineTo(p.dx, p.dy);
      }
    }
    rim.close();
    canvas.drawPath(
      rim,
      Paint()
        ..shader = const RadialGradient(
          colors: <Color>[
            Color(0xFFFFE08A),
            Color(0xFFE0A526),
            Color(0xFFB07A0E),
          ],
        ).createShader(Rect.fromCircle(center: c, radius: 26)),
    );
    canvas.drawCircle(
      c,
      17,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..color = const Color(0xFFFFF1C2),
    );
    drawSparkle(canvas, c, 8, Paint()..color = const Color(0xFFFFF6D8));
  }

  void _pen(Canvas canvas) {
    canvas.save();
    canvas.translate(186, 70);
    canvas.rotate(0.62);
    final RRect barrel = RRect.fromRectAndRadius(
      const Rect.fromLTWH(-7, -52, 14, 70),
      const Radius.circular(7),
    );
    canvas.drawRRect(
      barrel,
      Paint()
        ..shader = const LinearGradient(
          colors: <Color>[
            Color(0xFF14254F),
            Color(0xFF2B4C9B),
            Color(0xFF14254F),
          ],
        ).createShader(barrel.outerRect),
    );
    // Gold band and clip.
    final Paint gold = Paint()..color = const Color(0xFFE8B931);
    canvas.drawRect(const Rect.fromLTWH(-7, 6, 14, 5), gold);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(4, -46, 3, 30),
        const Radius.circular(1.5),
      ),
      gold,
    );
    // The nib.
    final Path nib = Path()
      ..moveTo(-6, 18)
      ..lineTo(6, 18)
      ..lineTo(0, 40)
      ..close();
    canvas.drawPath(nib, Paint()..color = const Color(0xFFF2C94C));
    canvas.drawLine(
      const Offset(0, 24),
      const Offset(0, 38),
      Paint()
        ..color = const Color(0xFF8A6512)
        ..strokeWidth = 1,
    );
    canvas.restore();
  }

  void _shield(Canvas canvas) {
    const Offset o = Offset(18, 22);
    final Path shield = Path()
      ..moveTo(o.dx + 26, o.dy)
      ..lineTo(o.dx + 52, o.dy + 10)
      ..lineTo(o.dx + 52, o.dy + 30)
      ..cubicTo(
        o.dx + 52,
        o.dy + 48,
        o.dx + 40,
        o.dy + 58,
        o.dx + 26,
        o.dy + 64,
      )
      ..cubicTo(o.dx + 12, o.dy + 58, o.dx, o.dy + 48, o.dx, o.dy + 30)
      ..lineTo(o.dx, o.dy + 10)
      ..close();
    canvas.drawPath(
      shield.shift(const Offset(0, 4)),
      Paint()
        ..color = const Color(0xFF061A45).withValues(alpha: 0.35)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 5),
    );
    canvas.drawPath(
      shield,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: <Color>[Color(0xFF5B9BFF), Color(0xFF1D4ED8)],
        ).createShader(Rect.fromLTWH(o.dx, o.dy, 52, 64)),
    );
    canvas.drawPath(
      shield,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5
        ..color = Colors.white.withValues(alpha: 0.7),
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(o.dx + 15, o.dy + 28, 22, 18),
        const Radius.circular(3),
      ),
      Paint()..color = Colors.white,
    );
    canvas.drawArc(
      Rect.fromLTWH(o.dx + 18, o.dy + 17, 16, 20),
      math.pi,
      math.pi,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3
        ..color = Colors.white,
    );
    canvas.drawCircle(
      Offset(o.dx + 26, o.dy + 36),
      2.6,
      Paint()..color = const Color(0xFF1D4ED8),
    );
  }

  void _stamp(Canvas canvas) {
    const Offset o = Offset(196, 150);
    final Paint bronze = Paint()
      ..shader = const LinearGradient(
        colors: <Color>[Color(0xFFD08A4E), Color(0xFF9A5B2C)],
      ).createShader(Rect.fromLTWH(o.dx - 22, o.dy - 30, 44, 60));
    // Knob, neck and base.
    canvas.drawCircle(Offset(o.dx, o.dy - 22), 9, bronze);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(o.dx - 5, o.dy - 16, 10, 18),
        const Radius.circular(3),
      ),
      bronze,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(o.dx - 20, o.dy + 2, 40, 12),
        const Radius.circular(4),
      ),
      bronze,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(o.dx - 22, o.dy + 14, 44, 7),
        const Radius.circular(2),
      ),
      Paint()..color = const Color(0xFF6E3F1E),
    );
    canvas.drawCircle(
      Offset(o.dx - 3, o.dy - 25),
      2.5,
      Paint()..color = Colors.white.withValues(alpha: 0.5),
    );
  }

  @override
  bool shouldRepaint(covariant AuthIllustrationPainter oldDelegate) => false;
}
