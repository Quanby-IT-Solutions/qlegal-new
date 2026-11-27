import 'package:flutter/widgets.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// The Reduce Motion policy (SF-31, DES-29).
///
/// SF-31: "parallax, autoplay, and non-essential transitions MUST be disabled or replaced
/// with fades." DES-29 adds that motion "MUST honour Reduce Motion".
///
/// **FND-1 owns the durations; FND-3 owns whether they are used.** `AppMotion` is a set of
/// tokens with no opinion about the user's OS settings; this is the opinion. Components
/// ask [durationFor] rather than reading `AppMotion` directly, so honouring the setting is
/// a property of the spine and not a thing each widget has to remember.
///
/// **Essential motion is not disabled — it is replaced.** A progress indicator that stops
/// moving tells the user nothing is happening. So [MotionKind] separates the two cases:
/// decorative motion is removed entirely, essential motion collapses to a fade at zero
/// duration, and *information* is never carried by movement alone.
enum MotionKind {
  /// Entrances, parallax, autoplay, anything whose absence loses nothing.
  ///
  /// Removed outright under Reduce Motion.
  decorative,

  /// Motion that carries meaning — a step advancing, a sheet arriving from the direction
  /// it can be dismissed towards.
  ///
  /// Kept, but as a cross-fade rather than a translation: the state change still
  /// registers, without the vestibular cost SF-31 is about.
  essential,
}

/// Resolves motion against the user's OS settings.
class MotionPolicy {
  const MotionPolicy._();

  /// Whether the OS has asked for reduced motion.
  ///
  /// Reads `MediaQuery` rather than a stored preference: this is an OS setting, and a
  /// user who turns it on mid-session should not have to restart the app.
  static bool reduceMotionOf(BuildContext context) =>
      MediaQuery.disableAnimationsOf(context);

  /// The same answer, for a caller with no element to ask from.
  ///
  /// **Still the only place the setting is read.** A `Route` decides its transition when
  /// it is constructed — before it has a context — so `QPage.imperative` cannot reach a
  /// `MediaQuery`. It asks here instead of reading the platform itself, because this class
  /// owning the question is what keeps Reduce Motion from being honoured in some places
  /// and forgotten in others.
  ///
  /// Reads the dispatcher rather than a cached value, so a user who turns the setting on
  /// mid-session gets it on the next push.
  static bool get reduceMotion => WidgetsBinding
      .instance
      .platformDispatcher
      .accessibilityFeatures
      .disableAnimations;

  /// The duration a component should actually animate for.
  ///
  /// Decorative motion becomes instant; essential motion keeps a duration so the
  /// cross-fade still reads as a change rather than a jump-cut.
  static Duration durationFor(
    BuildContext context,
    Duration duration, {
    MotionKind kind = MotionKind.decorative,
  }) {
    if (!reduceMotionOf(context)) return duration;
    return switch (kind) {
      MotionKind.decorative => Duration.zero,
      MotionKind.essential => AppMotion.fast,
    };
  }

  /// The curve to animate with.
  ///
  /// Under Reduce Motion an easing curve on a zero duration is meaningless, and on a
  /// cross-fade a linear curve is what reads as a fade rather than a movement.
  static Curve curveFor(
    BuildContext context,
    Curve curve, {
    MotionKind kind = MotionKind.decorative,
  }) {
    if (!reduceMotionOf(context)) return curve;
    return Curves.linear;
  }

  /// Whether a transition may translate, or must cross-fade.
  ///
  /// The single question a page transition or a sheet needs to ask.
  static bool allowsTranslation(BuildContext context) =>
      !reduceMotionOf(context);
}

/// A transition that respects the policy without each caller re-deriving it.
///
/// Under Reduce Motion this is a cross-fade; otherwise it is the caller's [transition].
/// Nothing here decides *what* moves — that stays with the component — only whether the
/// movement happens.
class QMotion extends StatelessWidget {
  const QMotion({
    super.key,
    required this.child,
    required this.duration,
    this.kind = MotionKind.decorative,
    this.curve = AppMotion.standardCurve,
  });

  final Widget child;
  final Duration duration;
  final MotionKind kind;
  final Curve curve;

  @override
  Widget build(BuildContext context) {
    return AnimatedSwitcher(
      duration: MotionPolicy.durationFor(context, duration, kind: kind),
      switchInCurve: MotionPolicy.curveFor(context, curve, kind: kind),
      switchOutCurve: MotionPolicy.curveFor(context, curve, kind: kind),
      // Always a fade. A translation would be the thing SF-31 asks to remove, and a
      // fade is what it asks to replace it with — so the non-reduced case is a fade too,
      // and the setting changes only its duration.
      transitionBuilder: (Widget child, Animation<double> animation) =>
          FadeTransition(opacity: animation, child: child),
      child: child,
    );
  }
}
