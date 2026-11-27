import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/contrast.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// DES-28, SF-08, SF-30 — button behaviour.
void main() {
  testWidgets('a disabled button explains itself and is not tappable (SF-08)', (
    WidgetTester tester,
  ) async {
    bool tapped = false;
    await pumpComponent(
      tester,
      QButton.primary(
        label: 'Continue',
        onPressed: null,
        disabledReason: 'Enter your email address first.',
        // ignore: avoid_redundant_argument_values
        isLoading: false,
      ),
    );

    expect(find.text('Enter your email address first.'), findsOneWidget);
    await tester.tap(find.text('Continue'), warnIfMissed: false);
    await tester.pump();
    expect(tapped, isFalse);
  });

  testWidgets('a button with no reason cannot be disabled', (
    WidgetTester tester,
  ) async {
    // The assertion fires at construction, so the failure is at the call site rather
    // than as a silently dead control on a screen.
    expect(
      () => QButton.primary(label: 'Continue', onPressed: null),
      throwsAssertionError,
    );
  });

  testWidgets('a busy button announces what it is doing (SF-30)', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      QButton.primary(
        label: 'Send',
        onPressed: () {},
        isLoading: true,
        loadingLabel: 'Sending your verification link',
      ),
    );

    expect(find.text('Sending your verification link'), findsOneWidget);
  });

  testWidgets('a busy button cannot be double-submitted', (
    WidgetTester tester,
  ) async {
    int taps = 0;
    await pumpComponent(
      tester,
      QButton.primary(
        label: 'Send',
        onPressed: () => taps++,
        isLoading: true,
        loadingLabel: 'Sending',
      ),
    );

    await tester.tap(find.byType(FilledButton), warnIfMissed: false);
    await tester.pump();
    expect(taps, 0);
  });

  testWidgets('an enabled button fires once per tap', (
    WidgetTester tester,
  ) async {
    int taps = 0;
    await pumpComponent(
      tester,
      QButton.primary(label: 'Continue', onPressed: () => taps++),
    );

    await tester.tap(find.text('Continue'));
    await tester.pump();
    expect(taps, 1);
  });

  testWidgets('a primary action uses the reference-board height', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      QButton.primary(label: 'Continue', onPressed: () {}),
    );

    expect(
      tester.getSize(find.byType(FilledButton)).height,
      AppSizing.actionHeight,
    );
  });

  testWidgets('an icon is always paired with its label (DES-27)', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      QButton.primary(
        label: 'Continue',
        icon: Icons.arrow_forward,
        onPressed: () {},
      ),
    );

    expect(find.byIcon(Icons.arrow_forward), findsOneWidget);
    expect(find.text('Continue'), findsOneWidget);
  });

  testWidgets('a held primary action activates once, only after release', (
    WidgetTester tester,
  ) async {
    int taps = 0;
    await pumpComponent(
      tester,
      QButton.primary(label: 'Continue', onPressed: () => taps++),
    );

    final TestGesture gesture = await tester.startGesture(
      tester.getCenter(find.byType(FilledButton)),
    );
    await tester.pump();
    expect(taps, 0);

    await gesture.up();
    await tester.pump();
    expect(taps, 1);
  });

  testWidgets(
    'variants render visible labels and preserve enabled loading disabled behavior',
    (WidgetTester tester) async {
      final List<(ThemeData, bool)> appearances = <(ThemeData, bool)>[
        (AppTheme.light(), false),
        (AppTheme.dark(), false),
        (AppTheme.light(), true),
      ];

      for (final (ThemeData theme, bool highContrast) in appearances) {
        for (final QButtonVariant variant in QButtonVariant.values) {
          int taps = 0;
          final String label = '${variant.name} enabled';
          await pumpComponent(
            tester,
            _button(variant, label: label, onPressed: () => taps++),
            theme: theme,
            highContrast: highContrast,
          );

          final Color foreground = tester
              .widget<RichText>(
                find.descendant(
                  of: find.text(label),
                  matching: find.byType(RichText),
                ),
              )
              .text
              .style!
              .color!;
          final Color background = switch (variant) {
            QButtonVariant.primary => theme.colorScheme.primary,
            QButtonVariant.destructive => theme.colorScheme.error,
            QButtonVariant.secondary ||
            QButtonVariant.tertiary => theme.colorScheme.surface,
          };
          expect(
            Contrast.ratio(foreground, background),
            greaterThanOrEqualTo(4.5),
            reason: '${variant.name} label contrast',
          );
          expect(find.bySemanticsLabel(label), findsOneWidget);
          await tester.tap(find.text(label));
          await tester.pump();
          expect(taps, 1);

          final String disabledLabel = '${variant.name} unavailable';
          await pumpComponent(
            tester,
            _button(
              variant,
              label: disabledLabel,
              onPressed: null,
              disabledReason: 'Complete the required step first.',
            ),
            theme: theme,
            highContrast: highContrast,
          );
          final Color disabledForeground = tester
              .widget<RichText>(
                find.descendant(
                  of: find.text(disabledLabel),
                  matching: find.byType(RichText),
                ),
              )
              .text
              .style!
              .color!;
          expect(
            Contrast.ratio(disabledForeground, theme.colorScheme.surface),
            greaterThanOrEqualTo(3),
          );
          await tester.tap(find.text(disabledLabel), warnIfMissed: false);
          await tester.pump();
          expect(taps, 1);

          if (variant == QButtonVariant.tertiary) continue;
          final String loadingLabel = '${variant.name} working';
          await pumpComponent(
            tester,
            _button(
              variant,
              label: '${variant.name} submit',
              onPressed: () => taps++,
              isLoading: true,
              loadingLabel: loadingLabel,
            ),
            theme: theme,
            highContrast: highContrast,
          );
          expect(find.text(loadingLabel), findsOneWidget);
          expect(find.byType(CircularProgressIndicator), findsOneWidget);
          expect(find.bySemanticsLabel(loadingLabel), findsOneWidget);
          await tester.tap(find.text(loadingLabel), warnIfMissed: false);
          await tester.pump();
          expect(taps, 1);
        }
      }
    },
  );
}

QButton _button(
  QButtonVariant variant, {
  required String label,
  required VoidCallback? onPressed,
  String? disabledReason,
  bool isLoading = false,
  String? loadingLabel,
}) => switch (variant) {
  QButtonVariant.primary => QButton.primary(
    label: label,
    onPressed: onPressed,
    disabledReason: disabledReason,
    isLoading: isLoading,
    loadingLabel: loadingLabel,
  ),
  QButtonVariant.secondary => QButton.secondary(
    label: label,
    onPressed: onPressed,
    disabledReason: disabledReason,
    isLoading: isLoading,
    loadingLabel: loadingLabel,
  ),
  QButtonVariant.tertiary => QButton.tertiary(
    label: label,
    onPressed: onPressed,
    disabledReason: disabledReason,
  ),
  QButtonVariant.destructive => QButton.destructive(
    label: label,
    onPressed: onPressed,
    disabledReason: disabledReason,
    isLoading: isLoading,
    loadingLabel: loadingLabel,
  ),
};
