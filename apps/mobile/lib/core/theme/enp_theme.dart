import 'package:flutter/material.dart';

/// Matches the ENP web portal; scoped so client screens retain their own brand.
class EnpTheme {
  static const primary = Color(0xFF4A0173);
  static const accent = Color(0xFFE22C9A);
  static const background = Color(0xFFFAF9FC);
  static const border = Color(0xFFE5DFF0);
  static const muted = Color(0xFF746B82);
  static ThemeData from(ThemeData base) {
    const ink = Color(0xFF140C20);
    final text = ThemeData(fontFamily: 'Inter').textTheme
        .apply(bodyColor: ink, displayColor: ink)
        .copyWith(
          headlineMedium: const TextStyle(
            fontFamily: 'Inter',
            fontSize: 24,
            fontWeight: FontWeight.w600,
            color: ink,
            height: 1.25,
          ),
          titleMedium: const TextStyle(
            fontFamily: 'Inter',
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: ink,
            height: 1.4,
          ),
          bodyMedium: const TextStyle(
            fontFamily: 'Inter',
            fontSize: 12,
            color: ink,
            height: 1.5,
          ),
          bodySmall: const TextStyle(
            fontFamily: 'Inter',
            fontSize: 12,
            color: muted,
            height: 1.4,
          ),
        );
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(6),
    );
    final button = TextButton.styleFrom(
      foregroundColor: ink,
      minimumSize: const Size(0, 28),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      textStyle: const TextStyle(
        fontFamily: 'Inter',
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
        surfaceContainerLow: const Color(0xFFF7F5FA),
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
      filledButtonTheme: FilledButtonThemeData(
        style: button.copyWith(
          backgroundColor: const WidgetStatePropertyAll(primary),
          foregroundColor: const WidgetStatePropertyAll(Colors.white),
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
