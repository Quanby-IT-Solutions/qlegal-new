import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';

import '../../support/enp_quote_confirmations.dart';

/// FLOW-8 (PAL-195) — with eDST stamps attached, the amount paid and the ATC code.
///
/// On `dev` a quote line with stamps must carry `edstAmountPhp` and `edstAtcCode`, and the
/// fixed ₱30 per stamp is gone: the fee covers the typed amount (`quotedFeePhpWithEdstFloor`)
/// and moves with it (`adjustQuotedFeePhpForEdstAmount`). Today's staging drops both fields
/// and still raises a fee below ₱30 a stamp itself.
void main() {
  Future<void> mount(
    WidgetTester tester, {
    int fee = 500,
    String act = 'oath_affirmation',
  }) async {
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: AppTheme.light(),
        home: EnpQuoteSheet(
          record: EnpRecord(<String, dynamic>{
            'id': 'review-1',
            'title': 'Deed',
            'clientName': 'Maria',
            'status': 'pending',
            'sessionMode': 'remote',
            'files': <Map<String, dynamic>>[
              <String, dynamic>{
                'fileObjectId': 'f1',
                'feeRemarks': 'Standard Rate',
                'displayName': 'f1.pdf',
                'documentType': 'Deed of Sale',
                'feePhp': fee,
                'notarizationType': act,
                'edstCount': 0,
              },
            ],
          }),
          onSend: (Map<String, dynamic> _) async {},
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  const Key amount = ValueKey<String>('enp-quote-edst-amount-f1');
  const Key atc = ValueKey<String>('enp-quote-edst-atc-f1');

  Future<void> addStamp(WidgetTester tester) async {
    final Finder add = find.byTooltip('Add eDST stamp').first;
    await tester.ensureVisible(add);
    await tester.tap(add);
    await tester.pumpAndSettle();
  }

  String feeText(WidgetTester tester) => tester
      .widget<TextFormField>(
        find.ancestor(
          of: find.text('Document fee (PHP)'),
          matching: find.byType(TextFormField),
        ),
      )
      .controller!
      .text;

  testWidgets('a line without stamps asks for neither', (
    WidgetTester tester,
  ) async {
    await mount(tester);
    expect(find.byKey(amount), findsNothing);
    expect(find.byKey(atc), findsNothing);
  });

  testWidgets('a stamp asks for both, and no longer adds ₱30', (
    WidgetTester tester,
  ) async {
    await mount(tester);
    await addStamp(tester);
    expect(find.byKey(amount), findsOneWidget);
    expect(find.byKey(atc), findsOneWidget);
    expect(feeText(tester), '500');
  });

  testWidgets('the fee moves with the amount typed', (
    WidgetTester tester,
  ) async {
    await mount(tester);
    await addStamp(tester);
    await tester.ensureVisible(find.byKey(amount));
    await tester.enterText(find.byKey(amount), '45');
    await tester.pumpAndSettle();
    expect(feeText(tester), '545');
    await tester.enterText(find.byKey(amount), '20');
    await tester.pumpAndSettle();
    expect(feeText(tester), '520');
  });

  testWidgets('the ATC code takes letters and numbers only', (
    WidgetTester tester,
  ) async {
    await mount(tester);
    await addStamp(tester);
    await tester.ensureVisible(find.byKey(atc));
    await tester.enterText(find.byKey(atc), 'ds-114!');
    await tester.pumpAndSettle();
    expect(
      tester.widget<TextFormField>(find.byKey(atc)).controller!.text,
      'ds114',
    );
  });

  // `dev` refuses an acknowledgment or a jurat line without a stamp ("Acknowledgment and
  // Jurat quotes require at least 1 eDST stamp."), and web opens such a line at one.
  bool removeEnabled(WidgetTester tester) =>
      tester
          .widget<IconButton>(
            find.ancestor(
              of: find.byIcon(Icons.remove).first,
              matching: find.byType(IconButton),
            ),
          )
          .onPressed !=
      null;

  for (final String act in <String>['acknowledgment', 'jurat']) {
    testWidgets('$act opens at one stamp that cannot be removed', (
      WidgetTester tester,
    ) async {
      await mount(tester, act: act);
      expect(find.byKey(amount), findsOneWidget);
      expect(find.byKey(atc), findsOneWidget);
      expect(removeEnabled(tester), isFalse);
      await addStamp(tester);
      expect(removeEnabled(tester), isTrue);
    });
  }

  testWidgets('changing the act to acknowledgment raises the count to one', (
    WidgetTester tester,
  ) async {
    await mount(tester);
    expect(find.byKey(amount), findsNothing);
    expect(removeEnabled(tester), isFalse);

    final Finder field = find.text('Oath / Affirmation').first;
    await tester.ensureVisible(field);
    await tester.tap(field);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Acknowledgment').last);
    await tester.pumpAndSettle();

    expect(find.byKey(amount), findsOneWidget);
    expect(find.byKey(atc), findsOneWidget);
    expect(removeEnabled(tester), isFalse);
  });

  testWidgets(
    'a refused Send scrolls to the field in error and names no field',
    (WidgetTester tester) async {
      await mount(tester, act: 'acknowledgment');
      await tickQuoteConfirmations(tester);
      final Finder send = find.widgetWithText(
        FilledButton,
        'Send quote to client',
      );
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();

      bool onScreen(Finder f) {
        final Rect r = tester.getRect(f);
        return r.top >= 0 && r.bottom <= 874;
      }

      expect(onScreen(find.byKey(amount)), isFalse);
      await tester.tap(send);
      await tester.pumpAndSettle();

      expect(onScreen(find.byKey(amount)), isTrue);
      expect(find.text('Enter the eDST amount paid.'), findsOneWidget);
      expect(find.text('Check the highlighted fields.'), findsOneWidget);
    },
  );

  testWidgets(
    'MQA13-AA after a refused Send, filling a field clears its error at once',
    (WidgetTester tester) async {
      await mount(tester, act: 'acknowledgment');
      await tickQuoteConfirmations(tester);
      final Finder send = find.widgetWithText(
        FilledButton,
        'Send quote to client',
      );
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      await tester.tap(send);
      await tester.pumpAndSettle();
      expect(find.text('Enter the eDST amount paid.'), findsOneWidget);
      expect(find.text('Enter the eDST ATC code.'), findsOneWidget);

      // MQA-13 AA (iOS 1109-25): both lines stayed under filled fields until the next Send.
      await tester.enterText(find.byKey(amount), '30');
      await tester.pumpAndSettle();
      expect(find.text('Enter the eDST amount paid.'), findsNothing);
      await tester.enterText(find.byKey(atc), 'DS125');
      await tester.pumpAndSettle();
      expect(find.text('Enter the eDST ATC code.'), findsNothing);
    },
  );

  testWidgets('MQA13-ATC the stamp fields are not flush against each other', (
    WidgetTester tester,
  ) async {
    await mount(tester, act: 'acknowledgment');
    await tester.ensureVisible(find.byKey(atc));
    await tester.pumpAndSettle();
    final Rect a = tester.getRect(find.byKey(amount));
    final Rect b = tester.getRect(find.byKey(atc));
    expect(b.top - a.bottom, greaterThanOrEqualTo(8));
  });
}
