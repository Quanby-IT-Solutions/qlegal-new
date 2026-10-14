import 'dart:math' as math;

import 'package:flutter/material.dart';

/// Text that wraps between words and never inside one (NTF-22).
///
/// At the largest OS text size a single word can be wider than the screen, and Flutter's
/// line breaker then splits it mid-word, so "Notifications" reads "Notification" / "s".
/// SF-03 forbids shrinking text to make a layout fit, and this does not: while every word
/// fits, it is an ordinary [Text] at the user's size, wrapping as usual. Only when the
/// widest word cannot fit at all is the whole text scaled down, by exactly enough for that
/// word, because a broken word is worse than a slightly smaller one.
///
/// For multi-word copy (a greeting, a label). A one-word heading can use a `FittedBox`.
class QWordSafeText extends StatelessWidget {
  const QWordSafeText(
    this.data, {
    super.key,
    this.style,
    this.textAlign,
    this.minScale = 0,
    this.maxLines,
  });

  final String data;
  final TextStyle? style;
  final TextAlign? textAlign;

  /// The smallest share of the requested size a too-wide word may be reduced to. Zero
  /// (the default) reduces as far as the word needs. Above zero, a word needing more than
  /// that is not shrunk at all: the text stays at the size the user chose and wraps
  /// (ellipsizing past [maxLines]), because a token that needs a fifth of its size back is
  /// not a word, it is an identifier.
  final double minScale;

  /// The lines shown before an ellipsis, where the text is not shrunk. Null is unlimited.
  final int? maxLines;

  /// Hyphens and dashes inside a word are line-break opportunities, so "Court-accredited"
  /// would split after the hyphen even when the whole word fits a line. A word joiner
  /// (U+2060, zero width, not voiced by a screen reader) after each one removes the
  /// opportunity.
  static const double _joinAbove = 1.3;

  static final RegExp _dash = RegExp('([-\u2010\u2013\u2014])(?=[^\\s])');

  @override
  Widget build(BuildContext context) {
    final TextScaler scaler = MediaQuery.textScalerOf(context);
    // Only at large text, where a hyphenated word is wider than half a line and so is
    // the one that gets split; at ordinary sizes the text is left exactly as supplied.
    final bool large = scaler.scale(1) > _joinAbove;
    final String joined = large
        ? data.replaceAllMapped(_dash, (Match m) => '${m[1]}\u2060')
        : data;
    final TextStyle resolved = DefaultTextStyle.of(context).style.merge(style);
    final TextDirection direction = Directionality.of(context);

    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        final double available = constraints.maxWidth;
        if (!available.isFinite) {
          return Text(joined, style: style, textAlign: textAlign);
        }

        double widest = 0;
        for (final String word in data.split(RegExp(r'\s+'))) {
          if (word.isEmpty) continue;
          final TextPainter painter = TextPainter(
            text: TextSpan(text: word, style: resolved),
            textScaler: scaler,
            textDirection: direction,
            maxLines: 1,
          )..layout();
          widest = math.max(widest, painter.width);
          painter.dispose();
        }
        if (widest <= available || available / widest < minScale) {
          return Text(
            joined,
            style: style,
            textAlign: textAlign,
            maxLines: maxLines,
            overflow: maxLines == null ? null : TextOverflow.ellipsis,
          );
        }

        // The size the user asked for, reduced by the share the widest word overflows by.
        // Applied as a font size with scaling off, because a non-linear scaler cannot be
        // multiplied; the small margin absorbs glyph rounding.
        final double fontSize = resolved.fontSize ?? 14;
        final double fitted =
            scaler.scale(fontSize) * (available / widest) * 0.98;
        return Text(
          joined,
          style: resolved.copyWith(fontSize: fitted),
          textAlign: textAlign,
          textScaler: TextScaler.noScaling,
        );
      },
    );
  }
}
