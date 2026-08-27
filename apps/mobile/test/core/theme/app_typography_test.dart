import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_typography.dart';

/// DES-17..20, SF-01, SF-05 — the type scale, asserted rather than documented.
void main() {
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

  group('DES-16 — the typeface is not assumed', () {
    test('no font family is chosen while open item #12 is unconfirmed', () {
      expect(AppTypeScale.fontFamily, isNull);
    });
  });

  group('the Material TextTheme inherits the scale', () {
    test('every slot is populated and carries the ink colour', () {
      const Color ink = Color(0xFF2C0D46);
      final TextTheme theme = AppTypeScale.textTheme(ink);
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
        expect(style.fontSize, greaterThanOrEqualTo(14));
      }
    });
  });
}
