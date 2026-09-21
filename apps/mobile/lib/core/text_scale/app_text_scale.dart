import 'package:flutter/widgets.dart';

/// The in-app text-size steps (SF-02, FR-SET-01).
///
/// SF-02: "a user-adjustable text-size setting with at least **four steps** reaching
/// **200%** of base size, applied app-wide and persisted across sessions."
///
/// Five steps rather than the minimum four. The jump from 100% straight to 133% is the
/// one a senior user is most likely to want and least likely to find comfortable in a
/// single move, and an extra step costs nothing — the type scale is a multiplier, not a
/// second set of styles (DES-20).
enum AppTextScale {
  /// The device default. Not "small": nothing renders below the SF-01 floor.
  normal(1.0, 'normal'),

  large(1.25, 'large'),

  larger(1.5, 'larger'),

  largest(1.75, 'largest'),

  /// 200%, the SF-03 level every screen is tested against.
  maximum(2.0, 'maximum');

  const AppTextScale(this.factor, this.key);

  /// The multiplier applied to every type-scale size.
  final double factor;

  /// The stable identifier persisted to storage and used to look up a label.
  ///
  /// A key rather than an index: an index would silently become a different step if the
  /// list ever changed, and a stored preference has to survive that.
  final String key;

  /// The default when nothing has been chosen — defer entirely to the OS.
  static const AppTextScale fallback = AppTextScale.normal;

  static AppTextScale? fromKey(String? key) {
    if (key == null) return null;
    for (final AppTextScale scale in values) {
      if (scale.key == key) return scale;
    }
    return null;
  }

  /// The percentage a control shows beside each step — 100, 125, 150, 175, 200.
  int get percent => (factor * 100).round();

  /// Combines this step with the OS font scale.
  ///
  /// **The in-app setting is a floor, never a reduction.** A user who has raised iOS
  /// Dynamic Type or the Android font-size slider has already told the system they need
  /// larger text. An app that renders smaller than that because its own control says
  /// "Normal" has overridden an accessibility decision it did not make, so the effective
  /// scale is whichever of the two is larger.
  ///
  /// **And there is no upper clamp.** SF-03 fixes 200% as the level every screen must
  /// survive, not a ceiling to impose: iOS "Larger Accessibility Sizes" reach roughly
  /// 310%, and clamping there would take that away from exactly the users who need it.
  /// The component library was measured at 310% before this was decided — zero overflow,
  /// zero truncation — and the harness keeps checking, so the pass-through is evidenced
  /// rather than assumed.
  TextScaler applyTo(TextScaler osScaler) {
    final double osFactor = osScaler.scale(1);
    return TextScaler.linear(osFactor > factor ? osFactor : factor);
  }
}
