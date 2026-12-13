import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import '../../support/consultation_acknowledgment.dart';
import '../../support/enp_quote_confirmations.dart';

/// PAL-80 (CON-DEV-1): a consultation quote has no "Signer admission (REN)" choice and
/// does not send one, and the fee field keeps its gap to the next control.
void main() {
  EnpRecord record({required String purpose}) => EnpRecord(<String, dynamic>{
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

  Future<void> pumpSheet(WidgetTester tester, EnpRecord r) async {
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        home: EnpQuoteSheet(record: r, onSend: (_) async {}),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> send(WidgetTester tester) async {
    await tickQuoteConfirmations(tester);
    await tickConsultationAcknowledgment(tester);
    await tester.ensureVisible(find.text('Send quote to client'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Send quote to client'));
    await tester.pumpAndSettle();
  }

  testWidgets(
    'PAL80-T01: a consultation shows no signer admission and sends none',
    (WidgetTester tester) async {
      Map<String, dynamic>? body;
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          home: EnpQuoteSheet(
            record: record(purpose: 'consultation'),
            onSend: (Map<String, dynamic> value) async => body = value,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Signer admission (REN)'), findsNothing);

      await send(tester);
      expect(body, isNotNull);
      expect(body!.containsKey('signerAdmissionMode'), isFalse);
    },
  );

  testWidgets(
    'PAL80-T02: the consultation fee field keeps a gap to the next control',
    (WidgetTester tester) async {
      await pumpSheet(tester, record(purpose: 'consultation'));
      final Rect fee = tester.getRect(
        find.widgetWithText(TextFormField, 'Consultation fee (PHP)'),
      );
      // The notes field, now that a consultation offers no recording switch (6891c31f5).
      final Rect next = tester.getRect(
        find.widgetWithText(TextFormField, 'Notes to client (optional)'),
      );
      expect(next.top - fee.bottom, greaterThanOrEqualTo(AppSpacing.md));
    },
  );

  testWidgets(
    'a consultation quote offers no recording and asks for none (6891c31f5)',
    (WidgetTester tester) async {
      Map<String, dynamic>? body;
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          home: EnpQuoteSheet(
            record: record(purpose: 'consultation'),
            onSend: (Map<String, dynamic> value) async => body = value,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Record session'), findsNothing);
      await send(tester);
      expect(body?['enpRecordingRequested'], isFalse);
    },
  );

  testWidgets('a remote notarisation quote still offers recording', (
    WidgetTester tester,
  ) async {
    await pumpSheet(tester, record(purpose: 'notarization'));
    expect(find.text('Record session'), findsOneWidget);
  });

  testWidgets(
    'PAL80-T03: a remote notarisation offers no one-at-a-time admission',
    (WidgetTester tester) async {
      await pumpSheet(tester, record(purpose: 'notarization'));
      expect(find.text('Signer admission (REN)'), findsNothing);
      expect(find.textContaining('one-at-a-time'), findsNothing);
    },
  );
}
