import 'dart:math' as math;
import 'dart:ui';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_typography.dart';

/// WCAG 2.1 contrast arithmetic (SF-06, DES-14).
///
/// SF-06 makes AA contrast a contractual acceptance criterion and DES-14 requires every
/// foreground/background combination *in use* to be verified. "Verified" has to mean
/// computed: a reviewer cannot eyeball 4.5:1. This is the computation, and
/// `test/core/theme/contrast_report_test.dart` runs it over [tokenPairings] on every test
/// run, so a token change that breaks a pairing fails the build rather than surfacing at
/// the QA-2 accessibility gate.
class Contrast {
  const Contrast._();

  /// WCAG 2.1 relative luminance.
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

  /// WCAG 2.1 contrast ratio, always ≥ 1.0 and order-independent.
  static double ratio(Color a, Color b) {
    final double la = relativeLuminance(a);
    final double lb = relativeLuminance(b);
    final double lighter = math.max(la, lb);
    final double darker = math.min(la, lb);
    return (lighter + 0.05) / (darker + 0.05);
  }

  /// Composites a translucent [foreground] over an opaque [background].
  ///
  /// A ratio computed against a translucent colour is meaningless — what the user sees is
  /// the composite. Any pairing that uses opacity must be flattened through here first.
  static Color composite(Color foreground, Color background) {
    final double a = foreground.a;
    return Color.from(
      alpha: 1,
      red: foreground.r * a + background.r * (1 - a),
      green: foreground.g * a + background.g * (1 - a),
      blue: foreground.b * a + background.b * (1 - a),
    );
  }

  /// Whether [foreground] on [background] meets the threshold for [requirement].
  static bool meets(
    Color foreground,
    Color background,
    ContrastRequirement requirement,
  ) {
    return ratio(composite(foreground, background), background) >=
        requirement.minimumRatio;
  }
}

/// One foreground/background combination that the app actually renders.
///
/// DES-14 scopes the obligation to combinations "in use", so the register is a list of
/// real pairings rather than a cross-product of every token against every other — a
/// cross-product would report failures for combinations no screen produces and bury the
/// ones that matter.
class TokenPairing {
  const TokenPairing({
    required this.name,
    required this.foreground,
    required this.background,
    required this.requirement,
    required this.usage,
  });

  /// Token names, as `foreground on background`.
  final String name;

  final Color foreground;
  final Color background;

  /// The threshold this pairing must clear, given how it is used.
  final ContrastRequirement requirement;

  /// Where the pairing appears, so a failure points at something fixable.
  final String usage;

  double get measuredRatio =>
      Contrast.ratio(Contrast.composite(foreground, background), background);

  bool get passes => measuredRatio >= requirement.minimumRatio;
}

/// Every token pairing the component library renders, light appearance.
///
/// This is the SF-06 / DES-14 evidence set. Adding a component that introduces a new
/// pairing means adding it here; the design-token gate cannot detect a *missing* entry,
/// so the rule is stated in `docs/design/D-03-design-specification.md` §5 and checked at
/// review.
const List<TokenPairing> tokenPairings = <TokenPairing>[
  // ── Body and heading text ────────────────────────────────────────────────
  TokenPairing(
    name: 'inkOnLight on white',
    foreground: AppTextColors.onLight,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Headings and body copy on cards',
  ),
  TokenPairing(
    name: 'inkOnLight on lavender',
    foreground: AppTextColors.onLight,
    background: AppPalette.lavender,
    requirement: ContrastRequirement.normalText,
    usage: 'Headings and body copy on the page background',
  ),
  TokenPairing(
    name: 'inkOnLight on lavenderTint',
    foreground: AppTextColors.onLight,
    background: AppPalette.lavenderTint,
    requirement: ContrastRequirement.normalText,
    usage: 'Headings and body copy on alternate sections',
  ),
  TokenPairing(
    name: 'inkMuted on white',
    foreground: AppTextColors.onLightMuted,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Supporting copy and helper text on cards',
  ),
  TokenPairing(
    name: 'inkMuted on lavender',
    foreground: AppTextColors.onLightMuted,
    background: AppPalette.lavender,
    requirement: ContrastRequirement.normalText,
    usage: 'Supporting copy on the page background',
  ),

  // ── Brand ────────────────────────────────────────────────────────────────
  TokenPairing(
    name: 'white on royalPurple',
    foreground: AppPalette.white,
    background: AppPalette.royalPurple,
    requirement: ContrastRequirement.normalText,
    usage: 'Primary button label (DES-28)',
  ),
  TokenPairing(
    name: 'white on deepPurple',
    foreground: AppPalette.white,
    background: AppPalette.deepPurple,
    requirement: ContrastRequirement.normalText,
    usage: 'Hero card and data-security banner copy',
  ),
  TokenPairing(
    name: 'royalPurple on white',
    foreground: AppPalette.royalPurple,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Secondary button label, links, active nav-bar item',
  ),
  TokenPairing(
    name: 'royalPurple on lavender',
    foreground: AppPalette.royalPurple,
    background: AppPalette.lavender,
    requirement: ContrastRequirement.normalText,
    usage: 'Links and tertiary actions on the page background',
  ),
  TokenPairing(
    name: 'magenta on white',
    foreground: AppPalette.magenta,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Accent text and the brand wordmark',
  ),
  TokenPairing(
    name: 'magenta on lavender',
    foreground: AppPalette.magenta,
    background: AppPalette.lavender,
    requirement: ContrastRequirement.normalText,
    usage: 'Accent text on the page background',
  ),

  // ── Pink: restricted, not failing (WN-005 / WN-007, DES-14) ──────────────
  TokenPairing(
    name: 'pink on white',
    foreground: AppPalette.pink,
    background: AppPalette.white,
    requirement: AppColorUse.pink,
    usage:
        'Gradient terminal stop and large accent text only — never normal body copy',
  ),
  TokenPairing(
    name: 'pink on lavender',
    foreground: AppPalette.pink,
    background: AppPalette.lavender,
    requirement: AppColorUse.pink,
    usage: 'Gradient terminal stop on the page background',
  ),
  TokenPairing(
    name: 'pink on deepPurple',
    foreground: AppPalette.pink,
    background: AppPalette.deepPurple,
    requirement: AppColorUse.pink,
    usage: 'Gradient terminal stop on the hero surface',
  ),

  // ── Semantic (proposed under DES-13 — WN-007) ────────────────────────────
  TokenPairing(
    name: 'success on white',
    foreground: AppSemanticColors.success,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Completed status text and checkmark guidance list',
  ),
  TokenPairing(
    name: 'success on successContainer',
    foreground: AppSemanticColors.success,
    background: AppSemanticColors.successContainer,
    requirement: ContrastRequirement.normalText,
    usage: 'Success badge',
  ),
  TokenPairing(
    name: 'error on white',
    foreground: AppSemanticColors.error,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Below-field error slot; destructive verb',
  ),
  TokenPairing(
    name: 'error on errorContainer',
    foreground: AppSemanticColors.error,
    background: AppSemanticColors.errorContainer,
    requirement: ContrastRequirement.normalText,
    usage: 'Error badge and inline error surface',
  ),
  TokenPairing(
    name: 'white on error',
    foreground: AppPalette.white,
    background: AppSemanticColors.error,
    requirement: ContrastRequirement.normalText,
    usage: 'Destructive confirmation button label',
  ),
  TokenPairing(
    name: 'warning on white',
    foreground: AppSemanticColors.warning,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'Attention status text',
  ),
  TokenPairing(
    name: 'warning on warningContainer',
    foreground: AppSemanticColors.warning,
    background: AppSemanticColors.warningContainer,
    requirement: ContrastRequirement.normalText,
    usage:
        'Warning badge; the connectivity banner title and body (QConnectivityBanner)',
  ),

  // ── Disabled (SF-08) ─────────────────────────────────────────────────────
  TokenPairing(
    name: 'disabledForeground on disabledSurface',
    foreground: AppSemanticColors.disabledForeground,
    background: AppSemanticColors.disabledSurface,
    requirement: ContrastRequirement.nonText,
    usage:
        'Disabled control label — SF-08 requires disabled controls to stay legible',
  ),
  TokenPairing(
    name: 'disabledForeground on white',
    foreground: AppSemanticColors.disabledForeground,
    background: AppPalette.white,
    requirement: ContrastRequirement.normalText,
    usage: 'The explanatory reason shown beneath a disabled control (SF-08)',
  ),

  // ── Non-text UI ──────────────────────────────────────────────────────────
  TokenPairing(
    name: 'borderStrong on white',
    foreground: AppSemanticColors.borderStrong,
    background: AppPalette.white,
    requirement: ContrastRequirement.nonText,
    usage: 'Input outline, selected state, focus ring',
  ),
  TokenPairing(
    name: 'borderStrong on lavender',
    foreground: AppSemanticColors.borderStrong,
    background: AppPalette.lavender,
    requirement: ContrastRequirement.nonText,
    usage: 'Input outline on the page background',
  ),
  TokenPairing(
    name: 'royalPurple on lavenderTint',
    foreground: AppPalette.royalPurple,
    background: AppPalette.lavenderTint,
    requirement: ContrastRequirement.nonText,
    usage: 'Icons inside tinted icon wells',
  ),
  TokenPairing(
    name: 'borderSubtle on white',
    foreground: AppSemanticColors.borderSubtle,
    background: AppPalette.white,
    requirement: ContrastRequirement.decorative,
    usage:
        'Decorative divider only — carries no meaning, so SF-06 does not apply (SF-07)',
  ),
];

/// The dark-appearance pairings, checked but **not shipped** (open item #11).
///
/// Listed separately so the report says plainly which set is contractual today and which
/// is the legibility proof FND-1 owes regardless of how #11 is answered.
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
    usage: 'Copy on raised cards',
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
    usage: 'Primary action label and active nav item',
  ),
  TokenPairing(
    name: 'deepPurple on darkPrimary',
    foreground: AppPalette.deepPurple,
    background: AppDarkColors.primary,
    requirement: ContrastRequirement.normalText,
    usage: 'Filled primary button label',
  ),
  TokenPairing(
    name: 'darkAccent on darkSurface',
    foreground: AppDarkColors.accent,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Accent text',
  ),
  TokenPairing(
    name: 'darkSuccess on darkSurface',
    foreground: AppDarkColors.success,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Completed status',
  ),
  TokenPairing(
    name: 'darkError on darkSurface',
    foreground: AppDarkColors.error,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Error copy',
  ),
  TokenPairing(
    name: 'darkWarning on darkSurface',
    foreground: AppDarkColors.warning,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.normalText,
    usage: 'Attention copy',
  ),
  TokenPairing(
    name: 'darkWarning on darkSurfaceElevated',
    foreground: AppDarkColors.warning,
    background: AppDarkColors.surfaceElevated,
    requirement: ContrastRequirement.normalText,
    usage:
        'Connectivity banner title and body — `warningContainer` resolves to '
        '`surfaceElevated` in the dark appearance, so this is a distinct pairing from '
        'the one above and was the entry missing when QA-FND-1 measured 1.15:1 there',
  ),
  TokenPairing(
    name: 'darkBorderStrong on darkSurface',
    foreground: AppDarkColors.borderStrong,
    background: AppDarkColors.surface,
    requirement: ContrastRequirement.nonText,
    usage: 'Input outline and focus ring',
  ),
];
