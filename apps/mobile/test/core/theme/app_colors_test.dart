import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_colors.dart';

/// NotarioPH DESIGN.md sections 2 and 7 — the palette and approved treatments.
void main() {
  group('NotarioPH core palette', () {
    test('holds exactly the approved values', () {
      expect(AppPalette.navy, const Color(0xFF0B2A68));
      expect(AppPalette.royalBlue, const Color(0xFF1E4DB7));
      expect(AppPalette.accentRed, const Color(0xFFD71920));
      expect(AppPalette.lightBlue, const Color(0xFFE8F1FF));
      expect(AppPalette.warmGray, const Color(0xFFF5F7FA));
      expect(AppPalette.darkGray, const Color(0xFF3A3F4B));
      expect(AppPalette.white, const Color(0xFFFFFFFF));
      expect(AppPalette.campaignSand, const Color(0xFFFFF7E6));
    });
  });

  group('NotarioPH semantic palette', () {
    test('holds exact state, text, boundary, focus and scrim values', () {
      expect(AppSemanticColors.success, const Color(0xFF15803D));
      expect(AppSemanticColors.successContainer, const Color(0xFFECFDF3));
      expect(AppSemanticColors.warning, const Color(0xFFB45309));
      expect(AppSemanticColors.warningContainer, const Color(0xFFFFF7ED));
      expect(AppSemanticColors.error, const Color(0xFFB42318));
      expect(AppSemanticColors.errorContainer, const Color(0xFFFEF3F2));
      expect(AppSemanticColors.info, const Color(0xFF1E4DB7));
      expect(AppSemanticColors.infoContainer, const Color(0xFFE8F1FF));
      expect(AppSemanticColors.textPrimary, const Color(0xFF0B2A68));
      expect(AppSemanticColors.textBody, const Color(0xFF3A3F4B));
      expect(AppSemanticColors.textSecondary, const Color(0xFF4A5568));
      expect(AppSemanticColors.disabledForeground, const Color(0xFF667085));
      expect(AppSemanticColors.disabledSurface, const Color(0xFFE4E7EC));
      expect(AppSemanticColors.borderStrong, const Color(0xFF64748B));
      expect(AppSemanticColors.borderSubtle, const Color(0xFFD0D5DD));
      expect(AppSemanticColors.focusRing, const Color(0xFF1E4DB7));
      expect(AppSemanticColors.scrim, const Color(0x8F0B2A68));
    });
  });

  group('NotarioPH restrained gradient compatibility', () {
    test('operational progress treatment is visually flat royal blue', () {
      expect(AppGradients.operationalAction.begin, Alignment.centerLeft);
      expect(AppGradients.operationalAction.end, Alignment.centerRight);
      expect(AppGradients.operationalAction.colors, <Color>[
        AppPalette.royalBlue,
        AppPalette.royalBlue,
      ]);
      expect(AppGradients.operationalAction.stops, <double>[0.0, 1.0]);
      expect(AppGradients.brand, AppGradients.operationalAction);
    });

    test('the authority treatment is limited to navy and royal blue', () {
      expect(AppGradients.brandAuthority.begin, Alignment.topLeft);
      expect(AppGradients.brandAuthority.end, Alignment.bottomRight);
      expect(AppGradients.brandAuthority.colors, <Color>[
        AppPalette.navy,
        AppPalette.royalBlue,
      ]);
      expect(AppGradients.brandAuthority.stops, <double>[0.0, 1.0]);
      expect(AppGradients.heroSurface, AppGradients.brandAuthority);
    });

    test('every gradient names one stop per colour', () {
      for (final LinearGradient gradient in <LinearGradient>[
        AppGradients.operationalAction,
        AppGradients.brandAuthority,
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
