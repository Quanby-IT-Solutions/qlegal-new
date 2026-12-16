import 'package:flutter/material.dart';

/// NotarioPH core brand colours from `apps/mobile/DESIGN.md` section 2.
class AppPalette {
  const AppPalette._();

  static const Color navy = Color(0xFF0B2A68);
  static const Color royalBlue = Color(0xFF2455CE);
  static const Color accentRed = Color(0xFFD71920);
  static const Color lightBlue = Color(0xFFE8F1FF);
  static const Color warmGray = Color(0xFFEEF1F6);
  static const Color darkGray = Color(0xFF3A3F4B);
  static const Color white = Color(0xFFFFFFFF);

  /// The meeting stage and its control bar, as web's compact stage.
  static const Color black = Color(0xFF000000);
  static const Color campaignSand = Color(0xFFFFF7E6);
}

/// Semantic and supporting colours from `apps/mobile/DESIGN.md` section 2.
class AppSemanticColors {
  const AppSemanticColors._();

  static const Color success = Color(0xFF15803D);
  static const Color successContainer = Color(0xFFECFDF3);
  static const Color warning = Color(0xFFB45309);
  static const Color warningContainer = Color(0xFFFFF7ED);
  static const Color error = Color(0xFFB42318);
  static const Color errorContainer = Color(0xFFFEF3F2);
  static const Color info = Color(0xFF2455CE);
  static const Color infoContainer = Color(0xFFE8F1FF);
  static const Color textPrimary = Color(0xFF0B2A68);
  static const Color textBody = Color(0xFF3A3F4B);
  static const Color textSecondary = Color(0xFF3F4A5A);
  static const Color disabledForeground = Color(0xFF667085);
  static const Color disabledSurface = Color(0xFFE4E7EC);
  static const Color borderStrong = Color(0xFF64748B);
  static const Color borderSubtle = Color(0xFFE6EAF2);
  static const Color focusRing = Color(0xFF2455CE);

  /// Authority-navy modal scrim at the approved 56 percent opacity.
  static const Color scrim = Color(0x8F0B2A68);

  /// Document-domain ink, independent of the display theme.
  static const Color signatureInk = Color(0xFF1A1420);

  /// The dark modules of a QR code a person scans off this screen (IEN-7). Pure black on
  /// [AppPalette.white]: maximum contrast, and the same in any appearance.
  static const Color scanInk = Color(0xFF000000);
}

/// Neutral surfaces of the ENP / client redesign (ENP spec §1.1, §1.2).
///
/// Only the greys are new. Primary, navy ink and the semantic colours stay as above. These
/// feed the light `ColorScheme` roles in `AppTheme`; widgets read the roles, not these.
class AppSurfaces {
  const AppSurfaces._();

  /// Soft card, grouped list, search field, idle chip: `surfaceContainer`.
  static const Color softCard = Color(0xFFF3F3F3);

  /// Quiet sub-panel and skeleton base: `surfaceContainerLow`.
  static const Color quiet = Color(0xFFF8F8F8);

  /// Pressed state and progress track: `surfaceContainerHigh`.
  static const Color pressed = Color(0xFFEDEDED);

  /// Hairline divider: `outlineVariant`. Decoration only.
  static const Color hairline = Color(0xFFDCDCDC);

  /// Form-field error border, icon and text (7.3:1 on white).
  static const Color formError = Color(0xFFB00020);
}

/// Contrast-check colours only. No NotarioPH dark appearance is shipped.
class AppDarkColors {
  const AppDarkColors._();

  static const Color surface = AppPalette.navy;
  static const Color surfaceElevated = Color(0xFF173B75);
  static const Color onSurface = AppPalette.white;
  static const Color onSurfaceMuted = Color(0xFFD9E6FA);
  static const Color primary = AppPalette.lightBlue;
  static const Color accent = AppPalette.campaignSand;
  static const Color success = Color(0xFF86EFAC);
  static const Color error = Color(0xFFFCA5A5);
  static const Color warning = Color(0xFFFCD34D);
  static const Color info = Color(0xFFBFDBFE);
  static const Color borderStrong = Color(0xFFAFC8EB);
}

/// Restrained compatibility treatments for callers that still accept a gradient.
class AppGradients {
  const AppGradients._();

  /// Operational progress remains a flat action-blue treatment.
  static const LinearGradient operationalAction = LinearGradient(
    begin: Alignment.centerLeft,
    end: Alignment.centerRight,
    colors: <Color>[AppPalette.royalBlue, AppPalette.royalBlue],
    stops: <double>[0.0, 1.0],
  );

  /// Reserved for approved brand-entry or authority surfaces, not legal operations.
  static const LinearGradient brandAuthority = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: <Color>[AppPalette.navy, AppPalette.royalBlue],
    stops: <double>[0.0, 1.0],
  );

  @Deprecated('Use AppGradients.operationalAction.')
  static const LinearGradient brand = operationalAction;

  @Deprecated(
    'Use AppGradients.brandAuthority only on approved trust surfaces.',
  )
  static const LinearGradient heroSurface = brandAuthority;
}

enum ContrastRequirement {
  normalText(4.5),
  largeText(3.0),
  nonText(3.0),
  decorative(1.0);

  const ContrastRequirement(this.minimumRatio);

  final double minimumRatio;
}

/// Usage constraints for brand accents that are not semantic state colours.
class AppColorUse {
  const AppColorUse._();

  static const ContrastRequirement accentRed = ContrastRequirement.decorative;
}
