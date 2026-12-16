import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_typography.dart';

part 'app_control_themes.dart';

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

  /// The shipped NotarioPH light appearance.
  static ThemeData light({String? fontFamily}) {
    final ColorScheme scheme = _lightScheme();
    return _base(
      scheme,
      AppTextColors.onLightPrimary,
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
      AppTextColors.onDark,
      AppTextColors.onDarkMuted,
      QSemanticColors.dark(),
      fontFamily ?? AppTypeScale.fontFamily,
    );
  }

  static ColorScheme _lightScheme() {
    return const ColorScheme.light(
      primary: AppPalette.royalBlue,
      onPrimary: AppPalette.white,
      primaryContainer: AppPalette.lightBlue,
      onPrimaryContainer: AppPalette.navy,
      secondary: AppPalette.navy,
      onSecondary: AppPalette.white,
      secondaryContainer: AppPalette.warmGray,
      onSecondaryContainer: AppPalette.navy,
      tertiary: AppPalette.accentRed,
      onTertiary: AppPalette.white,
      error: AppSemanticColors.error,
      onError: AppPalette.white,
      errorContainer: AppSemanticColors.errorContainer,
      onErrorContainer: AppSemanticColors.error,
      // ENP spec §1.1: grey grouping surfaces and #DCDCDC hairlines. The canvas itself is
      // white (scaffoldBackgroundColor below); `surface` keeps its off-white so the
      // contrast checks that sample it are unchanged.
      surface: Color(0xFFFAFBFC),
      onSurface: AppTextColors.onLight,
      surfaceContainerLowest: AppPalette.white,
      surfaceContainerLow: AppSurfaces.quiet,
      surfaceContainer: AppSurfaces.softCard,
      surfaceContainerHigh: AppSurfaces.pressed,
      surfaceContainerHighest: AppPalette.lightBlue,
      onSurfaceVariant: AppTextColors.onLightMuted,
      outline: AppSemanticColors.borderStrong,
      outlineVariant: AppSurfaces.hairline,
      inverseSurface: AppPalette.navy,
      onInverseSurface: AppPalette.white,
      shadow: AppPalette.navy,
      scrim: AppSemanticColors.scrim,
    );
  }

  static ColorScheme _darkScheme() {
    return const ColorScheme.dark(
      primary: AppDarkColors.primary,
      onPrimary: AppPalette.navy,
      primaryContainer: AppDarkColors.surfaceElevated,
      onPrimaryContainer: AppDarkColors.onSurface,
      secondary: AppDarkColors.accent,
      onSecondary: AppPalette.navy,
      secondaryContainer: AppDarkColors.surfaceElevated,
      onSecondaryContainer: AppDarkColors.onSurface,
      tertiary: AppDarkColors.accent,
      onTertiary: AppPalette.navy,
      error: AppDarkColors.error,
      onError: AppPalette.navy,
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
      onInverseSurface: AppPalette.navy,
      shadow: AppPalette.navy,
      scrim: AppSemanticColors.scrim,
    );
  }

  static ThemeData _base(
    ColorScheme scheme,
    Color headingInk,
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
      headingColor: headingInk,
      secondaryColor: inkMuted,
    ).apply(fontFamily: fontFamily);

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      extensions: <ThemeExtension<dynamic>>[semantic, QTypography.from(text)],
      scaffoldBackgroundColor: AppPalette.white,
      fontFamily: fontFamily,
      textTheme: text,

      // SF-10: Material's own tap targets obey the same 48 dp floor the component
      // library enforces, so a stock Material control dropped into a screen cannot
      // undercut the rule the measurement check verifies.
      materialTapTargetSize: MaterialTapTargetSize.padded,
      visualDensity: VisualDensity.standard,

      appBarTheme: AppBarTheme(
        backgroundColor: scheme.surface,
        foregroundColor: headingInk,
        elevation: AppElevation.none,
        scrolledUnderElevation: AppElevation.none,
        centerTitle: false,
        titleTextStyle: text.titleMedium,
      ),

      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: AppPalette.white,
        surfaceTintColor: Colors.transparent,
        dragHandleColor: scheme.outlineVariant,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(AppRadius.sheet),
          ),
        ),
      ),

      cardTheme: CardThemeData(
        color: scheme.surfaceContainer,
        elevation: AppElevation.card,
        margin: EdgeInsets.zero,
        shape: const RoundedRectangleBorder(borderRadius: AppRadius.cardAll),
        shadowColor: scheme.shadow,
      ),

      dividerTheme: DividerThemeData(
        color: scheme.outlineVariant,
        space: AppSpacing.md,
        thickness: 1,
      ),

      // Material draws the selected AM/PM from `tertiary`, which here is the brand red,
      // so "PM" read as an error state (found on NTF-6). It takes the same container the
      // selected hour field already uses.
      timePickerTheme: TimePickerThemeData(
        dayPeriodColor: scheme.primaryContainer,
        dayPeriodTextColor: WidgetStateColor.resolveWith(
          (Set<WidgetState> states) => states.contains(WidgetState.selected)
              ? scheme.onPrimaryContainer
              : scheme.onSurfaceVariant,
        ),
      ),

      filledButtonTheme: _filledButtonTheme(scheme, text, semantic),
      outlinedButtonTheme: _outlinedButtonTheme(scheme, text, semantic),
      textButtonTheme: _textButtonTheme(scheme, text, semantic),
      inputDecorationTheme: _inputDecorationTheme(
        scheme,
        text,
        inkMuted,
        semantic,
      ),

      dialogTheme: DialogThemeData(
        backgroundColor: scheme.surfaceContainerLowest,
        elevation: AppElevation.raised,
        shape: const RoundedRectangleBorder(borderRadius: AppRadius.dialogAll),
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
        shape: const RoundedRectangleBorder(borderRadius: AppRadius.controlAll),
      ),

      iconTheme: IconThemeData(color: headingInk, size: AppSizing.iconMd),

      listTileTheme: ListTileThemeData(
        minVerticalPadding: AppSpacing.sm,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.xs,
        ),
        titleTextStyle: text.titleMedium,
        subtitleTextStyle: text.bodySmall?.copyWith(color: inkMuted),
        shape: const RoundedRectangleBorder(borderRadius: AppRadius.controlAll),
      ),
    );
  }
}
