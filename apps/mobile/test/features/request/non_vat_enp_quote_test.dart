import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/presentation/widgets/request_fee_card.dart';

import '../../support/harness.dart';

/// A Non-VAT ENP's quote carries no VAT line.
///
/// The server grew a `vatApplicable` flag: an ENP registered Non-VAT quotes without VAT, so
/// `vatPhp` arrives as a legitimate zero rather than "not computed yet". Web drops the row
/// outright (`showVat`), and the fee card's own rule is that a ₱0 part is not drawn — it is
/// "noise between rows that carry money". VAT was the one row drawn unconditionally, which
/// was only ever safe while every quote carried 12%.
void main() {
  group('a Non-VAT ENP quote', () {
    // 300 notarial + 9 card MDR, no VAT. Qredits are the ENP's cost, never the client's.
    const FeeBreakdown nonVat = FeeBreakdown(
      notarialFeePhp: 300,
      convenienceFeePhp: 0,
      processingFeePhp: 9,
      vatPhp: 0,
      totalPhp: 309,
      qreditsConsumed: 2,
      processingFeeLabel: 'Card · 3%',
    );

    testWidgets('itemises without claiming a VAT charge', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const RequestFeeCard(fee: nonVat),
        theme: AppTheme.light(),
      );

      // The breakdown is drawn — the parts still add up to the server's total.
      expect(nonVat.isConsistent, isTrue);
      expect(find.text('Notarial fee'), findsOneWidget);
      expect(find.text('Card · 3%'), findsOneWidget);

      // ...but no VAT row, and no ₱0 standing in for one.
      expect(find.text('VAT'), findsNothing);
      expect(find.text('₱0'), findsNothing);
    });

    testWidgets('a VAT-registered ENP still shows the VAT row', (
      WidgetTester tester,
    ) async {
      const FeeBreakdown withVat = FeeBreakdown(
        notarialFeePhp: 300,
        convenienceFeePhp: 0,
        processingFeePhp: 9,
        vatPhp: 37,
        totalPhp: 346,
        processingFeeLabel: 'Card · 3%',
      );

      await pumpComponent(
        tester,
        const RequestFeeCard(fee: withVat),
        theme: AppTheme.light(),
      );

      expect(find.text('VAT'), findsOneWidget);
    });
  });
}
