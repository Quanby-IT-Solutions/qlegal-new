import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';

/// The documented type scale (DES-17).
///
/// DES-17 requires "a documented type scale with defined size, weight, line height and
/// letter spacing per role (display, heading, body, label, caption)". Every role below
/// states all four, and the constraints that bound them are asserted in
/// `test/core/theme/app_typography_test.dart` rather than trusted to review:
///
/// * **SF-01** — base body text ≥ 16–18 pt at the device default setting. [bodyMedium]
///   is 16 and [bodyLarge], the primary reading line, is 18.
/// * **SF-05** — line height ≥ 1.4× font size for body copy. Body roles use 1.5.
/// * **DES-19** — no weight below Regular (400) for anything the user must read.
/// * **DES-20** — styles scale under OS font scaling. `height` is a *multiple* of
///   `fontSize`, never a pixel box, and no component gives a text container a fixed
///   height. `TextStyle.fontSize` here is the size at 100% scale; `TextScaler` multiplies
///   it, which is what makes 200% (SF-03) work without a second set of styles.
class AppTypeScale {
  const AppTypeScale._();

  /// The typeface.
  ///
  /// `null` means the platform default (San Francisco / Roboto). DES-16 requires the
  /// typeface to match the approved design, but the licensed family is **Annex E open
  /// item #12** and FND-1's ticket puts that decision explicitly out of scope. Assuming a
  /// family here would be exactly the substitution the TOR reading rules forbid.
  ///
  /// This is the single swap point: when #12 is confirmed, set this constant (and add the
  /// asset to `pubspec.yaml`). Nothing else in the app names a font family.
  static const String? fontFamily = null;

  // ── Display ────────────────────────────────────────────────────────────────
  /// Reserved for a screen whose entire purpose is one statement.
  static const TextStyle display = TextStyle(
    fontSize: 32,
    fontWeight: FontWeight.w700,
    height: 1.25,
    letterSpacing: -0.5,
  );

  // ── Heading ────────────────────────────────────────────────────────────────
  /// Screen title — "What's your name?".
  static const TextStyle headingLarge = TextStyle(
    fontSize: 28,
    fontWeight: FontWeight.w700,
    height: 1.3,
    letterSpacing: -0.25,
  );

  /// Section heading within a screen.
  static const TextStyle headingMedium = TextStyle(
    fontSize: 24,
    fontWeight: FontWeight.w700,
    height: 1.35,
    letterSpacing: -0.15,
  );

  /// Card or group heading.
  static const TextStyle headingSmall = TextStyle(
    fontSize: 20,
    fontWeight: FontWeight.w600,
    height: 1.4,
    letterSpacing: 0,
  );

  // ── Title ──────────────────────────────────────────────────────────────────
  /// List-row title.
  static const TextStyle title = TextStyle(
    fontSize: 18,
    fontWeight: FontWeight.w600,
    height: 1.4,
    letterSpacing: 0,
  );

  // ── Body ───────────────────────────────────────────────────────────────────
  /// The primary reading line. 18 pt — the top of the SF-01 range, because the primary
  /// cohort is senior users.
  static const TextStyle bodyLarge = TextStyle(
    fontSize: 18,
    fontWeight: FontWeight.w400,
    height: 1.5,
    letterSpacing: 0,
  );

  /// Supporting copy. 16 pt — the SF-01 floor; nothing readable goes below this.
  static const TextStyle bodyMedium = TextStyle(
    fontSize: 16,
    fontWeight: FontWeight.w400,
    height: 1.5,
    letterSpacing: 0,
  );

  // ── Label ──────────────────────────────────────────────────────────────────
  /// Button label.
  static const TextStyle labelLarge = TextStyle(
    fontSize: 18,
    fontWeight: FontWeight.w600,
    height: 1.35,
    letterSpacing: 0.1,
  );

  /// Field label; navigation-bar label (DES-27 — icons are always paired with a label).
  static const TextStyle labelMedium = TextStyle(
    fontSize: 16,
    fontWeight: FontWeight.w600,
    height: 1.35,
    letterSpacing: 0.1,
  );

  /// The smallest label permitted. 14 pt — the caption floor.
  static const TextStyle labelSmall = TextStyle(
    fontSize: 14,
    fontWeight: FontWeight.w600,
    height: 1.35,
    letterSpacing: 0.2,
  );

  // ── Caption ────────────────────────────────────────────────────────────────
  /// Timestamps, helper text, the below-field error slot. 14 pt floor.
  static const TextStyle caption = TextStyle(
    fontSize: 14,
    fontWeight: FontWeight.w400,
    height: 1.45,
    letterSpacing: 0.1,
  );

  /// Every role in the scale, keyed by its documented name.
  ///
  /// The type-scale tests iterate this map, so a role added without a size, weight, line
  /// height or letter spacing that satisfies DES-17..20 fails the build instead of
  /// reaching a screen.
  static const Map<String, TextStyle> roles = <String, TextStyle>{
    'display': display,
    'headingLarge': headingLarge,
    'headingMedium': headingMedium,
    'headingSmall': headingSmall,
    'title': title,
    'bodyLarge': bodyLarge,
    'bodyMedium': bodyMedium,
    'labelLarge': labelLarge,
    'labelMedium': labelMedium,
    'labelSmall': labelSmall,
    'caption': caption,
  };

  /// The roles that carry body copy, and so must satisfy the SF-01 size floor and the
  /// SF-05 line-height floor.
  static const Set<String> bodyRoles = <String>{'bodyLarge', 'bodyMedium'};

  /// Builds the Material [TextTheme] from the scale.
  ///
  /// Material's slot names are not the TOR's role names, so the mapping is stated once,
  /// here, rather than guessed at each call site. Screens should prefer the named roles;
  /// the [TextTheme] exists so that Material's own widgets (dialogs, snackbars, the date
  /// picker) inherit the scale instead of falling back to defaults.
  static TextTheme textTheme(Color onSurface) {
    TextStyle s(TextStyle style) =>
        style.copyWith(color: onSurface, fontFamily: fontFamily);

    return TextTheme(
      displayLarge: s(display),
      displayMedium: s(headingLarge),
      displaySmall: s(headingMedium),
      headlineLarge: s(headingLarge),
      headlineMedium: s(headingMedium),
      headlineSmall: s(headingSmall),
      titleLarge: s(headingSmall),
      titleMedium: s(title),
      titleSmall: s(labelMedium),
      bodyLarge: s(bodyLarge),
      bodyMedium: s(bodyMedium),
      bodySmall: s(caption),
      labelLarge: s(labelLarge),
      labelMedium: s(labelMedium),
      labelSmall: s(labelSmall),
    );
  }
}

/// Text-colour roles.
///
/// Separated from [AppTypeScale] because a role's *size* is fixed by DES-17 while its
/// *colour* depends on the surface it sits on, and pairing the two in one constant is how
/// contrast failures get baked in.
class AppTextColors {
  const AppTextColors._();

  /// Headings and the primary reading line on light surfaces. 16.76:1 on white.
  static const Color onLight = AppPalette.deepPurple;

  /// Supporting copy on light surfaces. 7.99:1 on white.
  static const Color onLightMuted = AppSemanticColors.inkMuted;

  /// Text on royal purple and on the dark hero surface. 13.61:1 / 16.76:1.
  static const Color onBrand = AppPalette.white;

  /// Text on dark surfaces (legibility check only — see [AppDarkColors]).
  static const Color onDark = AppDarkColors.onSurface;

  /// Supporting copy on dark surfaces.
  static const Color onDarkMuted = AppDarkColors.onSurfaceMuted;
}
