import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// Ticks every "I confirm" box on the lawyer's review quote sheet (SHIP-14, PAL-168).
///
/// The server refuses a review quote line without its document-type and signing-status
/// confirmations, so the phone holds Send until each is ticked. A test that sends one
/// has to tick first, as the lawyer would; on a booking quote there are no boxes and this
/// does nothing.
Future<void> tickQuoteConfirmations(WidgetTester tester) async {
  final Finder boxes = find.byWidgetPredicate(
    (Widget w) =>
        w is CheckboxListTile &&
        w.key is ValueKey<String> &&
        (w.key! as ValueKey<String>).value.startsWith('enp-quote-confirm-'),
  );
  for (var i = 0; i < boxes.evaluate().length; i++) {
    final Finder box = boxes.at(i);
    if (tester.widget<CheckboxListTile>(box).value ?? false) continue;
    await tester.ensureVisible(box);
    await tester.pumpAndSettle();
    await tester.tap(box.hitTestable());
    await tester.pumpAndSettle();
  }
}
