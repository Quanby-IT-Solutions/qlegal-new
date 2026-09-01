import 'package:flutter/material.dart';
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
  /// A destination at the same level — the four tabs.
  ///
  /// **A cross-fade, never a slide.** There is no direction between siblings, and picking
  /// one invents a hierarchy the user does not have. Fast, because a tab is a place the
  /// user already decided to be: `AppMotion.fast` is the token for a state change inside a
  /// control, which is what switching tabs is.
  static Page<void> lateral(
    GoRouterState state, {
    required Widget child,
  }) => CustomTransitionPage<void>(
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
        ) => FadeTransition(
          // Essential rather than decorative: the fade is the only thing telling the
          // user the screen changed, so Reduce Motion shortens it instead of removing
          // it. A tab switch with no feedback at all reads as a tap that missed.
          opacity: CurvedAnimation(
            parent: animation,
            curve: MotionPolicy.curveFor(
              context,
              AppMotion.standardCurve,
              kind: MotionKind.essential,
            ),
          ),
          child: child,
        ),
  );

  /// A destination one level deeper, or a step in a flow.
  ///
  /// Keeps the platform's own transition — the iOS slide-and-parallax, the Android
  /// fade-through — because a drill-down *is* hierarchical and the platform's gesture
  /// vocabulary is built around it. Under Reduce Motion it collapses to a fade, which is
  /// what SF-31 asks for and what `MotionPolicy` already encodes.
  static Page<void> hierarchical(
    GoRouterState state, {
    required Widget child,
  }) => CustomTransitionPage<void>(
    key: state.pageKey,
    child: child,
    transitionDuration: AppMotion.standard,
    reverseTransitionDuration: AppMotion.standard,
    transitionsBuilder:
        (
          BuildContext context,
          Animation<double> animation,
          Animation<double> secondary,
          Widget child,
        ) {
          final Widget faded = FadeTransition(
            opacity: CurvedAnimation(
              parent: animation,
              curve: MotionPolicy.curveFor(
                context,
                AppMotion.enter,
                kind: MotionKind.essential,
              ),
            ),
            child: child,
          );
          if (MotionPolicy.reduceMotionOf(context)) return faded;

          // A short travel rather than a full-width slide: the screens in this app are
          // single-column and mostly text, and a full sweep of body copy is exactly the
          // vestibular cost DES-29 caps at 300ms.
          return SlideTransition(
            position:
                Tween<Offset>(
                  begin: const Offset(0.06, 0),
                  end: Offset.zero,
                ).animate(
                  CurvedAnimation(parent: animation, curve: AppMotion.enter),
                ),
            child: faded,
          );
        },
  );
}
