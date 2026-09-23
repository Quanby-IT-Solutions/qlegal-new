import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

/// PAL-16 — the fee breakdown carries the Qredits platform fee.
///
/// **The defect.** `FeeBreakdown` never read `qreditsFeePhp` / `qreditsConsumed`, and
/// `isConsistent` summed only notarial + convenience + processing + VAT. The server's own
/// total (`meeting-payment-breakdown.ts`) is
/// `notarial + qreditsFeePhp + convenienceFeePhp + processingFeePhp + vatPhp`, so whenever
/// a Qredits fee was non-zero the client's sum fell short of `totalPhp`, `isConsistent`
/// went false, and `RequestFeeCard` hid the whole itemisation — the same "incomplete
/// breakdown, no breakdown at all" rule that is correct for a genuinely malformed quote,
/// firing on a quote that was actually fine.
void main() {
  /// The real staging payload shape (PAL-16 ticket): notarial 30, Qredits fee 150 (3
  /// consumed), processing 5, VAT 22, total 207 — `30 + 150 + 0 + 5 + 22 == 207`.
  const FeeBreakdown withQredits = FeeBreakdown(
    notarialFeePhp: 30,
    qreditsConsumed: 3,
    qreditsFeePhp: 150,
    convenienceFeePhp: 0,
    processingFeePhp: 5,
    vatPhp: 22,
    totalPhp: 207,
    processingFeeLabel: 'Card · 3%',
  );

  group('PAL16-T01 — the Qredits fee counts towards the total', () {
    test('isConsistent is true once qreditsFeePhp is in the sum', () {
      expect(withQredits.isConsistent, isTrue);
    });

    test('a Qredits fee that is NOT counted is exactly the old defect', () {
      // Pinning the failure mode: summing the four legacy parts alone falls short of
      // the total by exactly the Qredits fee, which is why the card used to vanish.
      const int legacySum = 30 + 0 + 5 + 22;
      expect(legacySum, isNot(207));
      expect(207 - legacySum, 150);
    });

    test('fromJson parses the real staging payload shape', () {
      final FeeBreakdown? parsed =
          FeeBreakdown.fromJson(const <String, Object?>{
            'notarialFeePhp': 30,
            'qreditsFeePhp': 150,
            'qreditsConsumed': 3,
            'processingFeePhp': 5,
            'vatPhp': 22,
            'totalPhp': 207,
            'convenienceFeePhp': 0,
            'processingFeeLabel': 'Card · 3%',
          });

      expect(parsed, isNotNull);
      expect(parsed!.qreditsFeePhp, 150);
      expect(parsed.qreditsConsumed, 3);
      expect(parsed.isConsistent, isTrue);
    });

    test(
      'absent qredits fields default to zero — the old wire shape still parses',
      () {
        final FeeBreakdown? parsed =
            FeeBreakdown.fromJson(const <String, Object?>{
              'notarialFeePhp': 500,
              'convenienceFeePhp': 100,
              'processingFeePhp': 15,
              'vatPhp': 74,
              'totalPhp': 689,
            });

        expect(parsed, isNotNull);
        expect(parsed!.qreditsFeePhp, 0);
        expect(parsed.qreditsConsumed, 0);
        expect(parsed.isConsistent, isTrue);
      },
    );
  });

  group('PAL16-T02 — RequestFeeCard shows the platform fee row', () {
    Widget card(FeeBreakdown fee) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(body: RequestFeeCard(fee: fee)),
    );

    testWidgets('a Qredits fee above zero renders its own row', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(card(withQredits));
      await tester.pump();

      expect(find.text(l10n.reqReviewFeePlatform), findsOneWidget);
      expect(find.text(PhFormats.currency(150)), findsOneWidget);
      // The rest of the itemisation is still there — this was hidden entirely before
      // the fix, not just missing one row.
      expect(find.text(l10n.reqReviewFeeNotarial), findsOneWidget);
      expect(find.text('Card · 3%'), findsOneWidget);
      expect(find.text(l10n.reqReviewFeeVat), findsOneWidget);
      expect(find.textContaining(PhFormats.currency(207)), findsOneWidget);
    });

    testWidgets('no Qredits fee means no platform fee row, same as web', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      const FeeBreakdown noQredits = FeeBreakdown(
        notarialFeePhp: 500,
        convenienceFeePhp: 100,
        processingFeePhp: 15,
        vatPhp: 74,
        totalPhp: 689,
      );
      await tester.pumpWidget(card(noQredits));
      await tester.pump();

      expect(find.text(l10n.reqReviewFeePlatform), findsNothing);
    });
  });
}
