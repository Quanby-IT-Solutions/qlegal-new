import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// A form page whose primary action stays reachable with the keyboard open (SF-13).
///
/// SF-13: "Primary actions MUST be positioned consistently across the app and MUST remain
/// reachable when the on-screen keyboard is open." At 100% that is nearly automatic. At
/// 200% it is not: a two-line heading, a label, a field and a below-field error can fill
/// the viewport on their own, and the keyboard then takes half of what is left. The
/// action ends up below the fold with no indication it is there.
///
/// **ONB-4 owns the SF-13 RTM row.** FND-2 owns the scaling architecture that makes the
/// rule satisfiable and the harness that verifies it, and supplies this layout so no
/// screen has to solve it again (DOMAIN-MODEL §4.1 — consume, never re-implement).
///
/// The arrangement, and why:
///
/// * **Content scrolls; the action does not.** The action is pinned below the scroll view
///   rather than placed at the end of it, so it is on screen at every scroll position.
///   Putting it inside the scroll view is the common shape and the one that fails at
///   200% — the user has to know to scroll to reach a button they cannot see.
/// * **The pin sits above the keyboard inset.** `viewInsets.bottom` is added as padding,
///   so the action rides up with the keyboard instead of behind it.
/// * **Scrolling always works.** The content area keeps its scroll physics even when it
///   fits, so a screen that fits at 100% and does not at 200% behaves the same way at
///   both — SF-03's "reflow and scroll rather than shrink text".
class QFormLayout extends StatelessWidget {
  const QFormLayout({
    super.key,
    required this.children,
    required this.primaryAction,
    this.secondaryAction,
    this.padding = AppLayout.pagePadding,
  });

  /// The form's content, laid out in a single column (DES-22).
  final List<Widget> children;

  /// The one primary action for this screen (DES-28), pinned and always reachable.
  final Widget primaryAction;

  /// An optional lower-weight action beneath the primary — "I'll do this later".
  /// Pinned with it, because an escape hatch the user cannot find is not an escape hatch.
  final Widget? secondaryAction;

  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final double keyboardInset = MediaQuery.viewInsetsOf(context).bottom;

    return Column(
      children: <Widget>[
        Expanded(
          child: SingleChildScrollView(
            // Always scrollable: a screen that fits at 100% and not at 200% should not
            // change its interaction model between the two.
            physics: const AlwaysScrollableScrollPhysics(),
            padding: padding,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: children,
            ),
          ),
        ),
        Padding(
          padding: EdgeInsets.only(
            left: padding.left,
            right: padding.right,
            bottom: padding.bottom + keyboardInset,
            top: AppSpacing.md,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              primaryAction,
              if (secondaryAction != null) ...<Widget>[
                const SizedBox(height: AppSizing.minNeighbourSpacing),
                secondaryAction!,
              ],
            ],
          ),
        ),
      ],
    );
  }
}
