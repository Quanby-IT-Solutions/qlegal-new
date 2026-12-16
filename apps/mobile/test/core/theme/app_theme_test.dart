import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/theme_provider.dart';

/// The Material theme is assembled from the authoritative NotarioPH tokens.
void main() {
  group('the light theme is NotarioPH', () {
    final ThemeData theme = AppTheme.light();

    test('maps authority, action, information and operational surfaces', () {
      expect(theme.colorScheme.primary, AppPalette.royalBlue);
      expect(theme.colorScheme.onPrimary, AppPalette.white);
      expect(theme.colorScheme.primaryContainer, AppPalette.lightBlue);
      expect(theme.colorScheme.onPrimaryContainer, AppPalette.navy);
      // ENP spec §1.1: the canvas is white; grey is for the cards on it.
      expect(theme.colorScheme.surface, const Color(0xFFFAFBFC));
      expect(theme.scaffoldBackgroundColor, AppPalette.white);
      expect(theme.colorScheme.surfaceContainer, AppSurfaces.softCard);
      expect(theme.colorScheme.outlineVariant, AppSurfaces.hairline);
      expect(theme.colorScheme.surfaceContainerLowest, AppPalette.white);
      expect(theme.colorScheme.onSurface, AppPalette.darkGray);
      expect(
        theme.colorScheme.onSurfaceVariant,
        AppSemanticColors.textSecondary,
      );
      expect(theme.colorScheme.error, AppSemanticColors.error);
      expect(theme.colorScheme.scrim, AppSemanticColors.scrim);
    });

    test('Material controls inherit the SF-10 target floor', () {
      expect(theme.materialTapTargetSize, MaterialTapTargetSize.padded);
    });

    test('the semantic extension is attached', () {
      final QSemanticColors semantic = theme.extension<QSemanticColors>()!;
      expect(semantic.success, AppSemanticColors.success);
      expect(semantic.info, AppSemanticColors.info);
      expect(semantic.infoContainer, AppSemanticColors.infoContainer);
      expect(semantic.focusRing, AppSemanticColors.focusRing);
      expect(semantic.scrim, AppSemanticColors.scrim);
    });

    test('buttons use 56dp actions, 12dp controls and portal blue fill', () {
      final ButtonStyle? style = theme.filledButtonTheme.style;
      final Size? minimum = style?.minimumSize?.resolve(<WidgetState>{});
      expect(minimum, isNotNull);
      expect(minimum!.height, AppSizing.actionHeight);
      expect(
        style?.backgroundColor?.resolve(<WidgetState>{WidgetState.pressed}),
        AppPalette.royalBlue,
      );
      final OutlinedBorder? shape = style?.shape?.resolve(<WidgetState>{});
      expect(shape, isA<RoundedRectangleBorder>());
      expect(
        (shape! as RoundedRectangleBorder).borderRadius,
        AppRadius.controlAll,
      );
    });

    test(
      'cards and dialogs use their intent radii and restrained elevation',
      () {
        final RoundedRectangleBorder cardShape =
            theme.cardTheme.shape! as RoundedRectangleBorder;
        final RoundedRectangleBorder dialogShape =
            theme.dialogTheme.shape! as RoundedRectangleBorder;
        expect(theme.cardTheme.color, AppSurfaces.softCard);
        expect(theme.cardTheme.elevation, AppElevation.card);
        expect(cardShape.borderRadius, AppRadius.cardAll);
        expect(theme.dialogTheme.backgroundColor, AppPalette.white);
        expect(theme.dialogTheme.elevation, AppElevation.raised);
        expect(dialogShape.borderRadius, AppRadius.dialogAll);
      },
    );

    test('fields are white with strong, focused and error boundaries', () {
      final InputDecorationThemeData input = theme.inputDecorationTheme;
      expect(input.fillColor, AppPalette.white);
      expect(
        (input.enabledBorder! as OutlineInputBorder).borderSide,
        const BorderSide(color: AppSemanticColors.borderStrong),
      );
      expect(
        (input.focusedBorder! as OutlineInputBorder).borderSide,
        const BorderSide(color: AppPalette.royalBlue, width: 2),
      );
      expect(
        (input.errorBorder! as OutlineInputBorder).borderSide,
        const BorderSide(color: AppSurfaces.formError, width: 2),
      );
      expect(
        (input.border! as OutlineInputBorder).borderRadius,
        // FORM RULE (ENP spec §1.2): radius 12.
        AppRadius.fieldAll,
      );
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
      expect(theme.navigationBarTheme.backgroundColor, AppPalette.white);
      expect(theme.navigationBarTheme.indicatorColor, AppPalette.lightBlue);
    });

    test('type uses navy hierarchy and dark-gray reading copy', () {
      expect(theme.textTheme.bodyMedium?.fontFamily, 'Montserrat');
      expect(theme.textTheme.headlineLarge?.color, AppPalette.navy);
      expect(theme.textTheme.headlineMedium?.color, AppPalette.navy);
      expect(theme.textTheme.titleMedium?.color, AppPalette.navy);
      expect(theme.textTheme.bodyLarge?.color, AppPalette.darkGray);
      expect(theme.textTheme.bodyMedium?.color, AppPalette.darkGray);
      expect(theme.appBarTheme.foregroundColor, AppPalette.navy);
      expect(theme.iconTheme.color, AppPalette.navy);
    });
  });

  group('the dark contrast-check theme is built but not reachable', () {
    test('dark surfaces are coherent with authority navy', () {
      expect(AppTheme.dark().colorScheme.surface, AppPalette.navy);
    });

    test('the shipped appearance switch stays off', () {
      expect(darkAppearanceEnabled, isFalse);
    });
  });
}
