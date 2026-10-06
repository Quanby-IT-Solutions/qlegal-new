import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/ph_formats.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/presentation/widgets/request_fee_card.dart';

import '../../support/harness.dart';

/// CON-5 (PAL-56) — the fee card draws every part its own consistency check counts.
///
/// `FeeBreakdown.isConsistent` sums five parts, including `qreditsFeePhp`, and the card
/// drew four, so a consultation's itemisation visibly stopped short of its total. The
/// Qredits row is drawn whenever the server sends one (web calls it "Platform fee"), and a
/// guaranteed-zero convenience row is not drawn at all.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Future<void> pumpCard(WidgetTester tester, FeeBreakdown fee) => pumpComponent(
    tester,
    RequestFeeCard(fee: fee),
    chrome: PumpChrome.component,
    theme: AppTheme.light(),
  );

  testWidgets(
    'CON5-T01: a consultation-shaped breakdown shows five amounts summing to the total',
    (WidgetTester tester) async {
      const FeeBreakdown fee = FeeBreakdown(
        notarialFeePhp: 50,
        qreditsConsumed: 1,
        qreditsFeePhp: 50,
        convenienceFeePhp: 0,
        processingFeePhp: 15,
        vatPhp: 14,
        totalPhp: 129,
      );
      expect(fee.isConsistent, isTrue);
      await pumpCard(tester, fee);

      expect(find.text('Platform fee'), findsOneWidget);
      // Two ₱50 rows (lawyer, platform), processing, VAT, and the total.
      expect(find.text(PhFormats.currency(50)), findsNWidgets(2));
      expect(find.text(PhFormats.currency(15)), findsOneWidget);
      expect(find.text(PhFormats.currency(14)), findsOneWidget);
      expect(find.text(PhFormats.currency(129)), findsOneWidget);
      expect(50 + 50 + 15 + 14, 129);
    },
  );

  testWidgets('CON5-T02: a zero convenience fee draws no convenience row', (
    WidgetTester tester,
  ) async {
    await pumpCard(
      tester,
      const FeeBreakdown(
        notarialFeePhp: 100,
        convenienceFeePhp: 0,
        processingFeePhp: 15,
        vatPhp: 14,
        totalPhp: 129,
      ),
    );
    expect(find.text('Service fee'), findsNothing);
    expect(
      find.text('Platform fee'),
      findsNothing,
      reason: 'no Qredits on this quote, so no platform row either',
    );
  });

  testWidgets(
    'CON5-T03: an inconsistent breakdown still shows the total alone',
    (WidgetTester tester) async {
      const FeeBreakdown fee = FeeBreakdown(
        notarialFeePhp: 50,
        qreditsFeePhp: 50,
        convenienceFeePhp: 0,
        processingFeePhp: 15,
        vatPhp: 14,
        totalPhp: 200,
      );
      expect(fee.isConsistent, isFalse);
      await pumpCard(tester, fee);
      expect(find.text('Platform fee'), findsNothing);
      expect(find.text('Notarial fee'), findsNothing);
      expect(find.text(PhFormats.currency(200)), findsOneWidget);
    },
  );

  testWidgets('CON5-T04: the platform row is read with its label and amount', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle handle = tester.ensureSemantics();
    await pumpCard(
      tester,
      const FeeBreakdown(
        notarialFeePhp: 50,
        qreditsConsumed: 1,
        qreditsFeePhp: 50,
        convenienceFeePhp: 0,
        processingFeePhp: 15,
        vatPhp: 14,
        totalPhp: 129,
      ),
    );
    final Finder row = find.ancestor(
      of: find.text('Platform fee'),
      matching: find.byType(MergeSemantics),
    );
    expect(
      row,
      findsOneWidget,
      reason: 'label and amount are one announcement',
    );
    final SemanticsNode node = tester.getSemantics(row.first);
    final String spoken = node.getSemanticsData().label;
    expect(spoken, contains('Platform fee'));
    expect(spoken, contains(PhFormats.currency(50)));
    handle.dispose();
  });
}
