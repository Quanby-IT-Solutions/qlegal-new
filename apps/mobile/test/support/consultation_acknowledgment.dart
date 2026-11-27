import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// Ticks a consultation's disclaimer or acknowledgment box, when the screen has one.
///
/// The server refuses a consultation request or quote without the tick (10/13), so the
/// phone holds Send until it is given. A test that sends one has to tick first, as a user
/// would; on a notarisation there is no box and this does nothing.
///
/// `ensureVisible` alone does not bring the box on screen in the lawyer's quote sheet, so
/// it falls back to dragging the first scrollable, as the sheet's own tests do for Send.
Future<void> tickConsultationAcknowledgment(WidgetTester tester) async {
  final Finder box = find.byKey(
    const Key('consultation-acknowledgment-accept'),
  );
  if (box.evaluate().isEmpty) return;
  await tester.ensureVisible(box);
  await tester.pumpAndSettle();
  if (box.hitTestable().evaluate().isEmpty) {
    await tester.scrollUntilVisible(
      box.hitTestable(),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
  }
  await tester.tap(box.hitTestable());
  await tester.pumpAndSettle();
  expect(
    tester.widget<CheckboxListTile>(box).value,
    isTrue,
    reason: 'the tick did not land',
  );
}
