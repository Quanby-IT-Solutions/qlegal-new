import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// MQA-13 finding H, the dialog: at 200% on a 375x667 phone the sign-out confirmation
/// read its message through a short window cut mid-line above pinned buttons. From 1.5x
/// the title, message and buttons scroll together where the caller opts in: sign-out
/// only (Miguel, 2026-11-06). Destructive dialogs keep the confirm pinned in view.
void main() {
  const String body =
      'Your documents and messages will be removed from this phone. They stay safe in '
      'your account, and you will see them again when you sign back in.';

  Future<void> open(
    WidgetTester tester,
    double scale, {
    bool scrollActions = true,
  }) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        builder: (BuildContext context, Widget? child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(scale)),
          child: child!,
        ),
        home: Builder(
          builder: (BuildContext context) => Scaffold(
            body: Center(
              child: TextButton(
                onPressed: () => QConfirmationDialog.show(
                  context,
                  title: 'Sign out of NotarioPH?',
                  consequence: body,
                  confirmLabel: 'Sign out',
                  cancelLabel: 'Cancel',
                  scrollActionsAtLargeText: scrollActions,
                ),
                child: const Text('open'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
  }

  ScrollableState? scrollOf(WidgetTester tester, Finder finder) {
    final Finder scroll = find.ancestor(
      of: finder,
      matching: find.byType(Scrollable),
    );
    return scroll.evaluate().isEmpty
        ? null
        : tester.state<ScrollableState>(scroll.first);
  }

  testWidgets('at 100% the buttons stay outside the message scroll', (
    WidgetTester tester,
  ) async {
    await open(tester, 1);
    expect(scrollOf(tester, find.text('Cancel')), isNull);
  });

  testWidgets('at 200% title, message and buttons scroll together', (
    WidgetTester tester,
  ) async {
    await open(tester, 2);
    final ScrollableState? message = scrollOf(tester, find.text(body));
    expect(message, isNotNull);
    expect(scrollOf(tester, find.text('Cancel')), same(message));
    expect(scrollOf(tester, find.text('Sign out')), same(message));
    expect(tester.takeException(), isNull);
  });

  testWidgets('by default the buttons stay pinned at 200%', (
    WidgetTester tester,
  ) async {
    await open(tester, 2, scrollActions: false);
    expect(scrollOf(tester, find.text('Cancel')), isNull);
    expect(find.text('Sign out').hitTestable(), findsOneWidget);
  });
}
