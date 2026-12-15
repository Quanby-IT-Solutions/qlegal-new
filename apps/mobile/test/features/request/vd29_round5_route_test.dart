import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

/// VD-29 round 5, #8-#11 and #13: the quote route after a direct payment.
ExternalQuotePayment external({String proofStatus = 'submitted'}) =>
    ExternalQuotePayment.fromJson(<String, Object?>{
      'details': <String, Object?>{
        'method': 'gcash',
        'accountName': 'Atty. Maria Reyes',
        'accountNumber': '09171234567',
      },
      'proofStatus': proofStatus,
      'referenceNo': 'REF-77',
      'proofSubmittedAt': null,
      'rejectionReason': null,
      'hasProof': true,
    })!;

class _FakeRequestClient extends UnavailableRequestClient {
  _FakeRequestClient();

  bool paid = false;
  bool paymentEndpointFails = false;
  String booking = 'confirmed';
  int accepts = 0;

  @override
  Future<QuotePayment> quotePaymentStatus(String appointmentId) async {
    if (paymentEndpointFails) throw StateError('400');
    return QuotePayment(
      appointmentId: 'appt-1',
      isPaid: paid,
      totalFeePhp: 1120,
      externalPayment: external(),
    );
  }

  @override
  Future<String?> bookingStatus(String appointmentId) async => booking;

  @override
  Future<({String? status, String? quotePaymentChannel})> bookingState(
    String appointmentId,
  ) async => (status: booking, quotePaymentChannel: 'external');

  @override
  Future<void> acceptQuote(String appointmentId) async => accepts++;
}

BookingQuote review(String status) => BookingQuote(
  appointmentId: 'review-1',
  isPaymentRequired: true,
  totalFeePhp: 1000,
  isPaid: false,
  status: status,
  quoteAppointmentId: 'appt-1',
  sessionMode: SessionMode.remote,
);

late _FakeRequestClient client;
late StreamController<int> events;
String reviewStatus = 'quote_sent';

Future<void> pumpRoute(WidgetTester tester) async {
  await tester.binding.setSurfaceSize(const Size(402, 874));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  client = _FakeRequestClient();
  events = StreamController<int>.broadcast();
  addTearDown(events.close);
  final GoRouter router = GoRouter(
    routes: <RouteBase>[
      GoRoute(
        path: '/',
        builder: (BuildContext _, GoRouterState _) =>
            BookingQuoteRoute(appointmentId: 'review-1', onBack: () {}),
      ),
      GoRoute(
        path: AppRoutes.sessionLobby,
        builder: (BuildContext _, GoRouterState state) => Scaffold(
          body: Text('lobby:${state.uri.queryParameters['appointmentId']}'),
        ),
      ),
    ],
  );
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        requestClientProvider.overrideWithValue(client),
        enpAppointmentEventsProvider.overrideWith((Ref ref) => events.stream),
        reviewQuoteProvider(
          'review-1',
        ).overrideWith((Ref ref) async => review(reviewStatus)),
        reviewQuoteChargeProvider('appt-1').overrideWith(
          (Ref ref) async => client.paymentEndpointFails
              ? throw StateError('400')
              : QuotePayment(
                  appointmentId: 'appt-1',
                  isPaid: client.paid,
                  totalFeePhp: 1120,
                  externalPayment: external(),
                ),
        ),
        bookedAppointmentStatusProvider(
          'appt-1',
        ).overrideWith((Ref ref) async => client.booking),
      ],
      child: MaterialApp.router(
        routerConfig: router,
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets(
    '#8 the live poll after the notary confirmed: no snackbar, no accept, '
    'Payment confirmed card',
    (WidgetTester tester) async {
      reviewStatus = 'quote_sent';
      await pumpRoute(tester);
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      expect(
        find.byKey(const Key('booking-quote-proof-check')),
        findsNothing,
      );
      expect(
        find.byKey(const Key('booking-quote-waiting-confirmation')),
        findsOneWidget,
      );

      await tester.pump(const Duration(seconds: 11));
      await tester.pumpAndSettle();
      expect(find.text(l10n.reqQuotePayNotYet), findsNothing);
      expect(
        find.byKey(const Key('booking-quote-payment-confirmed')),
        findsNothing,
      );

      // The notary confirms: the charge reads paid and the review turns approved.
      client.paid = true;
      reviewStatus = 'approved';
      await tester.pump(const Duration(seconds: 11));
      await tester.pumpAndSettle();
      expect(find.text(l10n.reqQuotePayNotYet), findsNothing);
      expect(client.accepts, 0);
      expect(
        find.byKey(const Key('booking-quote-payment-confirmed')),
        findsOneWidget,
      );
    },
  );

  testWidgets(
    '#11 a socket event shows Join session once the appointment is in_session, '
    'and #13 Join session opens the session lobby',
    (WidgetTester tester) async {
      reviewStatus = 'approved';
      await pumpRoute(tester);
      client.paid = true;
      expect(
        find.byKey(const Key('booking-quote-payment-confirmed')),
        findsOneWidget,
      );
      // Join session shows, disabled until the appointment is in_session.
      final Finder joinBefore = find.byKey(
        const Key('booking-quote-join-session'),
      );
      expect(joinBefore, findsOneWidget);
      expect(
        tester
            .widget<FilledButton>(
              find.descendant(
                of: joinBefore,
                matching: find.byType(FilledButton),
              ),
            )
            .onPressed,
        isNull,
      );

      client.booking = 'in_session';
      client.paymentEndpointFails = true;
      events.add(1);
      await tester.pumpAndSettle();
      final Finder join = find.byKey(const Key('booking-quote-join-session'));
      expect(join, findsOneWidget);
      expect(
        find.byKey(const Key('booking-quote-payment-confirmed')),
        findsOneWidget,
      );

      await tester.tap(join);
      await tester.pumpAndSettle();
      expect(find.text('lobby:appt-1'), findsOneWidget);
    },
  );

  testWidgets('#11 the 10 s foreground poll shows Join session', (
    WidgetTester tester,
  ) async {
    reviewStatus = 'approved';
    await pumpRoute(tester);
    client.paid = true;
    client.booking = 'in_session';
    await tester.pump(const Duration(seconds: 11));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('booking-quote-join-session')), findsOneWidget);
  });
}
