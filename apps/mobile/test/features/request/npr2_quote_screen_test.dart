import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/signing_plan.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// NPR-2 — what the quote screen offers, and to whom.
///
/// The model tests next door prove the rules; these prove the screen obeys them, because a
/// correct `allowsCashPayment` that no control reads is the gap this ticket is about.
void main() {
  BookingQuote quote({
    SessionMode? mode,
    int total = 1500,
    SigningPlan plan = const SigningPlan.unstated(),
    List<DateTime> slots = const <DateTime>[],
  }) => BookingQuote(
    appointmentId: 'r1',
    isPaymentRequired: total > 0,
    totalFeePhp: total,
    isPaid: false,
    sessionMode: mode,
    offeredSlots: slots,
    documentLines: <QuotedDocument>[
      QuotedDocument(label: 'Deed of Sale', feePhp: total, plan: plan),
    ],
  );

  Widget screen(
    BookingQuote? value, {
    bool withCash = true,
    bool withCancelBooking = false,
  }) => BookingQuoteScreen(
    quote: value,
    onAccept: (DateTime? _) {},
    onAcceptCash: withCash && (value?.allowsCashPayment ?? false)
        ? (DateTime? _) {}
        : null,
    onCancelBooking: withCancelBooking ? () {} : null,
    onPay: (DateTime? _) {},
    onCheckPayment: () {},
    onCancel: () {},
    onBack: () {},
  );

  group('NPR2 — cash is offered exactly where the server allows it', () {
    testWidgets('an in-person quote offers it', (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpComponent(
        tester,
        screen(quote(mode: SessionMode.inPerson)),
        chrome: PumpChrome.bare,
      );
      await tester.pumpAndSettle();

      expect(
        find.widgetWithText(QButton, l10n.reqQuoteAcceptCash),
        findsOneWidget,
      );
      // SF-24 — the consequence is stated before the tap, not after it.
      expect(find.textContaining('settle'), findsWidgets);
    });

    for (final SessionMode mode in <SessionMode>[
      SessionMode.remote,
      SessionMode.hybrid,
    ]) {
      testWidgets('a $mode quote does not', (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        await pumpComponent(
          tester,
          screen(quote(mode: mode)),
          chrome: PumpChrome.bare,
        );
        await tester.pumpAndSettle();

        // Absent rather than disabled: `acceptQuote` refuses cash outright here, so the
        // honest answer is that this is not one of the ways to pay.
        expect(
          find.widgetWithText(QButton, l10n.reqQuoteAcceptCash),
          findsNothing,
        );
      });
    }

    testWidgets('a zero-fee in-person quote has nothing to settle', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpComponent(
        tester,
        screen(quote(mode: SessionMode.inPerson, total: 0)),
        chrome: PumpChrome.bare,
      );
      await tester.pumpAndSettle();

      expect(
        find.widgetWithText(QButton, l10n.reqQuoteAcceptCash),
        findsNothing,
        reason: 'there is no money to hand over, so "pay in person" is not an action',
      );
    });
  });

  group('NPR2 — the signing plan reaches the screen', () {
    testWidgets('roles and each signer\'s own time are shown', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final SigningPlan plan = SigningPlan.fromJson(<String, Object?>{
        'signingMode': 'live',
        'expectedSessionSignerCount': 3,
        'sessionSignerSlots': <Object?>[
          <String, Object?>{
            'role': 'principal',
            'scheduledAt': '2026-09-01T06:00:00.000Z',
          },
          <String, Object?>{
            'role': 'witness',
            'scheduledAt': '2026-09-01T07:00:00.000Z',
          },
        ],
      });

      await pumpComponent(
        tester,
        screen(quote(mode: SessionMode.remote, plan: plan)),
        chrome: PumpChrome.bare,
      );
      await tester.pumpAndSettle();

      expect(find.text(l10n.reqQuoteSigningTitle), findsOneWidget);
      expect(find.text(l10n.reqQuoteSigningModeLive), findsOneWidget);
      expect(find.text(l10n.reqQuoteSignerCount(3)), findsOneWidget);
      // Two distinct times, stated separately. Collapsing them would hide that this is not
      // one meeting everybody attends.
      expect(find.text(l10n.reqQuoteSchedulesSplit), findsOneWidget);
      expect(find.textContaining(l10n.reqQuoteSignerRoleWitness), findsWidgets);
    });

    testWidgets('a quote with no stated plan shows no signing card', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpComponent(
        tester,
        screen(quote(mode: SessionMode.remote)),
        chrome: PumpChrome.bare,
      );
      await tester.pumpAndSettle();

      expect(
        find.text(l10n.reqQuoteSigningTitle),
        findsNothing,
        reason: 'an older quote states no plan, and inventing one would be worse',
      );
    });
  });

  group('NPR2 — cancelling a booking is its own action', () {
    testWidgets('offered only once there is a booking', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpComponent(
        tester,
        screen(quote(mode: SessionMode.remote)),
        chrome: PumpChrome.bare,
      );
      await tester.pumpAndSettle();

      expect(find.widgetWithText(QButton, l10n.apptCancelAction), findsNothing);
    });

    testWidgets('and is distinct from declining the quote', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpComponent(
        tester,
        screen(quote(mode: SessionMode.remote), withCancelBooking: true),
        chrome: PumpChrome.bare,
      );
      await tester.pumpAndSettle();

      // Both present, because they are different acts: declining an unanswered quote costs
      // nothing, cancelling a booked appointment may cost a fee on the next one.
      expect(
        find.widgetWithText(QButton, l10n.apptCancelAction),
        findsOneWidget,
      );
      expect(find.widgetWithText(QButton, l10n.reqQuoteCancel), findsOneWidget);
    });
  });
}
