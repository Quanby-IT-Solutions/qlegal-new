import 'package:flutter/material.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// NotarioPH branding with the compact ENP portal layout.
class EnpTheme {
  static const primary = AppPalette.royalBlue;
  static const accent = AppPalette.navy;
  static const background = AppPalette.white;
  static const border = AppSemanticColors.borderSubtle;
  static const muted = AppSemanticColors.textSecondary;
  static const soft = AppPalette.lightBlue;
  static const ink = AppPalette.navy;
  static const chartColors = <Color>[
    AppPalette.navy,
    AppPalette.royalBlue,
    Color(0xFF3978A8),
    Color(0xFF53758C),
    Color(0xFF718096),
  ];
  static ThemeData from(ThemeData base) {
    const ink = AppPalette.navy;
    final text = ThemeData(fontFamily: 'Montserrat').textTheme
        .apply(bodyColor: ink, displayColor: ink)
        .copyWith(
          headlineMedium: const TextStyle(
            fontFamily: 'Montserrat',
            fontSize: 24,
            fontWeight: FontWeight.w600,
            color: ink,
            height: 1.25,
          ),
          titleMedium: const TextStyle(
            fontFamily: 'Montserrat',
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: ink,
            height: 1.4,
          ),
          bodyMedium: const TextStyle(
            fontFamily: 'Montserrat',
            fontSize: 12,
            color: ink,
            height: 1.5,
          ),
          bodySmall: const TextStyle(
            fontFamily: 'Montserrat',
            fontSize: 12,
            color: muted,
            height: 1.4,
          ),
        );
    final shape = RoundedRectangleBorder(
      borderRadius: AppRadius.controlAll,
    );
    final button = TextButton.styleFrom(
      foregroundColor: ink,
      minimumSize: const Size(0, 28),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      textStyle: const TextStyle(
        fontFamily: 'Montserrat',
        fontSize: 12,
        fontWeight: FontWeight.w500,
      ),
      shape: shape,
    );
    return base.copyWith(
      textTheme: text,
      scaffoldBackgroundColor: background,
      colorScheme: ColorScheme.fromSeed(seedColor: primary).copyWith(
        primary: primary,
        onPrimary: Colors.white,
        secondary: accent,
        surface: background,
        surfaceContainerLow: AppPalette.white,
        outlineVariant: border,
        onSurface: ink,
        onSurfaceVariant: muted,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: background,
        foregroundColor: ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        titleTextStyle: text.titleMedium,
      ),
      // Disabled must read as disabled (MQA-10 F1): a navy "Send quote to client" that
      // ignores the press while the form is incomplete looked like a broken button.
      filledButtonTheme: FilledButtonThemeData(
        style: button.copyWith(
          backgroundColor: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.disabled)
                ? AppSemanticColors.disabledSurface
                : primary,
          ),
          foregroundColor: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.disabled)
                ? AppSemanticColors.disabledForeground
                : Colors.white,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: button.copyWith(
          side: const WidgetStatePropertyAll(BorderSide(color: border)),
        ),
      ),
      textButtonTheme: TextButtonThemeData(style: button),
      dividerColor: border,
    );
  }
}

/// Supplied NotarioPH artwork, with its original proportions and attribution.
class EnpBrandTitle extends StatelessWidget {
  const EnpBrandTitle({super.key});

  @override
  Widget build(BuildContext context) => Image.asset(
    BrandAssets.lockup,
    height: 36,
    fit: BoxFit.contain,
    semanticLabel: context.l10n.appTitle,
  );
}
