import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_tokens.dart';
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

  testWidgets(
    'a caller can expose pressed and focus presentation in the gallery',
    (WidgetTester tester) async {
      final WidgetStatesController states = WidgetStatesController(
        <WidgetState>{WidgetState.pressed},
      );
      addTearDown(states.dispose);

      await pumpComponent(
        tester,
        QButton.primary(
          label: 'Continue',
          onPressed: () {},
          statesController: states,
        ),
      );

      expect(
        tester.widget<FilledButton>(find.byType(FilledButton)).statesController,
        same(states),
      );
    },
  );
}
