import 'package:flutter/cupertino.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// How a route arrives (NAV-1, DES-29, SF-31, `WN-158`).
///
/// **Every route used `builder:`, so every route got the same default push transition** —
/// including the four tab destinations, which slid in from the right as though the user had
/// drilled into them. Lateral movement animated as hierarchy, which is the mismatch that
/// reads as "not smooth": the motion says *deeper* when nothing got deeper.
///
/// Durations and curves come from `AppMotion` and are resolved through `MotionPolicy`, so
/// Reduce Motion is honoured here once rather than per route (SF-31: "non-essential
/// transitions MUST be disabled or replaced with fades").
abstract final class QPage {
  /// A tab, which no longer animates as a route.
  ///
  /// The four tabs are `StatefulShellRoute` branches now, kept alive and swapped by
  /// [QBranchSlider]. The route itself must therefore contribute *no* transition, or the
  /// branch would slide while the page underneath it also faded. Stated with a page type
  /// rather than by falling back to `builder:`, so every route in the app still says what
  /// it does on arrival and the absence is deliberate rather than forgotten.
  static Page<void> branch(GoRouterState state, {required Widget child}) =>
      NoTransitionPage<void>(key: state.pageKey, child: child);

  /// A destination one level deeper, or a step in a flow.
  ///
  /// **A `CupertinoPage`, which is what carries the back-swipe** (`WN-159`). The gesture is
  /// not a transition — it is a property of the route type, and a `CustomTransitionPage`
  /// however it is animated has none. Paired with `push` rather than `go`, this is what
  /// makes a screen dismissable by dragging from the left edge.
  ///
  /// The platform's own transition is kept for the same reason: its timing, its parallax
  /// and its interruptibility are what the gesture tracks, and a hand-written slide would
  /// have to reimplement all three to feel like the phone the user is holding.
  ///
  /// Under Reduce Motion it falls back to a fade, because a `CupertinoPage`'s animation is
  /// not the policy's to shorten — SF-31 asks for exactly that substitution, and the
  /// gesture is lost only in the configuration where sliding was refused anyway.
  static Page<void> hierarchical(
    BuildContext context,
    GoRouterState state, {
    required Widget child,
  }) {
    if (MotionPolicy.reduceMotionOf(context)) {
      return CustomTransitionPage<void>(
        key: state.pageKey,
        child: child,
        transitionDuration: AppMotion.fast,
        reverseTransitionDuration: AppMotion.fast,
        transitionsBuilder:
            (
              BuildContext context,
              Animation<double> animation,
              Animation<double> secondary,
              Widget child,
            ) => FadeTransition(opacity: animation, child: child),
      );
    }
    return CupertinoPage<void>(key: state.pageKey, child: child);
  }
}

/// The four tabs, all alive, with the one in front sliding into place (NAV-1, `WN-161`).
///
/// **Direction falls out of the arithmetic rather than being tracked.** Each branch sits at
/// `index - currentIndex` screen-widths from centre, so moving right along the bar pushes
/// the outgoing branch left and pulls the incoming one in from the right, and moving back
/// does the reverse. `WN-160` had to keep a static field and read it per frame to make the
/// two halves of one movement agree; here they cannot disagree, because they are the same
/// subtraction.
///
/// Clamped to a single screen-width so a jump from Home to Help crosses one screen rather
/// than three — the animation should say "sideways", not "how far".
class QBranchSlider extends StatelessWidget {
  const QBranchSlider({
    super.key,
    required this.currentIndex,
    required this.children,
  });

  final int currentIndex;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final bool slide = MotionPolicy.allowsTranslation(context);
    return Stack(
      children: <Widget>[
        for (int i = 0; i < children.length; i++) _branch(context, i, slide),
      ],
    );
  }

  Widget _branch(BuildContext context, int index, bool slide) {
    final bool active = index == currentIndex;
    // A kept-alive branch is still a live widget tree, so the three things that leak out of
    // an off-screen screen are stopped explicitly:
    //   * `TickerMode` — otherwise the dashboard's Lottie mascots animate for ever on three
    //     tabs nobody is looking at, which is the cost of keeping them alive.
    //   * `ExcludeSemantics` — a screen reader would otherwise find four screens at once
    //     and read the hidden ones (SF-06).
    //   * `IgnorePointer` — an off-screen control must not be tappable.
    final Widget content = TickerMode(
      enabled: active,
      child: ExcludeSemantics(
        excluding: !active,
        child: IgnorePointer(ignoring: !active, child: children[index]),
      ),
    );

    // SF-31 — Reduce Motion refuses the translation, and the cross-fade is what is left to
    // say the screen changed.
    if (!slide) {
      return AnimatedOpacity(
        opacity: active ? 1 : 0,
        duration: AppMotion.fast,
        child: content,
      );
    }

    return AnimatedSlide(
      offset: Offset((index - currentIndex).clamp(-1, 1).toDouble(), 0),
      duration: AppMotion.slow,
      curve: AppMotion.standardCurve,
      child: content,
    );
  }
}
