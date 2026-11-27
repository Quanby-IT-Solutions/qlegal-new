import 'dart:async';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import 'set1_test_support.dart';

/// MQA-13 J (iOS walk, 2026-11-06, `1106-48`): tapping Sign out showed the screen's
/// "Just a moment" notice behind the confirmation, before anything was confirmed.
///
/// The route's handler awaits the confirmation dialog, and the button's single-tap guard
/// ([QSingleTap]) treats any action that answers a `Future` as work in progress for as
/// long as that `Future` runs, dialog included. Nothing is in progress until the user
/// confirms, and the dialog is modal, so a second tap cannot reach the button anyway: the
/// Sign out button hands the guard nothing to wait on.
void main() {
  late Set1TestHarness harness;
  setUp(() async => harness = await Set1TestHarness.create());

  testWidgets(
    'MQA13-J the Sign out button runs the handler without holding the tap guard',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final Completer<void> dialogOpen = Completer<void>();
      var calls = 0;
      await tester.pumpWidget(
        harness.settings(
          // Stands in for the route's handler: a Future that waits on the dialog.
          onSignOut: () async {
            calls++;
            await dialogOpen.future;
          },
        ),
      );
      await tester.pumpAndSettle();

      final QButton button = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.setSignOut),
      );
      final Object? result = button.onPressed!();

      expect(calls, 1, reason: 'the handler still runs');
      expect(
        result,
        isNot(isA<Future<void>>()),
        reason: 'a Future here keeps the screen busy while the dialog is open',
      );
      dialogOpen.complete();
      await tester.pumpAndSettle();
    },
  );
}
