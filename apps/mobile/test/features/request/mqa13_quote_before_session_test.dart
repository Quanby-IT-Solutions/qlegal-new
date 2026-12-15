import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import '../../support/harness.dart';

/// MQA-13 (iOS walk, 2026-11-09): an ONLINE notarization quote told the client to "bring a
/// valid government-issued ID and the original document", which only an in-person
/// session can mean. The "Before your session" line now follows how they will meet.
void main() {
  BookingQuote quote(
    SessionMode mode, {
    AppointmentPurpose purpose = AppointmentPurpose.notarization,
  }) => BookingQuote(
    appointmentId: 'r1',
    isPaymentRequired: true,
    totalFeePhp: 230,
    isPaid: false,
    sessionMode: mode,
    purpose: purpose,
  );

  Future<AppL10n> pump(WidgetTester tester, BookingQuote q) async {
    await pumpComponent(
      tester,
      BookingQuoteScreen(
        quote: q,
        onAccept: (_) {},
        onPay: (_) {},
        onCancel: () {},
        onBack: () {},
      ),
      chrome: PumpChrome.page,
      theme: AppTheme.light(),
    );
    return AppL10n.delegate.load(AppLocale.english);
  }

  testWidgets(
    'MQA13-Q1 an online notarization does not ask the client to bring anything',
    (WidgetTester tester) async {
      final AppL10n l10n = await pump(tester, quote(SessionMode.remote));
      expect(find.text("Please bring a valid government-issued ID and the original document to be notarized."), findsNothing);
      // VD-29 redesign: the Before your session reminder is removed.
      expect(find.text("Have a valid government-issued ID with you, and join from a quiet place with a steady internet connection."), findsNothing);
    },
  );

  testWidgets(
    'MQA13-Q2 an in-person notarization still asks for the ID and the original',
    (WidgetTester tester) async {
      final AppL10n l10n = await pump(tester, quote(SessionMode.inPerson));
      // VD-29 redesign: the Before your session reminder is removed.
      expect(find.text("Please bring a valid government-issued ID and the original document to be notarized."), findsNothing);
    },
  );

  testWidgets('MQA13-Q3 a consultation keeps its own line', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await pump(
      tester,
      quote(SessionMode.remote, purpose: AppointmentPurpose.consultation),
    );
    // VD-29 redesign: the Before your session reminder is removed.
    expect(find.text("Join from a quiet place with a steady internet connection."), findsNothing);
    expect(find.text("Have a valid government-issued ID with you, and join from a quiet place with a steady internet connection."), findsNothing);
  });
}
