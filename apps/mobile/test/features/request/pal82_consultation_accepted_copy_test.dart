import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

/// PAL-82 (CON-DEV-3): the accepted message on a consultation states the booked time and
/// never says the client chose it; a notarisation keeps its own two messages.
void main() {
  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: child),
  );

  Future<void> pumpAccepted(WidgetTester tester, BookingQuote quote) async {
    await tester.pumpWidget(
      wrap(
        BookingQuoteScreen(
          quote: quote,
          isAccepted: true,
          onAccept: (DateTime? _) {},
          onCancel: () {},
          onBack: () {},
        ),
      ),
    );
    await tester.pump();
  }

  BookingQuote consultation({List<DateTime> slots = const <DateTime>[]}) =>
      BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: false,
        totalFeePhp: 0,
        isPaid: false,
        purpose: AppointmentPurpose.consultation,
        sessionMode: SessionMode.remote,
        durationMinutes: 30,
        offeredSlots: slots,
      );

  testWidgets(
    'PAL82-T01: an accepted consultation states the booked time, with no '
    '"meeting", "notary" or "the time you chose"',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final DateTime at = DateTime(2026, 10, 9, 15);
      await pumpAccepted(tester, consultation(slots: <DateTime>[at]));

      final String expected = l10n.reqQuoteAcceptedConsultation(
        PhFormats.dateTime(at),
      );
      expect(find.text(expected), findsOneWidget);
      expect(find.text(l10n.reqQuoteAcceptedVideo), findsNothing);
      for (final String banned in <String>[
        'meeting',
        'notary',
        'the time you chose',
      ]) {
        expect(
          expected.toLowerCase().contains(banned),
          isFalse,
          reason: banned,
        );
        expect(
          l10n.reqQuoteAcceptedConsultationNoTime.toLowerCase().contains(
            banned,
          ),
          isFalse,
          reason: banned,
        );
      }
    },
  );

  testWidgets(
    'PAL82-T02: an accepted consultation with no fixed time states none',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpAccepted(tester, consultation());
      expect(
        find.text(l10n.reqQuoteAcceptedConsultationNoTime),
        findsOneWidget,
      );
    },
  );

  testWidgets(
    'PAL82-T03: a notarisation keeps the video and in-person messages',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      BookingQuote notarisation(SessionMode mode) => BookingQuote(
        appointmentId: 'r2',
        isPaymentRequired: false,
        totalFeePhp: 0,
        isPaid: false,
        sessionMode: mode,
      );

      await pumpAccepted(tester, notarisation(SessionMode.remote));
      expect(find.text(l10n.reqQuoteAcceptedVideo), findsOneWidget);

      await pumpAccepted(tester, notarisation(SessionMode.inPerson));
      expect(find.text(l10n.reqQuoteAcceptedInPerson), findsOneWidget);
    },
  );
}
