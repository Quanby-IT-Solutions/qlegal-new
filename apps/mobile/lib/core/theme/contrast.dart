import 'dart:math' as math;
import 'dart:ui';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_typography.dart';

/// WCAG contrast arithmetic used by the centralized theme contract tests.
class Contrast {
  const Contrast._();

  static double relativeLuminance(Color color) {
    double channel(double component) {
      return component <= 0.04045
          ? component / 12.92
          : math.pow((component + 0.055) / 1.055, 2.4).toDouble();
    }

    return 0.2126 * channel(color.r) +
        0.7152 * channel(color.g) +
        0.0722 * channel(color.b);
  }

  static double ratio(Color first, Color second) {
    final double firstLuminance = relativeLuminance(first);
    final double secondLuminance = relativeLuminance(second);
    final double lighter = math.max(firstLuminance, secondLuminance);
    final double darker = math.min(firstLuminance, secondLuminance);
    return (lighter + 0.05) / (darker + 0.05);
  }

  static Color composite(Color foreground, Color background) {
    final double alpha = foreground.a;
    return Color.from(
      alpha: 1,
      red: foreground.r * alpha + background.r * (1 - alpha),
      green: foreground.g * alpha + background.g * (1 - alpha),
      blue: foreground.b * alpha + background.b * (1 - alpha),
    );
  }

  static bool meets(
    Color foreground,
    Color background,
    ContrastRequirement requirement,
  ) {
    return ratio(composite(foreground, background), background) >=
        requirement.minimumRatio;
  }
}

class TokenPairing {
  const TokenPairing({
    required this.name,
    required this.foreground,
    required this.background,
    required this.requirement,
    required this.usage,
  });

  final String name;
  final Color foreground;
  final Color background;
  final ContrastRequirement requirement;
  final String usage;

  double get measuredRatio =>
      Contrast.ratio(Contrast.composite(foreground, background), background);

  bool get passes => measuredRatio >= requirement.minimumRatio;
}

/// Every NotarioPH light-appearance pairing rendered by the themed primitives.
const List<TokenPairing> tokenPairings = <TokenPairing>[
  TokenPairing(
    name: 'textPrimary on white',
    foreground: AppTextColors.onLightPrimary,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Headings and trust-leading text on cards',
  ),
  TokenPairing(
    name: 'textPrimary on warmGray',
    foreground: AppTextColors.onLightPrimary,
    background: AppPalette.warmGray,
    requirement: ContrastRequirement.normalText,
    usage: 'Screen headings on the page background',
  ),
  TokenPairing(
    name: 'textPrimary on lightBlue',
    foreground: AppTextColors.onLightPrimary,
    background: AppPalette.lightBlue,
    requirement: ContrastRequirement.normalText,
    usage: 'Headings on information panels',
  ),
  TokenPairing(
    name: 'textBody on white',
    foreground: AppTextColors.onLight,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Body copy on cards and forms',
  ),
  TokenPairing(
    name: 'textBody on warmGray',
    foreground: AppTextColors.onLight,
    background: AppPalette.warmGray,
    requirement: ContrastRequirement.normalText,
    usage: 'Body copy on page backgrounds',
  ),
  TokenPairing(
    name: 'textSecondary on white',
    foreground: AppTextColors.onLightMuted,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Hints and secondary metadata',
  ),
  TokenPairing(
    name: 'textSecondary on warmGray',
    foreground: AppTextColors.onLightMuted,
    background: AppPalette.warmGray,
    requirement: ContrastRequirement.normalText,
    usage: 'Secondary metadata on page backgrounds',
  ),
  TokenPairing(
    name: 'white on royalBlue',
    foreground: AppPalette.white,
    background: AppPalette.royalBlue,
    requirement: ContrastRequirement.normalText,
    usage: 'Primary action labels',
  ),
  TokenPairing(
    name: 'white on navy',
    foreground: AppPalette.white,
    background: AppPalette.navy,
    requirement: ContrastRequirement.normalText,
    usage: 'Pressed actions and approved authority surfaces',
  ),
  TokenPairing(
    name: 'royalBlue on white',
    foreground: AppPalette.royalBlue,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Links, secondary actions and selected navigation',
  ),
  TokenPairing(
    name: 'royalBlue on warmGray',
    foreground: AppPalette.royalBlue,
    background: AppPalette.warmGray,
    requirement: ContrastRequirement.normalText,
    usage: 'Links and actions on the page background',
  ),
  TokenPairing(
    name: 'info on infoContainer',
    foreground: AppSemanticColors.info,
    background: AppSemanticColors.infoContainer,
    requirement: ContrastRequirement.normalText,
    usage: 'Information badge and panel content',
  ),
  TokenPairing(
    name: 'success on successContainer',
    foreground: AppSemanticColors.success,
    background: AppSemanticColors.successContainer,
    requirement: ContrastRequirement.normalText,
    usage: 'Success badge content',
  ),
  TokenPairing(
    name: 'warning on warningContainer',
    foreground: AppSemanticColors.warning,
    background: AppSemanticColors.warningContainer,
    requirement: ContrastRequirement.normalText,
    usage: 'Warning badge and connectivity banner content',
  ),
  TokenPairing(
    name: 'error on errorContainer',
    foreground: AppSemanticColors.error,
    background: AppSemanticColors.errorContainer,
    requirement: ContrastRequirement.normalText,
    usage: 'Error badge and inline error content',
  ),
  TokenPairing(
    name: 'error on white',
    foreground: AppSemanticColors.error,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Field errors and destructive labels',
  ),
  TokenPairing(
    name: 'white on error',
    foreground: AppPalette.white,
    background: AppSemanticColors.error,
    requirement: ContrastRequirement.normalText,
    usage: 'Destructive action labels',
  ),
  TokenPairing(
    name: 'disabledForeground on disabledSurface',
    foreground: AppSemanticColors.disabledForeground,
    background: AppSemanticColors.disabledSurface,
    requirement: ContrastRequirement.nonText,
    usage: 'Disabled control labels and icons',
  ),
  TokenPairing(
    name: 'disabledForeground on white',
    foreground: AppSemanticColors.disabledForeground,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Disabled reasons',
  ),
  TokenPairing(
    name: 'borderStrong on white',
    foreground: AppSemanticColors.borderStrong,
    background: AppPalette.white,
    requirement: ContrastRequirement.nonText,
    usage: 'Resting control boundaries',
  ),
  TokenPairing(
    name: 'focusRing on white',
    foreground: AppSemanticColors.focusRing,
    background: AppPalette.white,
    requirement: ContrastRequirement.nonText,
    usage: 'Focused control boundaries',
  ),
  TokenPairing(
    name: 'focusRing on lightBlue',
    foreground: AppSemanticColors.focusRing,
    background: AppPalette.lightBlue,
    requirement: ContrastRequirement.nonText,
    usage: 'Focus boundary on selected soft surfaces',
  ),
  TokenPairing(
    name: 'borderSubtle on white',
    foreground: AppSemanticColors.borderSubtle,
    background: AppPalette.white,
    requirement: ContrastRequirement.decorative,
    usage: 'Decorative dividers and quiet surface separation',
  ),
];

/// Contrast-check pairings for the unreachable navy-based dark theme.
const List<TokenPairing> darkTokenPairings = <TokenPairing>[
  TokenPairing(
    name: 'onSurface on darkSurface',
    foreground: AppDarkColors.onSurface,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Headings and body copy',
  ),
  TokenPairing(
    name: 'onSurface on darkSurfaceElevated',
    foreground: AppDarkColors.onSurface,
    background: AppDarkColors.surfaceElevated,
    requirement: ContrastRequirement.normalText,
    usage: 'Copy on raised surfaces',
  ),
  TokenPairing(
    name: 'onSurfaceMuted on darkSurface',
    foreground: AppDarkColors.onSurfaceMuted,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Supporting copy',
  ),
  TokenPairing(
    name: 'darkPrimary on darkSurface',
    foreground: AppDarkColors.primary,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Primary actions and active navigation',
  ),
  TokenPairing(
    name: 'navy on darkPrimary',
    foreground: AppPalette.navy,
    background: AppDarkColors.primary,
    requirement: ContrastRequirement.normalText,
    usage: 'Filled action labels',
  ),
  TokenPairing(
    name: 'darkAccent on darkSurface',
    foreground: AppDarkColors.accent,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Restrained accent content',
  ),
  TokenPairing(
    name: 'darkSuccess on darkSurface',
    foreground: AppDarkColors.success,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Success content',
  ),
  TokenPairing(
    name: 'darkError on darkSurface',
    foreground: AppDarkColors.error,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Error content',
  ),
  TokenPairing(
    name: 'darkWarning on darkSurface',
    foreground: AppDarkColors.warning,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Warning content',
  ),
  TokenPairing(
    name: 'darkInfo on darkSurface',
    foreground: AppDarkColors.info,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Information content',
  ),
  TokenPairing(
    name: 'darkBorderStrong on darkSurface',
    foreground: AppDarkColors.borderStrong,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.nonText,
    usage: 'Control and focus boundaries',
  ),
];
