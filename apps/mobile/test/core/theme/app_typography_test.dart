import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_typography.dart';

/// DES-17..20, SF-01, SF-05 — the type scale, asserted rather than documented.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group(
    'DES-17 — every role defines size, weight, line height and letter spacing',
    () {
      test('no role leaves one of the four unset', () {
        AppTypeScale.roles.forEach((String name, TextStyle style) {
          expect(style.fontSize, isNotNull, reason: '$name has no size');
          expect(style.fontWeight, isNotNull, reason: '$name has no weight');
          expect(style.height, isNotNull, reason: '$name has no line height');
          expect(
            style.letterSpacing,
            isNotNull,
            reason: '$name has no letter spacing',
          );
        });
      });
    },
  );

  group('SF-01 — base body text is 16–18 pt at the device default', () {
    test('the primary reading line is 18 and the floor is 16', () {
      expect(AppTypeScale.bodyLarge.fontSize, 18);
      expect(AppTypeScale.bodyMedium.fontSize, 16);
    });

    test('nothing readable is smaller than the 14 pt caption floor', () {
      AppTypeScale.roles.forEach((String name, TextStyle style) {
        expect(
          style.fontSize,
          greaterThanOrEqualTo(14),
          reason: '$name is ${style.fontSize} pt',
        );
      });
    });
  });

  group('SF-05 — line height is at least 1.4× for body copy', () {
    test('body roles clear the floor', () {
      for (final String role in AppTypeScale.bodyRoles) {
        expect(
          AppTypeScale.roles[role]!.height,
          greaterThanOrEqualTo(1.4),
          reason: '$role line height',
        );
      }
    });

    test('no role in the scale is set tighter than 1.2×', () {
      // Headings may run tighter than body copy, but a heading set below 1.2 clips its
      // own descenders at 200% scale.
      AppTypeScale.roles.forEach((String name, TextStyle style) {
        expect(style.height, greaterThanOrEqualTo(1.2), reason: name);
      });
    });
  });

  group('DES-19 — no weight below Regular 400', () {
    test('every role is 400 or heavier', () {
      AppTypeScale.roles.forEach((String name, TextStyle style) {
        expect(
          style.fontWeight!.value,
          greaterThanOrEqualTo(FontWeight.w400.value),
          reason: '$name is ${style.fontWeight}',
        );
      });
    });
  });

  group('DES-20 — styles scale under OS font scaling', () {
    test('line height is a multiplier, never a pixel box', () {
      // A `height` above 4 would be a pixel value mistaken for a multiple, which is how
      // a "fixed-height text container" gets in through the type scale.
      AppTypeScale.roles.forEach((String name, TextStyle style) {
        expect(
          style.height,
          lessThan(4),
          reason: '$name looks like a pixel height',
        );
      });
    });

    test('a scaled style keeps its proportions', () {
      const TextScaler scaler = TextScaler.linear(2.0);
      expect(scaler.scale(AppTypeScale.bodyMedium.fontSize!), 32);
      // The multiplier is unchanged by scaling, so line height grows with the text.
      expect(AppTypeScale.bodyMedium.height, 1.5);
    });
  });

  group('NotarioPH font family and exact roles', () {
    test('uses Plus Jakarta Sans without requiring a runtime font fetch', () {
      expect(AppTypeScale.fontFamily, 'Plus Jakarta Sans');
    });

    test('bundles every declared static weight', () async {
      const List<String> fontAssets = <String>[
        'assets/fonts/plus-jakarta-sans/PlusJakartaSans-Regular.ttf',
        'assets/fonts/plus-jakarta-sans/PlusJakartaSans-Medium.ttf',
        'assets/fonts/plus-jakarta-sans/PlusJakartaSans-SemiBold.ttf',
        'assets/fonts/plus-jakarta-sans/PlusJakartaSans-Bold.ttf',
      ];

      for (final String asset in fontAssets) {
        final ByteData bytes = await rootBundle.load(asset);
        expect(bytes.lengthInBytes, greaterThan(0), reason: asset);
      }
    });

    test('matches the DESIGN.md size, line height and weight contract', () {
      void expectRole(
        TextStyle style, {
        required double size,
        required double lineHeight,
        required FontWeight weight,
      }) {
        expect(style.fontSize, size);
        expect(style.height, closeTo(lineHeight / size, 0.0001));
        expect(style.fontWeight, weight);
      }

      expectRole(
        AppTypeScale.display,
        size: 40,
        lineHeight: 48,
        weight: FontWeight.w700,
      );
      expectRole(
        AppTypeScale.headingLarge,
        size: 32,
        lineHeight: 40,
        weight: FontWeight.w700,
      );
      expectRole(
        AppTypeScale.headingMedium,
        size: 24,
        lineHeight: 32,
        weight: FontWeight.w600,
      );
      expectRole(
        AppTypeScale.title,
        size: 18,
        lineHeight: 26,
        weight: FontWeight.w600,
      );
      expectRole(
        AppTypeScale.bodyMedium,
        size: 16,
        lineHeight: 24,
        weight: FontWeight.w400,
      );
      expectRole(
        AppTypeScale.bodyEmphasized,
        size: 16,
        lineHeight: 24,
        weight: FontWeight.w600,
      );
      expectRole(
        AppTypeScale.labelMedium,
        size: 14,
        lineHeight: 20,
        weight: FontWeight.w500,
      );
      expectRole(
        AppTypeScale.caption,
        size: 14,
        lineHeight: 20,
        weight: FontWeight.w400,
      );
      expectRole(
        AppTypeScale.labelLarge,
        size: 16,
        lineHeight: 20,
        weight: FontWeight.w600,
      );
      expectRole(
        AppTypeScale.bodyLarge,
        size: 18,
        lineHeight: 27,
        weight: FontWeight.w400,
      );
    });
  });

  group('the Material TextTheme inherits the scale', () {
    test('maps the authoritative roles to their Material slots', () {
      const Color ink = Color(0xFF2D3748);
      final TextTheme theme = AppTypeScale.textTheme(ink);
      expect(theme.displayLarge?.fontSize, AppTypeScale.display.fontSize);
      expect(theme.headlineLarge?.fontSize, AppTypeScale.headingLarge.fontSize);
      expect(
        theme.headlineMedium?.fontSize,
        AppTypeScale.headingMedium.fontSize,
      );
      expect(theme.titleMedium?.fontSize, AppTypeScale.title.fontSize);
      expect(theme.bodyLarge?.fontSize, AppTypeScale.bodyLarge.fontSize);
      expect(theme.bodyMedium?.fontSize, AppTypeScale.bodyMedium.fontSize);
      expect(theme.bodySmall?.fontSize, AppTypeScale.caption.fontSize);
      expect(theme.labelLarge?.fontSize, AppTypeScale.labelLarge.fontSize);
      expect(theme.labelMedium?.fontSize, AppTypeScale.labelMedium.fontSize);

      final List<TextStyle?> slots = <TextStyle?>[
        theme.displayLarge,
        theme.headlineMedium,
        theme.titleMedium,
        theme.bodyLarge,
        theme.bodyMedium,
        theme.bodySmall,
        theme.labelLarge,
        theme.labelSmall,
      ];
      for (final TextStyle? style in slots) {
        expect(style, isNotNull);
        expect(style!.color, ink);
        expect(style.fontFamily, AppTypeScale.fontFamily);
        expect(style.fontSize, greaterThanOrEqualTo(14));
      }
    });
  });
}
