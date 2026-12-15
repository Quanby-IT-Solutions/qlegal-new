import 'dart:math' as math;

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
/// * **Content scrolls; the action does not.** The scroll view is the `Expanded` above the
///   pinned action, so it ends where the action begins: content scrolls up to the
///   button and never beneath it.
///   Putting it inside the scroll view is the common shape and the one that fails at
///   200% — the user has to know to scroll to reach a button they cannot see.
/// * **The pin sits above the keyboard inset.** `viewInsets.bottom` is added as padding,
///   so the action rides up with the keyboard instead of behind it.
/// * **Scrolling always works.** The content area keeps its scroll physics even when it
///   fits, so a screen that fits at 100% and does not at 200% behaves the same way at
///   both — SF-03's "reflow and scroll rather than shrink text".
class QFormLayout extends StatefulWidget {
  const QFormLayout({
    super.key,
    required this.children,
    required this.primaryAction,
    this.secondaryAction,
    this.padding = AppLayout.pagePadding,
    this.contentController,
    this.pinActionsToBottom = false,
  });

  /// VD-29: the pinned actions sit at the very bottom, keeping only the bottom
  /// safe-area inset (plus the keyboard) instead of the layout's own 24 dp margin.
  final bool pinActionsToBottom;

  /// The form's content, laid out in a single column (DES-22).
  final List<Widget> children;

  /// The one primary action for this screen (DES-28), pinned and always reachable.
  final Widget primaryAction;

  /// An optional lower-weight action beneath the primary — "I'll do this later".
  /// Pinned with it, because an escape hatch the user cannot find is not an escape hatch.
  final Widget? secondaryAction;

  final EdgeInsets padding;

  /// Drives the content area, for the few screens that need to choose a scroll position
  /// rather than start at the top — a conversation, which opens on its newest message.
  ///
  /// Optional and null by default: a form starts at the top, and a screen that does not
  /// care should not have to own a controller to say so.
  final ScrollController? contentController;

  /// The most of the viewport the pinned action region may take before it scrolls.
  ///
  /// Above this the content area would be squeezed to nothing, which trades one
  /// unreachable thing for another.
  static const double maxPinnedFraction = 0.6;

  @override
  State<QFormLayout> createState() => _QFormLayoutState();
}

class _QFormLayoutState extends State<QFormLayout> {
  /// Whether the content continues below the pinned action (FND-2, MQA-13).
  ///
  /// The content stops where the action begins, so on a short phone a card can end at the
  /// action's edge and read as the bottom of the page (the payment details on "Pay your
  /// notary directly", `1109-28`). While there is more below, the action region casts a
  /// shadow upwards, so the content visibly goes on under it. Gone at the end of the scroll.
  bool _moreBelow = false;

  void _read(ScrollMetrics metrics) {
    final bool more = metrics.extentAfter > 0.5;
    if (more != _moreBelow) setState(() => _moreBelow = more);
  }

  @override
  Widget build(BuildContext context) {
    final double keyboardInset = MediaQuery.viewInsetsOf(context).bottom;
    // The bottom inset this layout is handed, which carries `SupportScope`'s gutter for
    // the floating help pill (`WN-097`). Read here because the `SafeArea(bottom: false)`
    // below opts out of it, so nothing else would reserve it (PAL-85). Not while the
    // keyboard is up: the pill is behind the keyboard then, and the action rides on it.
    final double bottomInset = keyboardInset > 0
        ? 0
        : MediaQuery.paddingOf(context).bottom;

    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        // **Below the notch, on every screen that uses this** (`WN-182`).
        //
        // A full-screen route has no `Scaffold` chrome above it and nothing else inserts
        // the top inset, so the first child — usually the Back control — rendered under the
        // Dynamic Island and could not be tapped. It was reported on the quote screen and
        // was true of all 21 screens built on this layout.
        //
        // Top only. The pinned action already handles the keyboard inset and its own
        // spacing, and taking the bottom inset here as well would shift every one of those
        // screens for a problem nobody has.
        //
        // Safe to add even where a caller already wraps in `SafeArea`: the outer one
        // removes the padding it consumes from the `MediaQuery` it hands down, so a nested
        // one contributes nothing rather than doubling it.
        return SafeArea(
          bottom: false,
          child: Column(
            children: <Widget>[
              Expanded(
                // Layout changes (a field growing, the keyboard) and scrolling both move
                // the end of the content; either can change whether there is more below.
                child: NotificationListener<ScrollMetricsNotification>(
                  onNotification: (ScrollMetricsNotification n) {
                    if (n.depth == 0) _read(n.metrics);
                    return false;
                  },
                  child: NotificationListener<ScrollUpdateNotification>(
                    onNotification: (ScrollUpdateNotification n) {
                      if (n.depth == 0) _read(n.metrics);
                      return false;
                    },
                    child: SingleChildScrollView(
                      key: const Key('q-form-content-scroll'),
                      controller: widget.contentController,
                      // Always scrollable: a screen that fits at 100% and not at 200% should
                      // not change its interaction model between the two.
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: widget.padding,
                      // **DES-22's cap, applied** (`WN-242`). `AppLayout.maxContentWidth`
                      // existed and its test asserted only that it was greater than zero,
                      // which it was while every screen stretched the full width of an iPad. A
                      // field 1366 points wide is not a readable column, and a primary button
                      // that wide is a target whose ends are in different hands.
                      //
                      // Centred, not flush left: capped-but-left-hugging puts the text where
                      // the eye starts and the action under the other thumb.
                      child: Center(
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(
                            maxWidth: AppLayout.maxContentWidth,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            mainAxisSize: MainAxisSize.min,
                            children: widget.children,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),

              // The pinned region: a **non-flex** child, so the Column gives it its natural
              // height and hands the remainder to the content above.
              //
              // It was briefly a `Flexible`, which looked equivalent and was not: `Expanded`
              // and `Flexible` both default to flex 1, so the two split the viewport evenly
              // and the action landed halfway down the screen, behind the keyboard. Caught
              // by this file's own SF-13 tests.
              //
              // The cap and the internal scroll are what ONB-1 needed at the 3.1× guard
              // rail: a primary button whose label wraps to three lines, above a two-line
              // subordinate action, is taller than the viewport, and the Column then
              // overflowed with nothing left for the content. Pinning the action is what
              // SF-13 asks for; pinning it at any height is what breaks.
              // The keyboard inset is applied *outside* the cap, and the cap is computed
              // from what remains above the keyboard. Putting the inset inside the cap
              // makes the keyboard eat the room the button needs — the region stays within
              // its budget and the action sits just below the fold, which is the defect
              // this whole layout exists to prevent.
              Padding(
                padding: EdgeInsets.only(bottom: keyboardInset),
                child: KeyedSubtree(
                  key: const Key('q-form-action-region'),
                  // **The action sits BELOW the scroll area, never over it** (the
                  // request-sent screen showed "What happens next" running under the
                  // button). The content area is the `Expanded` above, so it ends where
                  // this region begins and nothing scrolls beneath the button.
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: Theme.of(context).colorScheme.surface,
                      boxShadow: _moreBelow
                          ? <BoxShadow>[
                              // The cast falls upward over the last visible line of
                              // content. At 12% it dimmed that line below AA contrast
                              // (AUTH2-T09: the OTP expiry line at 200%), so the cue is
                              // kept lighter: still visible, never a veil over text.
                              BoxShadow(
                                color: Theme.of(
                                  context,
                                ).colorScheme.shadow.withValues(alpha: 0.08),
                                blurRadius: AppSpacing.sm,
                                offset: const Offset(0, -AppSpacing.xxs),
                              ),
                            ]
                          : null,
                    ),
                    child: ConstrainedBox(
                      constraints: BoxConstraints(
                        maxHeight:
                            (constraints.maxHeight - keyboardInset) *
                            QFormLayout.maxPinnedFraction,
                      ),
                      child: SingleChildScrollView(
                        padding: EdgeInsets.only(
                          left: widget.padding.left,
                          right: widget.padding.right,
                          // FND-4's persistent affordance floats bottom-right over every route.
                          // Without this reservation it lands on top of the pinned action —
                          // covering the one control the screen exists to offer. FND-4 owns the
                          // number (`SupportScope` adds it to the bottom inset); this consumes
                          // it, so no screen has to know.
                          //
                          // PAL-85: this used to read `widget.padding.bottom`, the layout's own
                          // 24 dp, on the belief that it carried the gutter. It never did, so
                          // the pill covered the lowest pinned control on every screen built
                          // on this layout. The larger of the two, not the sum: a screen that
                          // consumed the inset itself hands down zero and keeps its own margin.
                          bottom: widget.pinActionsToBottom
                              ? bottomInset + keyboardInset
                              : math.max(widget.padding.bottom, bottomInset),
                          top: AppSpacing.md,
                        ),
                        // The same cap as the content above it, or the action would sit
                        // wider than the form it completes.
                        child: Center(
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(
                              maxWidth: AppLayout.maxContentWidth,
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              mainAxisSize: MainAxisSize.min,
                              children: <Widget>[
                                widget.primaryAction,
                                if (widget.secondaryAction != null) ...<Widget>[
                                  const SizedBox(
                                    height: AppSizing.minNeighbourSpacing,
                                  ),
                                  widget.secondaryAction!,
                                ],
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
