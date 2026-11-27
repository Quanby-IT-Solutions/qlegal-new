import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';

/// NotarioPH typography roles from `apps/mobile/DESIGN.md` section 3.
class AppTypeScale {
  const AppTypeScale._();

  /// Sizes below the 14 pt floor of the scale, for the compact ENP portal layout (PAL-130).
  ///
  /// The ENP screens were built denser than the client app: badges and chart axes at 10,
  /// tab and caption text at 12. Naming them keeps those screens as they were drawn, where
  /// folding them onto [caption] made chips and tab labels visibly larger and wrapped a tab.
  static const double sizeMicro = 10;
  static const double sizeCompact = 12;

  static const String fontFamily = 'Montserrat';

  static const TextStyle display = TextStyle(
    fontSize: 40,
    fontWeight: FontWeight.w700,
    height: 48 / 40,
    letterSpacing: 0,
  );

  static const TextStyle headingLarge = TextStyle(
    fontSize: 32,
    fontWeight: FontWeight.w700,
    height: 40 / 32,
    letterSpacing: 0,
  );

  static const TextStyle headingMedium = TextStyle(
    fontSize: 24,
    fontWeight: FontWeight.w600,
    height: 32 / 24,
    letterSpacing: 0,
  );

  static const TextStyle headingSmall = TextStyle(
    fontSize: 18,
    fontWeight: FontWeight.w600,
    height: 26 / 18,
    letterSpacing: 0,
  );

  static const TextStyle title = headingSmall;

  /// Existing senior-user reading role retained at 18/27.
  static const TextStyle bodyLarge = TextStyle(
    fontSize: 18,
    fontWeight: FontWeight.w400,
    height: 27 / 18,
    letterSpacing: 0,
  );

  static const TextStyle bodyMedium = TextStyle(
    fontSize: 16,
    fontWeight: FontWeight.w400,
    height: 24 / 16,
    letterSpacing: 0,
  );

  static const TextStyle bodyEmphasized = TextStyle(
    fontSize: 16,
    fontWeight: FontWeight.w600,
    height: 24 / 16,
    letterSpacing: 0,
  );

  static const TextStyle labelLarge = TextStyle(
    fontSize: 16,
    fontWeight: FontWeight.w600,
    height: 20 / 16,
    letterSpacing: 0,
  );

  static const TextStyle labelMedium = TextStyle(
    fontSize: 14,
    fontWeight: FontWeight.w500,
    height: 20 / 14,
    letterSpacing: 0,
  );

  static const TextStyle labelSmall = labelMedium;

  /// Medium, not regular: caption text is drawn in the muted ink, and at 14 px a regular
  /// stroke antialiases to well under AA contrast against the warm-grey surface even though
  /// the ink itself passes (AC-A-02, QA 2026-11-28).
  static const TextStyle caption = TextStyle(
    fontSize: 14,
    fontWeight: FontWeight.w500,
    height: 20 / 14,
    letterSpacing: 0,
  );

  /// The reach line above an entry-screen headline — "ANYWHERE IN THE PHILIPPINES".
  ///
  /// **The capitals and the tracking are the role, not the string.** The catalogue stores
  /// the phrase in sentence case (`onbWelcomeEyebrow`) and the screen renders it in
  /// capitals, so a locale written in a script that has no capitals is never asked for
  /// them. Widely tracked because capitals set solid read as a block; the spacing is what
  /// turns them back into words.
  ///
  /// Sized at the 14 pt floor rather than below it: SF-01 admits no smaller readable text,
  /// and an eyebrow is read, not decoration.
  static const TextStyle eyebrow = TextStyle(
    fontSize: 14,
    fontWeight: FontWeight.w600,
    height: 20 / 14,
    letterSpacing: 2.8,
  );

  static const Map<String, TextStyle> roles = <String, TextStyle>{
    'display': display,
    'headingLarge': headingLarge,
    'headingMedium': headingMedium,
    'headingSmall': headingSmall,
    'title': title,
    'bodyLarge': bodyLarge,
    'bodyMedium': bodyMedium,
    'bodyEmphasized': bodyEmphasized,
    'labelLarge': labelLarge,
    'labelMedium': labelMedium,
    'labelSmall': labelSmall,
    'caption': caption,
    'eyebrow': eyebrow,
  };

  static const Set<String> bodyRoles = <String>{
    'bodyLarge',
    'bodyMedium',
    'bodyEmphasized',
  };

  /// Builds Material's slots while preserving the existing positional ink API.
  static TextTheme textTheme(
    Color onSurface, {
    Color? headingColor,
    Color? secondaryColor,
  }) {
    final Color headingInk = headingColor ?? onSurface;
    final Color secondaryInk = secondaryColor ?? onSurface;

    TextStyle role(TextStyle style, Color color) =>
        style.copyWith(color: color, fontFamily: fontFamily);

    return TextTheme(
      displayLarge: role(display, headingInk),
      displayMedium: role(headingLarge, headingInk),
      displaySmall: role(headingMedium, headingInk),
      headlineLarge: role(headingLarge, headingInk),
      headlineMedium: role(headingMedium, headingInk),
      headlineSmall: role(headingSmall, headingInk),
      titleLarge: role(headingSmall, headingInk),
      titleMedium: role(title, headingInk),
      titleSmall: role(labelMedium, onSurface),
      bodyLarge: role(bodyLarge, onSurface),
      bodyMedium: role(bodyMedium, onSurface),
      bodySmall: role(caption, secondaryInk),
      labelLarge: role(labelLarge, onSurface),
      labelMedium: role(labelMedium, onSurface),
      labelSmall: role(labelSmall, secondaryInk),
    );
  }
}

class AppTextColors {
  const AppTextColors._();

  static const Color onLightPrimary = AppSemanticColors.textPrimary;
  static const Color onLight = AppSemanticColors.textBody;
  static const Color onLightMuted = AppSemanticColors.textSecondary;
  static const Color onBrand = AppPalette.white;
  static const Color onDark = AppDarkColors.onSurface;
  static const Color onDarkMuted = AppDarkColors.onSurfaceMuted;
}
