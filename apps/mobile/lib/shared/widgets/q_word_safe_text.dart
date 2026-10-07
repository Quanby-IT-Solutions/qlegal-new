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
  const QWordSafeText(this.data, {super.key, this.style, this.textAlign});

  final String data;
  final TextStyle? style;
  final TextAlign? textAlign;

  @override
  Widget build(BuildContext context) {
    final TextStyle resolved = DefaultTextStyle.of(context).style.merge(style);
    final TextScaler scaler = MediaQuery.textScalerOf(context);
    final TextDirection direction = Directionality.of(context);

    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        final double available = constraints.maxWidth;
        if (!available.isFinite) {
          return Text(data, style: style, textAlign: textAlign);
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
        if (widest <= available) {
          return Text(data, style: style, textAlign: textAlign);
        }

        // The size the user asked for, reduced by the share the widest word overflows by.
        // Applied as a font size with scaling off, because a non-linear scaler cannot be
        // multiplied; the small margin absorbs glyph rounding.
        final double fontSize = resolved.fontSize ?? 14;
        final double fitted =
            scaler.scale(fontSize) * (available / widest) * 0.98;
        return Text(
          data,
          style: resolved.copyWith(fontSize: fitted),
          textAlign: textAlign,
          textScaler: TextScaler.noScaling,
        );
      },
    );
  }
}
