import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';

import '../../support/consultation_acknowledgment.dart';
import '../../support/enp_quote_confirmations.dart';

/// The lawyer's Professional Acknowledgment on a consultation quote (Sean, 10/13).
///
/// `sendQuote` refuses a consultation quote unless `professionalAcknowledgmentAccepted`
/// is true. The quote sheet sent no such field, so a lawyer could not quote a
/// consultation from the phone. Send now waits for the tick, and the tick is sent.
void main() {
  EnpRecord record(String purpose) => EnpRecord(<String, dynamic>{
    'id': 'review-1',
    'title': purpose == 'consultation' ? 'Consultation' : 'Affidavit',
    'clientName': 'Maria',
    'status': 'pending',
    'sessionMode': 'remote',
    'appointmentPurpose': purpose,
    'quoteDurationMinutes': 30,
    'quoteFeePhp': 50,
    'proposedSlots': <String>[
      DateTime.now().add(const Duration(days: 2)).toUtc().toIso8601String(),
    ],
    'files': <dynamic>[],
  });

  Future<void> pump(
    WidgetTester tester,
    String purpose,
    void Function(Map<String, dynamic>) onSend,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        home: EnpQuoteSheet(
          record: record(purpose),
          onSend: (Map<String, dynamic> body) async => onSend(body),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  FilledButton send(WidgetTester tester) =>
      tester.widget<FilledButton>(find.byKey(const Key('enp-quote-send')));

  testWidgets('a consultation quote waits for the tick, then sends it', (
    WidgetTester tester,
  ) async {
    Map<String, dynamic>? body;
    await pump(tester, 'consultation', (Map<String, dynamic> b) => body = b);
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    expect(find.text(l10n.consultLawyerAckTitle), findsOneWidget);
    expect(find.text(l10n.consultLawyerAckRequired), findsOneWidget);
    expect(send(tester).onPressed, isNull);

    await tickQuoteConfirmations(tester);
    await tickConsultationAcknowledgment(tester);
    expect(find.text(l10n.consultLawyerAckRequired), findsNothing);
    expect(send(tester).onPressed, isNotNull);

    await tester.scrollUntilVisible(
      find.byKey(const Key('enp-quote-send')).hitTestable(),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.byKey(const Key('enp-quote-send')).hitTestable());
    await tester.pumpAndSettle();
    expect(body?['professionalAcknowledgmentAccepted'], isTrue);
  });

  testWidgets('a notarisation quote has no acknowledgment and sends none', (
    WidgetTester tester,
  ) async {
    await pump(tester, 'notarization', (_) {});
    expect(find.byKey(const Key('enp-quote-acknowledgment')), findsNothing);
  });
}
