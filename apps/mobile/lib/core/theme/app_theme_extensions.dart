import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_typography.dart';

/// Semantic colours that Material's [ColorScheme] has no slot for.
///
/// `ColorScheme` carries `error` but not `success`, `warning` or the disabled pair, so
/// without this extension every component that shows a completed status would reach past
/// the theme straight into [AppSemanticColors] — and would then render light-appearance
/// colours on a dark surface. Putting them in a [ThemeExtension] keeps a single access
/// path (`Theme.of(context)`) for every colour a component uses, which is what makes the
/// DES-12 lint's "no colour outside the theme" rule complete rather than nearly complete.
@immutable
class QSemanticColors extends ThemeExtension<QSemanticColors> {
  const QSemanticColors({
    required this.success,
    required this.onSuccess,
    required this.successContainer,
    required this.warning,
    required this.onWarning,
    required this.warningContainer,
    this.info = AppSemanticColors.info,
    this.infoContainer = AppSemanticColors.infoContainer,
    required this.disabledForeground,
    required this.disabledSurface,
    required this.borderStrong,
    required this.borderSubtle,
    this.focusRing = AppSemanticColors.focusRing,
    this.scrim = AppSemanticColors.scrim,
  });

  /// Light appearance — the shipped set.
  factory QSemanticColors.light() => const QSemanticColors(
    success: AppSemanticColors.success,
    onSuccess: AppPalette.white,
    successContainer: AppSemanticColors.successContainer,
    warning: AppSemanticColors.warning,
    onWarning: AppPalette.white,
    warningContainer: AppSemanticColors.warningContainer,
    info: AppSemanticColors.info,
    infoContainer: AppSemanticColors.infoContainer,
    disabledForeground: AppSemanticColors.disabledForeground,
    disabledSurface: AppSemanticColors.disabledSurface,
    borderStrong: AppSemanticColors.borderStrong,
    borderSubtle: AppSemanticColors.borderSubtle,
    focusRing: AppSemanticColors.focusRing,
    scrim: AppSemanticColors.scrim,
  );

  /// Dark appearance — legibility check only; not shipped (open item #11, `WN-008`).
  factory QSemanticColors.dark() => const QSemanticColors(
    success: AppDarkColors.success,
    onSuccess: AppPalette.navy,
    successContainer: AppDarkColors.surfaceElevated,
    warning: AppDarkColors.warning,
    onWarning: AppPalette.navy,
    warningContainer: AppDarkColors.surfaceElevated,
    info: AppDarkColors.info,
    infoContainer: AppDarkColors.surfaceElevated,
    disabledForeground: AppDarkColors.onSurfaceMuted,
    disabledSurface: AppDarkColors.surfaceElevated,
    borderStrong: AppDarkColors.borderStrong,
    borderSubtle: AppDarkColors.borderStrong,
    focusRing: AppDarkColors.info,
    scrim: AppSemanticColors.scrim,
  );

  /// Completed, verified, delivered.
  final Color success;
  final Color onSuccess;
  final Color successContainer;

  /// Attention that is not failure — an action needed, a nearing expiry.
  final Color warning;

  /// Ink for a **filled** [warning] surface, and only that.
  ///
  /// Text drawn on [warningContainer] takes [warning] itself. The names invite the
  /// opposite reading, which is exactly the mistake `QConnectivityBanner` made: white on
  /// the pale container measured 1.12:1 in light and 1.15:1 in dark, against SF-06's
  /// 4.5:1 (QA-FND-1 AC3). Both pairings are now in the [tokenPairings] register, so the
  /// contrast test fails on a repeat rather than leaving it to review.
  final Color onWarning;

  final Color warningContainer;

  /// Guidance, progress and explanation.
  final Color info;
  final Color infoContainer;

  /// SF-08: disabled controls stay legible and are accompanied by an explanation.
  final Color disabledForeground;
  final Color disabledSurface;

  /// Borders that carry meaning (≥ 3:1, SF-06) versus decorative hairlines.
  final Color borderStrong;
  final Color borderSubtle;
  final Color focusRing;
  final Color scrim;

  @override
  QSemanticColors copyWith({
    Color? success,
    Color? onSuccess,
    Color? successContainer,
    Color? warning,
    Color? onWarning,
    Color? warningContainer,
    Color? info,
    Color? infoContainer,
    Color? disabledForeground,
    Color? disabledSurface,
    Color? borderStrong,
    Color? borderSubtle,
    Color? focusRing,
    Color? scrim,
  }) {
    return QSemanticColors(
      success: success ?? this.success,
      onSuccess: onSuccess ?? this.onSuccess,
      successContainer: successContainer ?? this.successContainer,
      warning: warning ?? this.warning,
      onWarning: onWarning ?? this.onWarning,
      warningContainer: warningContainer ?? this.warningContainer,
      info: info ?? this.info,
      infoContainer: infoContainer ?? this.infoContainer,
      disabledForeground: disabledForeground ?? this.disabledForeground,
      disabledSurface: disabledSurface ?? this.disabledSurface,
      borderStrong: borderStrong ?? this.borderStrong,
      borderSubtle: borderSubtle ?? this.borderSubtle,
      focusRing: focusRing ?? this.focusRing,
      scrim: scrim ?? this.scrim,
    );
  }

  @override
  QSemanticColors lerp(ThemeExtension<QSemanticColors>? other, double t) {
    if (other is! QSemanticColors) return this;
    return QSemanticColors(
      success: Color.lerp(success, other.success, t)!,
      onSuccess: Color.lerp(onSuccess, other.onSuccess, t)!,
      successContainer: Color.lerp(
        successContainer,
        other.successContainer,
        t,
      )!,
      warning: Color.lerp(warning, other.warning, t)!,
      onWarning: Color.lerp(onWarning, other.onWarning, t)!,
      warningContainer: Color.lerp(
        warningContainer,
        other.warningContainer,
        t,
      )!,
      info: Color.lerp(info, other.info, t)!,
      infoContainer: Color.lerp(infoContainer, other.infoContainer, t)!,
      disabledForeground: Color.lerp(
        disabledForeground,
        other.disabledForeground,
        t,
      )!,
      disabledSurface: Color.lerp(disabledSurface, other.disabledSurface, t)!,
      borderStrong: Color.lerp(borderStrong, other.borderStrong, t)!,
      borderSubtle: Color.lerp(borderSubtle, other.borderSubtle, t)!,
      focusRing: Color.lerp(focusRing, other.focusRing, t)!,
      scrim: Color.lerp(scrim, other.scrim, t)!,
    );
  }
}

/// Reaches the semantic colours from a [BuildContext].
extension QSemanticColorsContext on BuildContext {
  /// The semantic palette for the current appearance.
  ///
  /// Falls back to the light set rather than throwing, so a component rendered inside a
  /// bare `MaterialApp` in someone's test does not crash on a missing extension.
  QSemanticColors get semanticColors =>
      Theme.of(this).extension<QSemanticColors>() ?? QSemanticColors.light();
}

/// Type roles that Material's [TextTheme] has no slot for.
///
/// The sibling of [QSemanticColors], and it exists for the same reason: `TextTheme` has
/// fifteen slots and the NotarioPH scale has sixteen roles, so without this the one that
/// does not fit would be reached for straight out of [AppTypeScale] — losing the family
/// the theme applies, which is the bug that once rendered half the evidence pack in the
/// placeholder font.
@immutable
class QTypography extends ThemeExtension<QTypography> {
  const QTypography({required this.eyebrow});

  /// Built from [text] so the role inherits the family and ink the theme already resolved.
  factory QTypography.from(TextTheme text) => QTypography(
    eyebrow: AppTypeScale.eyebrow.copyWith(
      fontFamily: text.labelLarge?.fontFamily,
      color: text.labelLarge?.color,
    ),
  );

  /// The reach line above an entry-screen headline (`AppTypeScale.eyebrow`).
  final TextStyle eyebrow;

  @override
  QTypography copyWith({TextStyle? eyebrow}) =>
      QTypography(eyebrow: eyebrow ?? this.eyebrow);

  @override
  QTypography lerp(ThemeExtension<QTypography>? other, double t) {
    if (other is! QTypography) return this;
    return QTypography(
      eyebrow: TextStyle.lerp(eyebrow, other.eyebrow, t) ?? eyebrow,
    );
  }
}
