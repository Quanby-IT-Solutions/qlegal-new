import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/operational_gate.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

/// PAL-81 (CON-DEV-2): a quote reopened after paying must open settled, with no second
/// "Pay and accept", and offer "Cancel this booking" only while the booking's own status
/// allows it.
void main() {
  BookingQuote quote({required String status}) => BookingQuote(
    appointmentId: 'review-1',
    isPaymentRequired: true,
    totalFeePhp: 150,
    isPaid: false,
    status: status,
    quoteAppointmentId: 'appt-1',
    sessionMode: SessionMode.remote,
  );

  // A real, itemised charge: the screen refuses to accept a price it cannot itemise.
  QuotePayment charge({required bool paid}) => QuotePayment(
    appointmentId: 'appt-1',
    isPaid: paid,
    totalFeePhp: 174,
    breakdown: const FeeBreakdown(
      notarialFeePhp: 150,
      convenienceFeePhp: 0,
      processingFeePhp: 6,
      vatPhp: 18,
      totalPhp: 174,
    ),
  );

  Future<_AcceptRecorder> pumpRoute(
    WidgetTester tester, {
    required BookingQuote reviewQuote,
    required QuotePayment payment,
    String? bookingStatus,
  }) async {
    final _AcceptRecorder client = _AcceptRecorder();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          requestClientProvider.overrideWithValue(client),
          isFeatureEnabledProvider(
            FeatureFlag.payments,
          ).overrideWithValue(true),
          reviewQuoteProvider('review-1').overrideWith((Ref ref) async {
            return reviewQuote;
          }),
          reviewQuoteChargeProvider('appt-1').overrideWith((Ref ref) async {
            return payment;
          }),
          bookedAppointmentStatusProvider('appt-1').overrideWith((
            Ref ref,
          ) async {
            return bookingStatus;
          }),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: BookingQuoteRoute(appointmentId: 'review-1', onBack: () {}),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return client;
  }

  group('PAL-81: a reopened paid quote', () {
    testWidgets(
      'PAL81-T01: an approved, paid quote with a confirmed booking opens settled: '
      'Continue and Cancel, no Pay',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        await pumpRoute(
          tester,
          reviewQuote: quote(status: 'approved'),
          payment: charge(paid: true),
          bookingStatus: 'confirmed',
        );

        expect(find.byKey(const Key('booking-quote-done')), findsOneWidget);
        expect(
          find.byKey(const Key('booking-quote-cancel-booking')),
          findsOneWidget,
        );
        expect(find.byKey(const Key('booking-quote-action')), findsNothing);
        expect(
          find.text(l10n.reqQuotePayAction(PhFormats.currency(174))),
          findsNothing,
        );
      },
    );

    for (final String ended in <String>['in_session', 'ended', 'cancelled']) {
      testWidgets(
        'PAL81-T02: a booking that is $ended opens read-only: no Pay, no Cancel',
        (WidgetTester tester) async {
          await pumpRoute(
            tester,
            reviewQuote: quote(status: 'approved'),
            payment: charge(paid: true),
            bookingStatus: ended,
          );

          expect(find.byKey(const Key('booking-quote-done')), findsOneWidget);
          expect(
            find.byKey(const Key('booking-quote-cancel-booking')),
            findsNothing,
          );
          expect(find.byKey(const Key('booking-quote-action')), findsNothing);
        },
      );
    }

    testWidgets(
      'PAL81-T03: paid but not yet accepted offers Accept, never a second Pay, '
      'and accepts as paid online',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        final _AcceptRecorder client = await pumpRoute(
          tester,
          reviewQuote: quote(status: 'quote_sent'),
          payment: charge(paid: true),
        );

        expect(
          find.text(l10n.reqQuotePayAction(PhFormats.currency(174))),
          findsNothing,
        );
        final Finder action = find.byKey(const Key('booking-quote-action'));
        expect(
          find.descendant(of: action, matching: find.text(l10n.reqQuoteAccept)),
          findsOneWidget,
        );

        await tester.ensureVisible(action);
        await tester.pumpAndSettle();
        await tester.tap(action);
        await tester.pumpAndSettle();
        expect(client.paidOnline, <bool>[true]);
      },
    );

    testWidgets('PAL81-T04: an unpaid open quote still asks for payment', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpRoute(
        tester,
        reviewQuote: quote(status: 'quote_sent'),
        payment: charge(paid: false),
      );
      expect(
        find.text(l10n.reqQuotePayAction(PhFormats.currency(174))),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('booking-quote-cancel-booking')),
        findsNothing,
      );
    });
  });

  group('PAL-81: the facts the screen reads', () {
    test('PAL81-T05: withCharge carries the charge\'s paid flag', () {
      expect(
        quote(status: 'quote_sent').withCharge(charge(paid: true)).isPaid,
        isTrue,
      );
      expect(
        quote(status: 'quote_sent').withCharge(charge(paid: false)).isPaid,
        isFalse,
      );
    });

    test('PAL81-T06: answered statuses, and the server\'s cancel rule', () {
      for (final String s in <String>[
        'approved',
        'rejected',
        'declined',
        'cancelled',
      ]) {
        expect(quote(status: s).isAnswered, isTrue, reason: s);
      }
      for (final String s in <String>['open', 'pending', 'quote_sent']) {
        expect(quote(status: s).isAnswered, isFalse, reason: s);
      }
      // canClientCancelAppointment: pending, quote_sent, confirmed only.
      for (final String s in <String>['pending', 'quote_sent', 'confirmed']) {
        expect(clientCanCancelBooking(s), isTrue, reason: s);
      }
      for (final String s in <String>[
        'in_session',
        'ended',
        'declined',
        'cancelled',
      ]) {
        expect(clientCanCancelBooking(s), isFalse, reason: s);
      }
    });
  });
}

class _AcceptRecorder extends UnavailableRequestClient {
  final List<bool> paidOnline = <bool>[];

  @override
  Future<void> acceptReviewQuote(
    String requestId, {
    DateTime? selectedSlot,
    bool wasPaidOnline = false,
    bool payInCash = false,
    bool confirmHybridSetup = false,
  }) async {
    paidOnline.add(wasPaidOnline);
  }
}
