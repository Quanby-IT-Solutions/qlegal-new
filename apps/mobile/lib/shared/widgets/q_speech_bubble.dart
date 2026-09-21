import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// Which side of the bubble the tail leaves from — the side Qee is standing on.
enum QSpeechTail { start, end }

/// Qee's speech bubble, and the mascot beside it (DES-10, DES-21, DES-26).
///
/// **Distinct from [QGuidanceSlot], and not a restyling of it.** That slot is the app's
/// general guidance surface: a tinted card that appears on a dozen screens, often with no
/// mascot at all. This is specifically *Qee talking* — a tailed bubble pointing at the
/// character who is saying it, which is only correct where he is actually on screen beside
/// it. Giving the shared slot a tail would have put one on ten screens with nothing for it
/// to point at.
///
/// **The tail is decorative and the text is not.** A screen reader hears the words; the
/// shape that attributes them to Qee is visual grammar with no spoken equivalent, so it is
/// excluded rather than described.
class QSpeechBubble extends StatelessWidget {
  const QSpeechBubble({
    super.key,
    required this.message,
    this.title,
    this.tail = QSpeechTail.start,
  }) : assert(message != '', 'A bubble with nothing in it is a shape.');

  /// What Qee says, from the LOC-1 catalogue.
  final String message;

  /// An optional emphasised opening line — "Hi! I'm Qee."
  final String? title;

  /// The side the tail leaves from. Points back at the mascot, so it follows his position
  /// rather than being fixed.
  final QSpeechTail tail;

  /// How far down the bubble's edge the tail sits.
  ///
  /// Near the top rather than centred: the mascot's head is what the tail should appear to
  /// come from, and a centred tail on a three-line bubble points at his feet.
  static const double _tailTopInset = AppSpacing.xl;

  /// The tail's footprint on the bubble's edge, and how far it protrudes.
  static const double _tailBase = AppSpacing.md;
  static const double _tailLength = AppSpacing.sm;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    // **White, not the lavender `secondaryContainer`.** That token *is* the page colour —
    // `AppPalette.lavender` is both `surface` and `secondaryContainer` — so a bubble
    // painted in it is byte-identical to what it sits on and vanishes, leaving Qee's words
    // floating with no attribution and a tail pointing out of nothing. Raised surfaces on
    // this page are white, which is what `QCard` paints for `QCardTone.surface`.
    final Color surface = theme.colorScheme.surfaceContainerLowest;

    final Widget bubble = DecoratedBox(
      decoration: BoxDecoration(
        color: surface,
        borderRadius: AppRadius.lgAll,
        boxShadow: AppShadow.card(theme.colorScheme.shadow),
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            if (title != null) ...<Widget>[
              Text(
                title!,
                style: theme.textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: AppSpacing.xxs),
            ],
            Text(message, style: theme.textTheme.bodyMedium),
          ],
        ),
      ),
    );

    return Stack(
      clipBehavior: Clip.none,
      children: <Widget>[
        bubble,
        PositionedDirectional(
          top: _tailTopInset,
          start: tail == QSpeechTail.start ? -_tailLength : null,
          end: tail == QSpeechTail.end ? -_tailLength : null,
          child: ExcludeSemantics(
            child: CustomPaint(
              size: const Size(_tailLength, _tailBase),
              painter: _TailPainter(
                color: surface,
                pointsToStart: tail == QSpeechTail.start,
                // Right-to-left flips which screen edge "start" means, and the tail has to
                // follow the bubble rather than the writing system's idea of leading.
                textDirection: Directionality.of(context),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// The triangular tail. Flat against the bubble, apex pointing at the mascot.
class _TailPainter extends CustomPainter {
  const _TailPainter({
    required this.color,
    required this.pointsToStart,
    required this.textDirection,
  });

  final Color color;
  final bool pointsToStart;
  final TextDirection textDirection;

  /// Whether the apex is drawn on the left of the painter's own box, in physical terms.
  bool get _apexOnLeft =>
      textDirection == TextDirection.ltr ? pointsToStart : !pointsToStart;

  @override
  void paint(Canvas canvas, Size size) {
    final Paint paint = Paint()
      ..color = color
      ..isAntiAlias = true;

    final Path path = Path();
    if (_apexOnLeft) {
      // Apex at the left edge, base flush against the bubble on the right.
      path
        ..moveTo(0, size.height / 2)
        ..lineTo(size.width, 0)
        ..lineTo(size.width, size.height);
    } else {
      path
        ..moveTo(size.width, size.height / 2)
        ..lineTo(0, 0)
        ..lineTo(0, size.height);
    }
    canvas.drawPath(path..close(), paint);
  }

  @override
  bool shouldRepaint(_TailPainter oldDelegate) =>
      oldDelegate.color != color ||
      oldDelegate.pointsToStart != pointsToStart ||
      oldDelegate.textDirection != textDirection;
}

/// Qee standing beside his bubble, as the annex sheets arrange them.
///
/// **Bottom-aligned, deliberately.** The two have unrelated heights — the bubble grows with
/// its copy and the mascot is a fixed slot — and centring them leaves him floating beside a
/// tall bubble instead of standing level with it.
class QMascotWithSpeech extends StatelessWidget {
  const QMascotWithSpeech({
    super.key,
    required this.mascot,
    required this.message,
    this.title,
    this.mascotSide = QSpeechTail.start,
  });

  /// The approved Qee pose, supplied by the caller — never drawn here (DES-10).
  final Widget mascot;

  final String message;
  final String? title;

  /// Which side the mascot stands on. The tail follows him.
  final QSpeechTail mascotSide;

  @override
  Widget build(BuildContext context) {
    final Widget bubble = Flexible(
      child: QSpeechBubble(message: message, title: title, tail: mascotSide),
    );
    // The tail protrudes into this gap, so it is wider than a plain adjacency would need.
    const Widget gap = SizedBox(width: AppSpacing.md);

    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: mascotSide == QSpeechTail.start
          ? <Widget>[mascot, gap, bubble]
          : <Widget>[bubble, gap, mascot],
    );
  }
}
