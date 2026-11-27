import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import '../../support/consultation_acknowledgment.dart';
import '../../support/enp_quote_confirmations.dart';

/// PAL-72 step 2, decided 2026-10-07: the lawyer quotes a consultation with one time, and
/// the client sees it as the booked time and accepts it, with nothing to pick.
void main() {
  group('A consultation quote carries one time', () {
    testWidgets('QTIME-T01: the lawyer\'s consultation quote sends exactly one future '
        'time', (WidgetTester tester) async {
      Map<String, dynamic>? body;
      final DateTime proposed = DateTime.now().add(const Duration(days: 2));
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          home: EnpQuoteSheet(
            record: EnpRecord(<String, dynamic>{
              'id': 'review-1',
              'title': 'Consultation',
              'clientName': 'Maria',
              'status': 'pending',
              'sessionMode': 'remote',
              'appointmentPurpose': 'consultation',
              'quoteDurationMinutes': 30,
              'quoteFeePhp': 50,
              'proposedSlots': <String>[proposed.toUtc().toIso8601String()],
              'files': <dynamic>[],
            }),
            onSend: (Map<String, dynamic> value) async => body = value,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('enp-quote-consultation-time')),
        findsOneWidget,
      );
      await tickQuoteConfirmations(tester);
      await tickConsultationAcknowledgment(tester);
      await tester.ensureVisible(find.text('Send quote to client'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Send quote to client'));
      await tester.pumpAndSettle();

      final List<dynamic> slots = body!['quoteProposedSlots'] as List<dynamic>;
      expect(slots, hasLength(1));
      // Seeded from the client's own proposal, sent as UTC.
      expect(
        DateTime.parse(
          slots.single as String,
        ).isAtSameMomentAs(DateTime.parse(proposed.toUtc().toIso8601String())),
        isTrue,
      );
      // **And on the field the server reads first** (`WN-288`). `resolveConsultationQuoteSchedule`
      // takes `consultationScheduledAt` ahead of the slot list, which its own comment
      // calls legacy; the web quote dialog sends it, and two ENP surfaces disagreeing
      // about where the meeting time lives is how one of them stops being read.
      expect(
        DateTime.parse(
          body!['consultationScheduledAt']! as String,
        ).isAtSameMomentAs(proposed.toUtc()),
        isTrue,
      );
    });

    Widget wrap(Widget child) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(body: child),
    );

    BookingQuote quote(List<DateTime> slots) => BookingQuote(
      appointmentId: 'r1',
      isPaymentRequired: false,
      totalFeePhp: 0,
      isPaid: false,
      purpose: AppointmentPurpose.consultation,
      durationMinutes: 30,
      offeredSlots: slots,
    );

    testWidgets(
      'QTIME-T02: one offered time is the booked time; accepting sends it',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        final DateTime at = DateTime(2026, 10, 9, 15);
        DateTime? accepted;
        await tester.pumpWidget(
          wrap(
            BookingQuoteScreen(
              quote: quote(<DateTime>[at]),
              onAccept: (DateTime? slot) => accepted = slot,
              onCancel: () {},
              onBack: () {},
            ),
          ),
        );
        await tester.pump();

        expect(
          find.text(l10n.reqQuoteConsultationBookedFor(PhFormats.dateTime(at))),
          findsOneWidget,
        );
        expect(find.text(l10n.reqQuoteSlotsTitle), findsNothing);

        final Finder action = find.byKey(const Key('booking-quote-action'));
        await tester.ensureVisible(action);
        await tester.pump();
        await tester.tap(action);
        await tester.pump();
        expect(accepted, at);
      },
    );

    testWidgets(
      'QTIME-T03: several offered times still ask the client to pick',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        await tester.pumpWidget(
          wrap(
            BookingQuoteScreen(
              quote: quote(<DateTime>[
                DateTime(2026, 10, 9, 15),
                DateTime(2026, 10, 10, 10),
              ]),
              onAccept: (DateTime? _) {},
              onCancel: () {},
              onBack: () {},
            ),
          ),
        );
        await tester.pump();
        expect(find.text(l10n.reqQuoteSlotsTitle), findsOneWidget);
        expect(find.text(l10n.reqQuoteConsultationPickTime), findsOneWidget);
      },
    );
  });
}
