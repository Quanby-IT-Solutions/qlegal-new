import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/theme_provider.dart';

/// The theme is assembled from tokens, and the appearance question stays open.
void main() {
  group('the light theme is the brand', () {
    final ThemeData theme = AppTheme.light();

    test('primary action is royal purple with a white label (DES-28)', () {
      expect(theme.colorScheme.primary, AppPalette.royalPurple);
      expect(theme.colorScheme.onPrimary, AppPalette.white);
    });

    test('the page background is lavender and cards are white', () {
      expect(theme.colorScheme.surface, AppPalette.lavender);
      expect(theme.colorScheme.surfaceContainerLowest, AppPalette.white);
    });

    test('Material controls inherit the SF-10 target floor', () {
      expect(theme.materialTapTargetSize, MaterialTapTargetSize.padded);
    });

    test('the semantic extension is attached', () {
      expect(theme.extension<QSemanticColors>(), isNotNull);
      expect(
        theme.extension<QSemanticColors>()!.success,
        AppSemanticColors.success,
      );
    });

    test('buttons never fall below the SF-10 floor', () {
      final ButtonStyle? style = theme.filledButtonTheme.style;
      final Size? minimum = style?.minimumSize?.resolve(<WidgetState>{});
      expect(minimum, isNotNull);
      expect(minimum!.height, greaterThanOrEqualTo(AppSizing.minTouchTarget));
    });

    test('the error slot can wrap rather than clip at 200% scale (DES-20)', () {
      expect(theme.inputDecorationTheme.errorMaxLines, greaterThan(1));
      expect(theme.inputDecorationTheme.helperMaxLines, greaterThan(1));
    });

    test('navigation labels are always shown (FR-NAV-02)', () {
      expect(
        theme.navigationBarTheme.labelBehavior,
        NavigationDestinationLabelBehavior.alwaysShow,
      );
    });
  });

  group('the dark theme is built but not reachable (open item #11)', () {
    test('dark surfaces use the brand deep purple', () {
      expect(AppTheme.dark().colorScheme.surface, AppPalette.deepPurple);
    });

    test('the appearance switch is off until #11 is confirmed', () {
      // WN-008. Flipping this constant is the whole of the change when the Client
      // answers; if this test starts failing, the answer arrived — record it in
      // open-items.md before changing the expectation.
      expect(darkAppearanceEnabled, isFalse);
    });
  });
}
