import 'package:flutter/widgets.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// Caps and centres content at a readable column width (DES-22, `WN-242`).
///
/// **The token existed and nothing read it.** `AppLayout.maxContentWidth` is 560 and the
/// DES-22 test asserted only that it was greater than zero — which it was, while every
/// screen stretched the full width of an iPad. A line of body text 1366 points wide is
/// past every measure of readable line length, and a primary button that wide is a target
/// whose two ends are in different hands.
///
/// **Centred, not flush left.** Capped-but-left-hugging is its own defect: the reading
/// starts at one edge of the glass and the action sits under the other thumb.
///
/// **Not for everything.** Video, a signature pad and a document page want the whole
/// screen — DES-22 is about columns of prose and controls, not about media. Wrap the
/// content that is read, not the surface it sits on.
///
/// Narrower screens are untouched: the constraint is a maximum, so a phone keeps its
/// full-bleed layout within the page gutters.
class QReadableWidth extends StatelessWidget {
  const QReadableWidth({super.key, required this.child, this.maxWidth});

  final Widget child;

  /// Defaults to [AppLayout.maxContentWidth]. Widen it only for content that genuinely
  /// needs the room — a wide table, a two-up comparison — never to fill the glass.
  final double? maxWidth;

  @override
  Widget build(BuildContext context) => Center(
    child: ConstrainedBox(
      constraints: BoxConstraints(
        maxWidth: maxWidth ?? AppLayout.maxContentWidth,
      ),
      child: child,
    ),
  );
}
