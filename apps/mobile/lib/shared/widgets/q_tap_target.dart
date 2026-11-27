import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// Guarantees a control's hit area meets SF-10, whatever its visual size.
///
/// FR-GEN-11 makes this library the single owner of touch-target sizing. Owning it means
/// the rule cannot be re-decided per screen, so every interactive component in the
/// library routes its gesture surface through here rather than setting its own
/// `minimumSize`. A 24 dp icon can therefore stay 24 dp visually — matching the approved
/// design — while still presenting a 48 dp target.
///
/// The measurement check in `test/support/target_measurement.dart` asserts the outcome
/// independently, so a component that forgets this wrapper fails the build.
class QTapTarget extends StatelessWidget {
  const QTapTarget({
    super.key,
    required this.child,
    this.minSize = AppSizing.minTouchTarget,
  });

  final Widget child;

  /// Defaults to [AppSizing.minTouchTarget] — 48, which satisfies both the 44 pt iOS
  /// floor and the 48 dp Android floor.
  final double minSize;

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: BoxConstraints(minWidth: minSize, minHeight: minSize),
      child: Center(widthFactor: 1, heightFactor: 1, child: child),
    );
  }
}

/// A gesture and the simple tap that can replace it (SF-14).
///
/// SF-14 prohibits requiring "multi-finger gestures, long-press-only actions, drag-only
/// actions, swipe-only actions … to perform any essential function", and AC-A-12 requires
/// every gesture-based action to have a *demonstrated* tap equivalent.
///
/// Making the equivalent a required constructor argument is the only way that survives
/// contact with a deadline: a component that offers a gesture cannot be constructed
/// without naming the tap that does the same thing. The alternative — a rule in a
/// document — is what AC-A-12 exists to catch.
@immutable
class QTapEquivalent {
  const QTapEquivalent({required this.label, required this.onTap})
    : assert(label != '', 'A tap equivalent must be labelled (SF-14, SF-30).');

  /// The visible, screen-reader-announced label of the tap control.
  ///
  /// Supplied by the caller from the LOC-1 catalogue — no component in this library
  /// defaults a display string.
  final String label;

  /// Performs the same action the gesture performs. Never a no-op.
  final VoidCallback onTap;
}
