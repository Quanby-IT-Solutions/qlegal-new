import 'package:flutter/cupertino.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/navigation/route_registry.dart';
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
  /// Which way the next lateral transition travels.
  ///
  /// **Read inside `transitionsBuilder`, not captured when the page is built**, and that
  /// placement is the whole trick. The outgoing tab is not rebuilt when a new one arrives,
  /// so a direction captured at build time would leave it sliding the way it travelled
  /// *last* time while the incoming tab slid the other way — the two halves of one
  /// movement disagreeing. Both builders run on every frame of the transition, after
  /// [lateral] has already updated this, so both read the same answer.
  static bool _forward = true;
  static int _lastLateralIndex = 0;

  /// Visible so a test can assert the direction rather than infer it from pixels.
  static bool get lateralIsForward => _forward;

  /// A destination at the same level — the four tabs.
  ///
  /// **A directional slide, and that is a correction to `WN-158`.** That note chose a
  /// cross-fade, reasoning that siblings have no direction and that inventing one implies a
  /// hierarchy the user does not have. The reasoning is sound and the conclusion was wrong:
  /// the tabs *are* ordered — `RouteRegistry.navigationOrder` is that order, drawn left to
  /// right in the bar the user is looking at — so direction is not invented here, it is
  /// read from the thing the user already sees. Moving right along the bar moves the screen
  /// left, which is what makes the bar and the screen agree.
  ///
  /// Travelling back to an earlier tab slides the other way. A single fixed direction would
  /// mean Help → Home slid the same way as Home → Help, which says "forward" when the user
  /// went back.
  ///
  /// `AppMotion.slow` rather than `fast`: at 150 ms a full-width slide is a flicker rather
  /// than a movement, and this is a whole surface entering and leaving, which is the case
  /// that token exists for. It is the DES-29 ceiling, not a number picked to feel nice.
  static Page<void> lateral(GoRouterState state, {required Widget child}) {
    final NavDestination? destination = RouteRegistry.destinationFor(
      state.matchedLocation,
    );
    final int index = destination == null
        ? -1
        : RouteRegistry.navigationOrder.indexOf(destination);
    if (index >= 0 && index != _lastLateralIndex) {
      _forward = index > _lastLateralIndex;
      _lastLateralIndex = index;
    }

    return CustomTransitionPage<void>(
      key: state.pageKey,
      child: child,
      transitionDuration: AppMotion.slow,
      reverseTransitionDuration: AppMotion.slow,
      transitionsBuilder:
          (
            BuildContext context,
            Animation<double> animation,
            Animation<double> secondary,
            Widget child,
          ) {
            // SF-31. Under Reduce Motion the movement is refused outright and the
            // cross-fade `WN-158` chose is exactly right — it is the only thing left
            // telling the user the screen changed, so it is essential, not decorative.
            if (!MotionPolicy.allowsTranslation(context)) {
              return FadeTransition(
                opacity: CurvedAnimation(
                  parent: animation,
                  curve: MotionPolicy.curveFor(
                    context,
                    AppMotion.standardCurve,
                    kind: MotionKind.essential,
                  ),
                ),
                child: child,
              );
            }
            final double sign = _forward ? 1 : -1;
            // Two slides, not one: the arriving tab travels in under `animation` and the
            // departing tab travels out under `secondary`. A transition that only animates
            // the arrival leaves the old screen sitting still underneath, which is the
            // half-movement that reads as a jump.
            return SlideTransition(
              position: Tween<Offset>(begin: Offset(sign, 0), end: Offset.zero)
                  .animate(
                    CurvedAnimation(parent: animation, curve: AppMotion.enter),
                  ),
              child: SlideTransition(
                position:
                    Tween<Offset>(
                      begin: Offset.zero,
                      end: Offset(-sign, 0),
                    ).animate(
                      CurvedAnimation(parent: secondary, curve: AppMotion.exit),
                    ),
                child: child,
              ),
            );
          },
    );
  }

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
