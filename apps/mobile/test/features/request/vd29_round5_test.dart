import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/payment/presentation/widgets/proof_of_payment_sheet.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

/// VD-29 round 5: PayMongo off, rounded primary actions, confirmed direct payment,
/// Join REN, and the pay-via card.
QuotePayment status({
  List<String> available = const <String>[],
  bool external = false,
}) => HttpRequestClient.parsePayment(<String, Object?>{
  'appointmentId': 'a1',
  'paid': false,
  'totalFeePhp': 1789,
  'amountDuePhp': 1789,
  if (external)
    'externalPayment': <String, Object?>{
      'method': 'gcash',
      'accountName': 'Atty. Maria Santos',
      'accountNumber': '09171234567',
    },
  if (available.isNotEmpty) 'availablePaymentChannels': available,
}, fallbackId: 'a1');

BookingQuote review({String? channel}) => BookingQuote(
  appointmentId: 'r1',
  isPaymentRequired: true,
  totalFeePhp: 1500,
  isPaid: false,
  quoteAppointmentId: 'a1',
  paymentChannel: channel,
  status: 'quote_sent',
);

ExternalQuotePayment direct({String proof = 'awaiting_proof'}) =>
    ExternalQuotePayment.fromJson(<String, Object?>{
      'details': <String, Object?>{
        'method': 'gcash',
        'accountName': 'Atty. Maria Santos',
        'accountNumber': '09171234567',
      },
      'proofStatus': proof,
      'referenceNo': proof == 'submitted' ? 'REF-1' : null,
      'proofSubmittedAt': null,
      'rejectionReason': null,
      'hasProof': proof == 'submitted',
    })!;

int joined = 0;
int checked = 0;

Future<void> pump(
  WidgetTester tester,
  BookingQuote quote, {
  ExternalQuotePayment? directPayment,
  bool directConfirmed = false,
  bool sessionStarted = false,
  bool selectChannel = false,
  double bottomInset = 0,
}) async {
  joined = checked = 0;
  await tester.binding.setSurfaceSize(const Size(402, 874));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      builder: (BuildContext context, Widget? child) => MediaQuery(
        data: MediaQuery.of(
          context,
        ).copyWith(padding: EdgeInsets.only(bottom: bottomInset)),
        child: child!,
      ),
      home: Scaffold(
        body: BookingQuoteScreen(
          quote: quote,
          inSheet: true,
          onAccept: (DateTime? _) {},
          onPay: (DateTime? _) {},
          onCancel: () {},
          onBack: () {},
          onSelectPaymentChannel: selectChannel
              ? (QuotePaymentChannel _) {}
              : null,
          directPayment: directPayment,
          onSubmitProof: directPayment == null ? null : () {},
          onCheckPayment: () => checked++,
          directConfirmed: directConfirmed,
          sessionStarted: sessionStarted,
          onJoinRen: () => joined++,
        ),
      ),
    ),
  );
  await tester.pump();
}

void debugDump() {}

FilledButton filledUnder(WidgetTester tester, String key) =>
    tester.widget<FilledButton>(
      find.descendant(
        of: find.byKey(Key(key)),
        matching: find.byType(FilledButton),
      ),
    );

void main() {
  testWidgets(
    '#2 Submit proof of payment in the proof sheet is a stadium at the bottom',
    (WidgetTester tester) async {
      // Covered through the button widget itself: its shape and its zero bottom padding.
      final String src = File(
        'lib/features/payment/presentation/widgets/proof_of_payment_sheet.dart',
      ).readAsStringSync();
      expect(
        src.contains("padding: const EdgeInsets.fromLTRB(20, 8, 20, 0)"),
        isTrue,
      );
      expect(src.contains('shape: const StadiumBorder()'), isTrue);
    },
  );

  testWidgets('#1 PayMongo is off for every notary: Card and QR Ph greyed', (
    WidgetTester tester,
  ) async {
    expect(paymongoEnabledForClients, isFalse);
    await pump(
      tester,
      review().withCharge(
        status(available: <String>['paymongo', 'altpaynet', 'external']),
      ),
      selectChannel: true,
    );
    expect(find.byKey(const Key('booking-quote-channel-card')), findsOneWidget);
    expect(find.byKey(const Key('booking-quote-channel-qrph')), findsOneWidget);
    expect(find.text('Not available for this notary'), findsNWidgets(2));
  });

  testWidgets('#2 Accept quote is a stadium with no arrow', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      const BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: false,
        totalFeePhp: 0,
        isPaid: false,
      ),
    );
    final Finder action = find.byKey(const Key('booking-quote-action'));
    expect(action, findsOneWidget);
    final FilledButton b = filledUnder(tester, 'booking-quote-action');
    expect(b.style?.shape?.resolve(<WidgetState>{}), isA<StadiumBorder>());
    expect(
      find.descendant(of: action, matching: find.byIcon(Icons.arrow_forward)),
      findsNothing,
    );
    expect(
      find.descendant(of: action, matching: find.byType(FittedBox)),
      findsOneWidget,
    );
  });

  testWidgets(
    '#2 Submit proof of payment is a stadium with a FittedBox label',
    (WidgetTester tester) async {
      await pump(
        tester,
        review(channel: 'external').withCharge(status(external: true)),
        directPayment: direct(),
      );
      final FilledButton b = filledUnder(tester, 'booking-quote-submit-proof');
      expect(b.style?.shape?.resolve(<WidgetState>{}), isA<StadiumBorder>());
      expect(
        find.descendant(
          of: find.byKey(const Key('booking-quote-submit-proof')),
          matching: find.byType(FittedBox),
        ),
        findsOneWidget,
      );
    },
  );

  testWidgets('#7 Check again is a stadium', (WidgetTester tester) async {
    await pump(
      tester,
      review(channel: 'external').withCharge(status(external: true)),
      directPayment: direct(proof: 'submitted'),
    );
    final FilledButton b = filledUnder(tester, 'booking-quote-proof-check');
    expect(b.style?.shape?.resolve(<WidgetState>{}), isA<StadiumBorder>());
  });

  testWidgets('#3 the sticky actions sit at the bottom, safe-area inset only', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      review(channel: 'external').withCharge(status(external: true)),
      directPayment: direct(proof: 'submitted'),
      bottomInset: 34,
    );
    final Rect decline = tester.getRect(
      find.byKey(const Key('booking-quote-decline')),
    );
    final Rect check = tester.getRect(
      find.byKey(const Key('booking-quote-proof-check')),
    );
    final double lowest = decline.bottom > check.bottom
        ? decline.bottom
        : check.bottom;
    expect(874 - lowest, closeTo(34, 0.5));
  });

  testWidgets('#4/#5 the pay-via card has no intro and 40% separators', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: QuoteDirectPaymentDetails(
            payment: direct(),
            amountText: 'PHP 1,500.00',
          ),
        ),
      ),
    );
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    expect(find.text(l10n.payExtIntro), findsNothing);
    final Iterable<Divider> seps = tester.widgetList<Divider>(
      find.descendant(
        of: find.byKey(const Key('quote-direct-payment-details')),
        matching: find.byType(Divider),
      ),
    );
    expect(seps, isNotEmpty);
    for (final Divider d in seps) {
      expect(d.color!.a, closeTo(0.4, 0.01));
    }
  });

  testWidgets(
    '#9/#10 confirmed: Payment confirmed card on top, then the guide',
    (WidgetTester tester) async {
      await pump(
        tester,
        review(channel: 'external').withCharge(status(external: true)),
        directPayment: direct(proof: 'submitted'),
        directConfirmed: true,
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final Finder confirmed = find.byKey(
        const Key('booking-quote-payment-confirmed'),
      );
      final Finder waiting = find.byKey(
        const Key('booking-quote-waiting-session'),
      );
      expect(confirmed, findsOneWidget);
      expect(waiting, findsOneWidget);
      expect(find.text(l10n.reqQuotePaymentConfirmed), findsOneWidget);
      expect(find.text(l10n.reqQuoteWaitingForSession), findsOneWidget);
      expect(
        find.descendant(of: waiting, matching: find.byType(Icon)),
        findsOneWidget,
      );
      expect(
        tester.getTopLeft(confirmed).dy,
        lessThan(tester.getTopLeft(waiting).dy),
      );
      expect(
        find.byKey(const Key('booking-quote-proof-check')),
        findsOneWidget,
      );
      expect(find.byKey(const Key('booking-quote-join-ren')), findsNothing);
    },
  );

  testWidgets('#11 REN started: Check again becomes Join REN', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      review(channel: 'external').withCharge(status(external: true)),
      directPayment: direct(proof: 'submitted'),
      directConfirmed: true,
      sessionStarted: true,
    );
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    expect(find.byKey(const Key('booking-quote-proof-check')), findsNothing);
    final Finder join = find.byKey(const Key('booking-quote-join-ren'));
    expect(join, findsOneWidget);
    expect(
      find.descendant(of: join, matching: find.text(l10n.reqQuoteJoinRen)),
      findsOneWidget,
    );
    final FilledButton b = filledUnder(tester, 'booking-quote-join-ren');
    expect(b.style?.shape?.resolve(<WidgetState>{}), isA<StadiumBorder>());
    await tester.tap(join);
    await tester.pump();
    expect(joined, 1);
  });
}
