import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_typography.dart';

/// The application theme, assembled entirely from tokens.
///
/// Nothing here introduces a value: every colour comes from [AppPalette],
/// [AppSemanticColors] or [AppDarkColors]; every size, radius and duration from
/// [AppSpacing], [AppRadius], [AppSizing], [AppElevation] or [AppMotion]. That is what
/// lets `scripts/mobile/design-token-gate.mjs` treat any literal outside
/// `lib/core/theme/` as a defect (DES-12).
///
/// Component themes are set here rather than per widget so that Material's own
/// surfaces — dialogs, snackbars, pickers, the keyboard's autofill bar — inherit the
/// brand instead of falling back to Material defaults on a screen nobody re-styled.
class AppTheme {
  const AppTheme._();

  /// The shipped appearance (Annex A / Annex A-2 are light-only).
  ///
  /// [fontFamily] defaults to [AppTypeScale.fontFamily], which is `null` — the platform
  /// default — while DES-16's licensed family is Annex E open item #12. The parameter
  /// exists so the evidence pack can be rendered in a real, named font (`flutter test`
  /// draws unresolved families as filled boxes) and so that confirming #12 has a tested
  /// path rather than an untested constant change.
  static ThemeData light({String? fontFamily}) {
    final ColorScheme scheme = _lightScheme();
    return _base(
      scheme,
      AppTextColors.onLight,
      AppTextColors.onLightMuted,
      QSemanticColors.light(),
      fontFamily ?? AppTypeScale.fontFamily,
    );
  }

  /// Dark appearance — **built and contrast-checked, not shipped.**
  ///
  /// See [AppDarkColors] and `written-notes.md` WN-008: no dark design is approved and
  /// open item #11 (dark-mode scope) is unanswered, so `themeProvider` pins the app to
  /// [light]. This exists so the SF-06 legibility proof FND-1 owes can be produced, and
  /// so that answering #11 is a one-line change rather than a theme project.
  static ThemeData dark({String? fontFamily}) {
    final ColorScheme scheme = _darkScheme();
    return _base(
      scheme,
      AppTextColors.onDark,
      AppTextColors.onDarkMuted,
      QSemanticColors.dark(),
      fontFamily ?? AppTypeScale.fontFamily,
    );
  }

  static ColorScheme _lightScheme() {
    return const ColorScheme.light(
      primary: AppPalette.royalPurple,
      onPrimary: AppPalette.white,
      primaryContainer: AppPalette.lavenderTint,
      onPrimaryContainer: AppPalette.deepPurple,
      secondary: AppPalette.magenta,
      onSecondary: AppPalette.white,
      secondaryContainer: AppPalette.lavender,
      onSecondaryContainer: AppPalette.deepPurple,
      tertiary: AppPalette.pink,
      onTertiary: AppPalette.white,
      error: AppSemanticColors.error,
      onError: AppPalette.white,
      errorContainer: AppSemanticColors.errorContainer,
      onErrorContainer: AppSemanticColors.error,
      surface: AppPalette.lavender,
      onSurface: AppTextColors.onLight,
      surfaceContainerLowest: AppPalette.white,
      surfaceContainerLow: AppPalette.white,
      surfaceContainer: AppPalette.lavenderTint,
      surfaceContainerHigh: AppPalette.lavender,
      surfaceContainerHighest: AppPalette.lavender,
      onSurfaceVariant: AppTextColors.onLightMuted,
      outline: AppSemanticColors.borderStrong,
      outlineVariant: AppSemanticColors.borderSubtle,
      inverseSurface: AppPalette.deepPurple,
      onInverseSurface: AppPalette.white,
      shadow: AppPalette.deepPurple,
    );
  }

  static ColorScheme _darkScheme() {
    return const ColorScheme.dark(
      primary: AppDarkColors.primary,
      onPrimary: AppPalette.deepPurple,
      primaryContainer: AppDarkColors.surfaceElevated,
      onPrimaryContainer: AppDarkColors.onSurface,
      secondary: AppDarkColors.accent,
      onSecondary: AppPalette.deepPurple,
      secondaryContainer: AppDarkColors.surfaceElevated,
      onSecondaryContainer: AppDarkColors.onSurface,
      tertiary: AppDarkColors.accent,
      onTertiary: AppPalette.deepPurple,
      error: AppDarkColors.error,
      onError: AppPalette.deepPurple,
      errorContainer: AppDarkColors.surfaceElevated,
      onErrorContainer: AppDarkColors.error,
      surface: AppDarkColors.surface,
      onSurface: AppDarkColors.onSurface,
      surfaceContainerLowest: AppDarkColors.surface,
      surfaceContainerLow: AppDarkColors.surfaceElevated,
      surfaceContainer: AppDarkColors.surfaceElevated,
      surfaceContainerHigh: AppDarkColors.surfaceElevated,
      surfaceContainerHighest: AppDarkColors.surfaceElevated,
      onSurfaceVariant: AppDarkColors.onSurfaceMuted,
      outline: AppDarkColors.borderStrong,
      outlineVariant: AppDarkColors.borderStrong,
      inverseSurface: AppPalette.white,
      onInverseSurface: AppPalette.deepPurple,
      shadow: AppPalette.deepPurple,
    );
  }

  static ThemeData _base(
    ColorScheme scheme,
    Color ink,
    Color inkMuted,
    QSemanticColors semantic,
    String? fontFamily,
  ) {
    // Built once, here, and every component theme below reads its text style from it.
    // Component themes that reached straight into AppTypeScale would keep the scale but
    // lose the family, which is exactly the bug that made half the evidence pack render
    // in the placeholder font.
    final TextTheme text = AppTypeScale.textTheme(
      ink,
    ).apply(fontFamily: fontFamily);

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      extensions: <ThemeExtension<dynamic>>[semantic],
      scaffoldBackgroundColor: scheme.surface,
      fontFamily: fontFamily,
      textTheme: text,

      // SF-10: Material's own tap targets obey the same 48 dp floor the component
      // library enforces, so a stock Material control dropped into a screen cannot
      // undercut the rule the measurement check verifies.
      materialTapTargetSize: MaterialTapTargetSize.padded,
      visualDensity: VisualDensity.standard,

      appBarTheme: AppBarTheme(
        backgroundColor: scheme.surface,
        foregroundColor: ink,
        elevation: AppElevation.none,
        scrolledUnderElevation: AppElevation.none,
        centerTitle: false,
        titleTextStyle: text.titleMedium,
      ),

      cardTheme: CardThemeData(
        color: scheme.surfaceContainerLow,
        elevation: AppElevation.card,
        margin: EdgeInsets.zero,
        shape: const RoundedRectangleBorder(borderRadius: AppRadius.lgAll),
        shadowColor: scheme.shadow,
      ),

      dividerTheme: DividerThemeData(
        color: scheme.outlineVariant,
        space: AppSpacing.md,
        thickness: 1,
      ),

      // DES-28: primary buttons are royal purple with a white label, full-width per the
      // approved design. `minimumSize` is width-unbounded so the caller controls width,
      // but height can never fall below the SF-10 floor.
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: scheme.primary,
          foregroundColor: scheme.onPrimary,
          disabledBackgroundColor: semantic.disabledSurface,
          disabledForegroundColor: semantic.disabledForeground,
          minimumSize: const Size(
            AppSizing.minTouchTarget,
            AppSizing.controlHeight,
          ),
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
          elevation: AppElevation.none,
          textStyle: text.labelLarge,
          shape: const RoundedRectangleBorder(borderRadius: AppRadius.pillAll),
        ),
      ),

      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: scheme.primary,
          disabledForegroundColor: semantic.disabledForeground,
          side: BorderSide(color: scheme.primary, width: 1.5),
          minimumSize: const Size(
            AppSizing.minTouchTarget,
            AppSizing.controlHeight,
          ),
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
          textStyle: text.labelLarge,
          shape: const RoundedRectangleBorder(borderRadius: AppRadius.pillAll),
        ),
      ),

      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: scheme.primary,
          disabledForegroundColor: semantic.disabledForeground,
          minimumSize: const Size(
            AppSizing.minTouchTarget,
            AppSizing.minTouchTarget,
          ),
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
          textStyle: text.labelLarge,
          shape: const RoundedRectangleBorder(borderRadius: AppRadius.pillAll),
        ),
      ),

      // The below-field error slot (FND-1 acceptance criteria) is the `errorStyle`
      // beneath the field, never a colour change alone — SF-07 forbids conveying state
      // by colour on its own.
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: scheme.surfaceContainerLowest,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.md,
        ),
        border: OutlineInputBorder(
          borderRadius: AppRadius.mdAll,
          borderSide: BorderSide(color: semantic.borderStrong),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: AppRadius.mdAll,
          borderSide: BorderSide(color: scheme.outline),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: AppRadius.mdAll,
          borderSide: BorderSide(color: scheme.primary, width: 2),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: AppRadius.mdAll,
          borderSide: BorderSide(color: scheme.error, width: 2),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: AppRadius.mdAll,
          borderSide: BorderSide(color: scheme.error, width: 2),
        ),
        disabledBorder: OutlineInputBorder(
          borderRadius: AppRadius.mdAll,
          borderSide: BorderSide(color: semantic.disabledForeground),
        ),
        labelStyle: text.labelMedium?.copyWith(color: inkMuted),
        floatingLabelStyle: text.labelMedium?.copyWith(color: scheme.primary),
        hintStyle: text.bodyMedium?.copyWith(color: inkMuted),
        helperStyle: text.bodySmall?.copyWith(color: inkMuted),
        errorStyle: text.bodySmall?.copyWith(color: scheme.error),
        // DES-20 / SF-03: at 200% scale an error, a helper line or even a placeholder
        // runs to several lines, and the field must grow rather than clip. Material
        // defaults every one of these to a single line, which truncates silently —
        // caught by the three-scale evidence test, not by review.
        errorMaxLines: 4,
        helperMaxLines: 4,
        hintMaxLines: 4,
      ),

      dialogTheme: DialogThemeData(
        backgroundColor: scheme.surfaceContainerLowest,
        elevation: AppElevation.raised,
        shape: const RoundedRectangleBorder(borderRadius: AppRadius.xlAll),
        titleTextStyle: text.headlineSmall,
        contentTextStyle: text.bodyMedium,
        insetPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.xl,
          vertical: AppSpacing.xl,
        ),
      ),

      // DES-27 / FR-NAV-02: labels are always shown. Icons alone are prohibited.
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: scheme.surfaceContainerLowest,
        elevation: AppElevation.raised,
        height: AppSizing.controlHeight + AppSpacing.md,
        indicatorColor: scheme.primaryContainer,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        labelTextStyle: WidgetStateProperty.resolveWith(
          (Set<WidgetState> states) => states.contains(WidgetState.selected)
              ? text.labelSmall?.copyWith(color: scheme.primary)
              : text.labelSmall?.copyWith(color: inkMuted),
        ),
        iconTheme: WidgetStateProperty.resolveWith(
          (Set<WidgetState> states) => IconThemeData(
            size: AppSizing.iconMd,
            color: states.contains(WidgetState.selected)
                ? scheme.primary
                : inkMuted,
          ),
        ),
      ),

      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: scheme.primary,
        linearTrackColor: scheme.surfaceContainerHighest,
        linearMinHeight: AppSizing.progressBarHeight,
      ),

      snackBarTheme: SnackBarThemeData(
        backgroundColor: scheme.inverseSurface,
        contentTextStyle: text.bodyMedium?.copyWith(
          color: scheme.onInverseSurface,
        ),
        behavior: SnackBarBehavior.floating,
        shape: const RoundedRectangleBorder(borderRadius: AppRadius.mdAll),
      ),

      iconTheme: IconThemeData(color: ink, size: AppSizing.iconMd),

      listTileTheme: ListTileThemeData(
        minVerticalPadding: AppSpacing.sm,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.xs,
        ),
        titleTextStyle: text.titleMedium,
        subtitleTextStyle: text.bodySmall?.copyWith(color: inkMuted),
        shape: const RoundedRectangleBorder(borderRadius: AppRadius.mdAll),
      ),
    );
  }
}
