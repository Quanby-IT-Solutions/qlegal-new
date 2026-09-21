import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// `QA-AUTH-2` — the code field painted over its own boxes.
///
/// `QOtpField` is one real [TextField] with six boxes drawn beneath it, and the field is
/// made invisible so the boxes can render the digits. Invisible text is not an invisible
/// *control*: the app theme sets `filled: true` with `fillColor: surfaceContainerLowest`,
/// and the field's own `InputDecoration` overrode the borders, the padding and the counter
/// but never the fill — so it painted a white slab the width of the row across the boxes,
/// hiding the digits a user had just typed.
///
/// It reproduced on a device and in this project's own rendered evidence at 100 / 150 /
/// 200 %, and it is invisible in dark mode, where the two tokens happen to be the same
/// colour. The evidence gate could not catch it: the conformance pack states plainly that
/// "no image comparison is performed".
void main() {
  group('AUTH2-T30 — the code the user typed is visible', () {
    test('the premise: the theme fill is not the colour of a box', () {
      // If these two were ever equal the bug would be invisible, which is exactly what
      // happens in dark mode. Asserted so the test below cannot quietly become vacuous.
      final ThemeData theme = AppTheme.light();
      expect(
        theme.inputDecorationTheme.fillColor,
        isNot(theme.colorScheme.surface),
        reason:
            'the boxes paint colorScheme.surface; an inherited fill of a different '
            'colour lands on top of them',
      );
    });

    testWidgets('the field does not inherit the theme fill', (
      WidgetTester tester,
    ) async {
      final TextEditingController controller = TextEditingController();
      addTearDown(controller.dispose);

      await pumpComponent(
        tester,
        QOtpField(controller: controller, label: 'Code', autofocus: false),
      );

      final TextField field = tester.widget<TextField>(find.byType(TextField));
      expect(
        field.decoration?.filled,
        isFalse,
        reason:
            'null inherits the theme, and the theme fills — which is the defect. The '
            'opt-out has to be explicit.',
      );
    });

    testWidgets('every digit is rendered into its own box', (
      WidgetTester tester,
    ) async {
      final TextEditingController controller = TextEditingController();
      addTearDown(controller.dispose);

      await pumpComponent(
        tester,
        QOtpField(controller: controller, label: 'Code', autofocus: false),
      );

      await tester.enterText(find.byType(TextField), '123456');
      await tester.pump();

      // The boxes paint the value one character at a time; the field's own text is
      // transparent and is the whole string, so a single-character match is the box.
      for (final String digit in <String>['1', '2', '3', '4', '5', '6']) {
        expect(find.text(digit), findsOneWidget, reason: 'digit $digit');
      }
    });
  });
}
