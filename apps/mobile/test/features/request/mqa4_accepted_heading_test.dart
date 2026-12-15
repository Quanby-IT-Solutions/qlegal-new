import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

/// MQA-4 (PAL-179): once the quote is accepted the heading says so, and the "has reviewed
/// your request" intro is gone; before acceptance both read as they always did.
void main() {
  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: child),
  );

  BookingQuote quote(AppointmentPurpose purpose) => BookingQuote(
    appointmentId: 'r1',
    isPaymentRequired: false,
    totalFeePhp: 0,
    isPaid: false,
    purpose: purpose,
    sessionMode: SessionMode.remote,
    durationMinutes: 30,
  );

  Future<void> pump(
    WidgetTester tester,
    AppointmentPurpose purpose, {
    required bool accepted,
  }) async {
    await tester.pumpWidget(
      wrap(
        BookingQuoteScreen(
          quote: quote(purpose),
          isAccepted: accepted,
          onAccept: (DateTime? _) {},
          onCancel: () {},
          onBack: () {},
        ),
      ),
    );
    await tester.pump();
  }

  for (final AppointmentPurpose purpose in <AppointmentPurpose>[
    AppointmentPurpose.notarization,
    AppointmentPurpose.consultation,
  ]) {
    testWidgets('MQA4-T01 ${purpose.name}: before accepting, Review notary quote '
        'and the intro', (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pump(tester, purpose, accepted: false);

      expect(find.text(l10n.reqQuoteTitle), findsOneWidget);
      expect(find.text(l10n.reqQuoteTitleAccepted), findsNothing);
      expect(
        find.text(
          purpose == AppointmentPurpose.consultation
              ? "Your lawyer has reviewed your request and sent a quote."
              : "The notary has reviewed your request and provided the available quote.",
        ),
        // VD-29 redesign: the intro is removed.
        findsNothing,
      );
    });

    testWidgets('MQA4-T02 ${purpose.name}: after accepting, Quote accepted '
        'and no intro', (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pump(tester, purpose, accepted: true);

      expect(find.text('Quote accepted'), findsOneWidget);
      expect(find.text(l10n.reqQuoteTitle), findsNothing);
      expect(find.text("The notary has reviewed your request and provided the available quote."), findsNothing);
      expect(find.text("Your lawyer has reviewed your request and sent a quote."), findsNothing);
    });
  }
}
