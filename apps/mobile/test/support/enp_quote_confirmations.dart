import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/presentation/enp_quote_fee_remarks.dart';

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

/// Gives every ₱0 fee on the lawyer's quote sheet the remarks it owes (SHIP-16, PAL-170),
/// by tapping the first preset reason under each remarks field, as a lawyer would.
///
/// The server refuses a ₱0 line without remarks, so the phone holds Send until each has
/// them. On a quote with no ₱0 fee there is no field and this does nothing.
Future<void> fillQuoteFeeRemarks(WidgetTester tester) async {
  final Finder fields = find.byType(EnpQuoteFeeRemarks);
  for (var i = 0; i < fields.evaluate().length; i++) {
    final Finder chip = find
        .descendant(of: fields.at(i), matching: find.byType(ActionChip))
        .first;
    await tester.ensureVisible(chip);
    await tester.pumpAndSettle();
    await tester.tap(chip.hitTestable());
    await tester.pumpAndSettle();
  }
}
