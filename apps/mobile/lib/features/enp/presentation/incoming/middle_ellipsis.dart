import 'package:flutter/widgets.dart';

/// Truncates [text] in the middle with `…` so it fits within [maxLines] at
/// [maxWidth], preserving the ending and file extension.
///
/// Measures with [TextPainter] using the exact [style], [textScaler], and
/// [textDirection] so results remain accurate across device widths and large
/// accessibility text scales.
String middleEllipsis(
  String text, {
  required TextStyle style,
  required double maxWidth,
  required TextScaler textScaler,
  TextDirection textDirection = TextDirection.ltr,
  int maxLines = 2,
}) {
  if (text.isEmpty || maxWidth <= 0) return text;

  bool fits(String candidate) {
    final TextPainter painter = TextPainter(
      text: TextSpan(text: candidate, style: style),
      textDirection: textDirection,
      textScaler: textScaler,
      maxLines: maxLines,
    )..layout(maxWidth: maxWidth);
    return !painter.didExceedMaxLines;
  }

  if (fits(text)) return text;

  final List<String> chars = text.characters.toList(growable: false);
  final int total = chars.length;
  if (total <= 3) return text;

  // Prefer keeping the extension plus meaningful tail context (up to 20 chars).
  final int dotIndex = text.lastIndexOf('.');
  int tailLength = 16;
  if (dotIndex > 0 && dotIndex < text.length - 1) {
    final int extChars = text.substring(dotIndex).characters.length;
    if (extChars <= 10) {
      tailLength = (extChars + 12).clamp(extChars + 4, 20);
    } else {
      tailLength = extChars.clamp(8, 22);
    }
  }
  if (tailLength >= total - 2) {
    tailLength = (total ~/ 2).clamp(1, total - 1);
  }

  // Shrink tail if even "…$tail" alone does not fit.
  String tail = chars.sublist(total - tailLength).join();
  while (tailLength > 1 && !fits('…$tail')) {
    tailLength--;
    tail = chars.sublist(total - tailLength).join();
  }

  // Binary search the longest prefix that fits with "…$tail".
  int low = 0;
  int high = total - tailLength - 1;
  String best = '…$tail';
  while (low <= high) {
    final int mid = (low + high) >> 1;
    final String candidate = '${chars.sublist(0, mid).join()}…$tail';
    if (fits(candidate)) {
      best = candidate;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return best;
}
