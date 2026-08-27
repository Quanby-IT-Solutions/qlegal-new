import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// FR-GEN-06 / SF-24 — the destructive-action confirmation.
void main() {
  Future<void> open(
    WidgetTester tester, {
    required void Function(bool) record,
    bool isDestructive = true,
  }) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: Scaffold(
          body: Builder(
            builder: (BuildContext context) => TextButton(
              onPressed: () async => record(
                await QConfirmationDialog.show(
                  context,
                  title: 'Delete Authorization Letter?',
                  consequence:
                      'This cannot be undone. You would need to upload the document again.',
                  confirmLabel: 'Delete document',
                  cancelLabel: 'Keep document',
                  isDestructive: isDestructive,
                ),
              ),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
  }

  testWidgets('names the object and states the consequence', (
    WidgetTester tester,
  ) async {
    await open(tester, record: (_) {});

    expect(find.text('Delete Authorization Letter?'), findsOneWidget);
    expect(find.textContaining('cannot be undone'), findsOneWidget);
  });

  testWidgets('presents the safe option first (SF-24)', (
    WidgetTester tester,
  ) async {
    await open(tester, record: (_) {});

    final double safeTop = tester.getTopLeft(find.text('Keep document')).dy;
    final double destructiveTop = tester
        .getTopLeft(find.text('Delete document'))
        .dy;
    expect(
      safeTop,
      lessThan(destructiveTop),
      reason: 'the safe option must come first',
    );
  });

  testWidgets('labels the destructive verb, never a generic OK', (
    WidgetTester tester,
  ) async {
    await open(tester, record: (_) {});

    expect(find.text('Delete document'), findsOneWidget);
    expect(find.text('OK'), findsNothing);
    expect(find.text('Yes'), findsNothing);
  });

  testWidgets('a generic destructive label is rejected outright', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: Scaffold(
          body: QButton.destructive(label: 'OK', onPressed: () {}),
        ),
      ),
    );
    expect(tester.takeException(), isAssertionError);
  });

  testWidgets('confirming returns true; cancelling returns false', (
    WidgetTester tester,
  ) async {
    bool? outcome;
    await open(tester, record: (bool value) => outcome = value);
    await tester.tap(find.text('Delete document'));
    await tester.pumpAndSettle();
    expect(outcome, isTrue);

    outcome = null;
    await open(tester, record: (bool value) => outcome = value);
    await tester.tap(find.text('Keep document'));
    await tester.pumpAndSettle();
    expect(outcome, isFalse);
  });

  testWidgets('dismissing the dialog is never the destructive outcome', (
    WidgetTester tester,
  ) async {
    // The negative branch that matters: a barrier tap must not be read as consent.
    bool? outcome;
    await open(tester, record: (bool value) => outcome = value);

    await tester.tapAt(const Offset(10, 10));
    await tester.pumpAndSettle();

    expect(outcome, isFalse);
  });

  testWidgets('a non-destructive confirmation keeps the SF-24 ordering', (
    WidgetTester tester,
  ) async {
    await open(tester, record: (_) {}, isDestructive: false);

    expect(
      tester.getTopLeft(find.text('Keep document')).dy,
      lessThan(tester.getTopLeft(find.text('Delete document')).dy),
    );
  });
}
