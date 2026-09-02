import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';

/// `WN-209` — signing, and the acknowledgement that must come first.
void main() {
  Widget sheet({
    required SigningStep step,
    AttestationText? attestation,
    Future<void> Function()? onAcknowledge,
    bool isBusy = false,
    bool failed = false,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: SessionSigningSheet(
        step: step,
        attestation: attestation,
        isBusy: isBusy,
        failed: failed,
        onAcknowledge: onAcknowledge ?? () async {},
        onClose: () {},
      ),
    ),
  );

  group('the acknowledgement comes before the signature', () {
    testWidgets("the server's own wording is shown, in full", (
      WidgetTester tester,
    ) async {
      // The statement is the record of intent in a notarial act. It is fetched, never
      // composed here, and never summarised: this is the sentence being answered for.
      const String words =
          'I acknowledge that I am signing this instrument of my own free will, '
          'and that the notary has confirmed my identity.';
      await tester.pumpWidget(
        sheet(
          step: const SigningStep(
            signUrl: null,
            attestationRequired: true,
            attestationComplete: false,
          ),
          attestation: const AttestationText(content: words, role: 'principal'),
        ),
      );
      await tester.pump();
      expect(find.text(words), findsOneWidget);
      expect(find.text('I acknowledge this'), findsOneWidget);
    });

    testWidgets('with no wording on file, it refuses rather than invents', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        sheet(
          step: const SigningStep(
            signUrl: null,
            attestationRequired: true,
            attestationComplete: false,
          ),
        ),
      );
      await tester.pump();
      expect(
        find.textContaining("couldn't load the statement"),
        findsOneWidget,
      );
      expect(find.text('I acknowledge this'), findsNothing);
    });

    testWidgets('acknowledging twice is not possible (SF-08)', (
      WidgetTester tester,
    ) async {
      // One acknowledgement, entered once, against a notarial act.
      await tester.pumpWidget(
        sheet(
          isBusy: true,
          step: const SigningStep(
            signUrl: null,
            attestationRequired: true,
            attestationComplete: false,
          ),
          attestation: const AttestationText(
            content: 'I acknowledge.',
            role: 'principal',
          ),
        ),
      );
      await tester.pump();
      final Finder confirm = find.widgetWithText(
        ElevatedButton,
        'I acknowledge this',
      );
      if (confirm.evaluate().isNotEmpty) {
        expect(tester.widget<ElevatedButton>(confirm).onPressed, isNull);
      }
    });
  });

  group('what the step means', () {
    test('no URL until the acknowledgement is recorded', () {
      const SigningStep before = SigningStep(
        signUrl: null,
        attestationRequired: true,
        attestationComplete: false,
      );
      expect(before.needsAcknowledgement, isTrue);
      expect(before.canOpen, isFalse);

      const SigningStep after = SigningStep(
        signUrl: 'https://sign.example/abc',
        attestationRequired: true,
        attestationComplete: true,
      );
      expect(after.needsAcknowledgement, isFalse);
      expect(after.canOpen, isTrue);
    });

    test('an unreadable answer is treated as not acknowledged', () {
      // The failure worth avoiding is letting someone sign a notarial instrument
      // without the statement they are required to acknowledge.
      final SigningStep odd = SigningStep.fromJson(<String, Object?>{});
      expect(odd.attestationRequired, isTrue);
      expect(odd.attestationComplete, isFalse);
      expect(odd.needsAcknowledgement, isTrue);
      expect(const SigningStep.unavailable().needsAcknowledgement, isTrue);
    });

    test('the act is read from the server, not assumed', () {
      const AppointmentSigning idle = AppointmentSigning(
        isActive: false,
        notarisationType: 'acknowledgment',
        sessionMode: 'remote',
      );
      expect(idle.isActive, isFalse);
      expect(
        idle.documentFileId,
        isNull,
        reason: 'a session with no document is not an error',
      );
    });
  });
}
