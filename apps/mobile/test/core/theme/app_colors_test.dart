import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_colors.dart';

/// DES-12 / DES-15 — the palette is the approved one, and stays the approved one.
///
/// These assertions look tautological until someone "fixes" a contrast failure by nudging
/// a brand colour, which DES-14 prohibits. Pinning the exact values means that edit fails
/// the build with the requirement quoted, instead of shipping.
void main() {
  group('DES-12 — brand palette', () {
    test('holds exactly the approved values', () {
      expect(AppPalette.royalPurple, const Color(0xFF4A0173));
      expect(AppPalette.deepPurple, const Color(0xFF2C0D46));
      expect(AppPalette.magenta, const Color(0xFFB90173));
      expect(AppPalette.pink, const Color(0xFFE0219E));
      expect(AppPalette.lavender, const Color(0xFFF4F0F8));
      expect(AppPalette.lavenderTint, const Color(0xFFF9F4FC));
      expect(AppPalette.white, const Color(0xFFFFFFFF));
    });
  });

  group('DES-15 — gradients reproduce direction, stops and colours', () {
    test('the brand gradient runs royal → magenta → pink, left to right', () {
      expect(AppGradients.brand.begin, Alignment.centerLeft);
      expect(AppGradients.brand.end, Alignment.centerRight);
      expect(AppGradients.brand.colors, <Color>[
        AppPalette.royalPurple,
        AppPalette.magenta,
        AppPalette.pink,
      ]);
      expect(AppGradients.brand.stops, <double>[0.0, 0.6, 1.0]);
    });

    test('the hero gradient runs deep → royal, top-left to bottom-right', () {
      expect(AppGradients.heroSurface.begin, Alignment.topLeft);
      expect(AppGradients.heroSurface.end, Alignment.bottomRight);
      expect(AppGradients.heroSurface.colors, <Color>[
        AppPalette.deepPurple,
        AppPalette.royalPurple,
      ]);
    });

    test('every gradient names one stop per colour', () {
      for (final LinearGradient gradient in <LinearGradient>[
        AppGradients.brand,
        AppGradients.heroSurface,
      ]) {
        expect(gradient.stops, isNotNull);
        expect(gradient.stops!.length, gradient.colors.length);
      }
    });
  });

  group('SF-06 — the thresholds are the WCAG ones', () {
    test('normal text 4.5:1, large text and non-text 3:1', () {
      expect(ContrastRequirement.normalText.minimumRatio, 4.5);
      expect(ContrastRequirement.largeText.minimumRatio, 3.0);
      expect(ContrastRequirement.nonText.minimumRatio, 3.0);
    });
  });
}
