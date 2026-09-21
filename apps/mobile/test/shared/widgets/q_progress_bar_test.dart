import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// DES-24, SF-20, SF-30 — the gradient step-progress indicator.
void main() {
  testWidgets('states the current step and the total (SF-20)', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      const QStepProgressBar(
        currentStep: 3,
        totalSteps: 10,
        stepLabel: 'Step 3 of 10',
      ),
    );

    expect(find.text('Step 3 of 10'), findsOneWidget);
  });

  testWidgets('announces its value even when the numbers are not drawn', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle handle = tester.ensureSemantics();

    // The annex-exact rendering: bar only. The value must still reach the screen
    // reader, or the indicator is decoration (SF-30).
    await pumpComponent(
      tester,
      const QStepProgressBar(
        currentStep: 3,
        totalSteps: 10,
        stepLabel: 'Step 3 of 10',
        showStepLabel: false,
      ),
    );

    expect(find.text('Step 3 of 10'), findsNothing);
    expect(
      tester
          .getSemantics(find.byType(QStepProgressBar))
          .getSemanticsData()
          .value,
      'Step 3 of 10',
    );

    handle.dispose();
  });

  testWidgets('an unlabelled indicator is refused', (
    WidgetTester tester,
  ) async {
    expect(
      () => QStepProgressBar(currentStep: 1, totalSteps: 10, stepLabel: ''),
      throwsAssertionError,
    );
  });

  testWidgets('a step outside the range is refused', (
    WidgetTester tester,
  ) async {
    expect(
      () => QStepProgressBar(
        currentStep: 11,
        totalSteps: 10,
        stepLabel: 'Step 11 of 10',
      ),
      throwsAssertionError,
    );
  });

  testWidgets('the fill grows with the step', (WidgetTester tester) async {
    Future<double> widthAt(int step) async {
      await pumpComponent(
        tester,
        QStepProgressBar(
          currentStep: step,
          totalSteps: 10,
          stepLabel: 'Step $step of 10',
        ),
      );
      return tester
          .widget<FractionallySizedBox>(find.byType(FractionallySizedBox))
          .widthFactor!;
    }

    expect(await widthAt(1), lessThan(await widthAt(5)));
    expect(await widthAt(5), lessThan(await widthAt(10)));
    expect(await widthAt(10), 1.0);
  });
}
