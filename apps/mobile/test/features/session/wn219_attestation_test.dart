import 'package:mobile/shared/widgets/widgets.dart';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';
import 'package:mobile/features/session/presentation/widgets/signing_attestation_sheet.dart';

/// `WN-219` — the acknowledgement the server demands before it will open a signing link.
void main() {
  const String serverText =
      'I acknowledge that I have appeared before the notary public, that the '
      'foregoing instrument is my free act and deed, and that the facts stated '
      'in it are true.';

  SignerAttestation attestationFrom({
    bool required_ = true,
    String? role = 'principal',
    String? text = serverText,
    bool acknowledged = false,
  }) => SignerAttestation.fromJson(<String, Object?>{
    'attestationRequired': required_,
    'viewerRole': role,
    'viewerAcknowledgmentText': text,
    'viewerAcknowledged': acknowledged,
  });

  group('what the server says the signer owes', () {
    test('an unreadable response is read as required', () {
      // The failure that matters is letting someone sign a notarial instrument without
      // the statement they are supposed to have read. Absent fields must not read as
      // "nothing owed".
      final SignerAttestation attestation = SignerAttestation.fromJson(
        const <String, Object?>{},
      );
      expect(attestation.required_, isTrue);
    });

    test('a session that does not need one is not made to have one', () {
      // `requiresNotarialAttestation()` is false for commission hearings and for remote
      // or hybrid QuickSign. Demanding an acknowledgement there would block a signer on
      // a step the server does not want.
      expect(attestationFrom(required_: false).isOutstanding, isFalse);
      expect(const SignerAttestation.notRequired().isOutstanding, isFalse);
    });

    test('a user with no role on the document owes nothing', () {
      expect(attestationFrom(role: null).isOutstanding, isFalse);
    });

    test('an acknowledgement already on record is not asked for twice', () {
      expect(attestationFrom(acknowledged: true).isOutstanding, isFalse);
    });

    test('an outstanding one with no text is recognised as blocked', () {
      // The notary has configured no statement for this role. It is owed and it cannot be
      // given — a distinct state from both "done" and "ready to sign".
      final SignerAttestation attestation = attestationFrom(text: null);
      expect(attestation.isOutstanding, isTrue);
      expect(attestation.isBlockedByMissingText, isTrue);
    });

    test('the role is read from the server, never assumed', () {
      // `recordAppointmentAttestation` validates the role it is sent against the one it
      // resolves and answers FORBIDDEN on a mismatch, so a client that hard-coded
      // `principal` would send every witness into a refusal it could not clear.
      expect(attestationFrom(role: 'witness').role, 'witness');
      final String source = File(
        'lib/features/session/presentation/screens/notarial_session_route.dart',
      ).readAsStringSync();
      expect(
        source,
        isNot(contains("role: 'principal'")),
        reason: 'the role must come from the server, not from the call site',
      );
    });

    test('the two routes differ by one character, and both are right', () {
      // `/ien-attestations` lists; `/ien-attestation` records. Transposing them is a
      // silent 404 on a step that already had no UI.
      expect(
        HttpIenAttestationClient.listEndpoint('apt-1'),
        endsWith('/appointments/apt-1/ien-attestations'),
      );
      expect(
        HttpIenAttestationClient.recordEndpoint('apt-1'),
        endsWith('/appointments/apt-1/ien-attestation'),
      );
    });
  });

  group('where the acknowledgement sits in the journey', () {
    // Plotted, because the acknowledgement question only arises once it is (`WN-220`).
    MeetingDocumentSigners roster(
      String meStatus, {
      String? plotCompletedAt = '2026-01-01T00:00:00.000Z',
    }) => MeetingDocumentSigners.fromJson(<String, Object?>{
      'signers': <Object?>[
        <String, Object?>{
          'userId': 'u-me',
          'email': 'me@example.com',
          'displayName': 'Ana Cruz',
          'role': 'principal',
          'sequence': 1,
          'status': meStatus,
        },
      ],
      'signedCount': 0,
      'totalCount': 1,
      'plotCompletedAt': plotCompletedAt,
    });

    SigningJourney journeyOf({
      required String meStatus,
      SignerAttestation? attestation,
      String? plotCompletedAt = '2026-01-01T00:00:00.000Z',
    }) => SigningJourney.from(
      documentFileId: 'doc-1',
      roster: roster(meStatus, plotCompletedAt: plotCompletedAt),
      enb: const EnbSigningStatus.notStarted(),
      email: 'me@example.com',
      attestation: attestation ?? const SignerAttestation.notRequired(),
    );

    test('it comes before signing, because the server refuses otherwise', () {
      // `assertUserAttestationBeforeMeetingSign` throws "Acknowledge the notarial
      // certification before signing this document". Offering the signing control here
      // opens a sheet whose only possible content is that refusal — which is exactly what
      // the app did before this stage existed.
      final SigningJourney journey = journeyOf(
        meStatus: 'current',
        attestation: attestationFrom(),
      );
      expect(journey.stage, SigningStage.acknowledge);
      expect(journey.needsAcknowledgement, isTrue);
      expect(journey.canSignDocument, isFalse);
    });

    test('once acknowledged, signing is offered', () {
      final SigningJourney journey = journeyOf(
        meStatus: 'current',
        attestation: attestationFrom(acknowledged: true),
      );
      expect(journey.stage, SigningStage.signDocument);
      expect(journey.canSignDocument, isTrue);
    });

    test('it is never asked for out of turn', () {
      // A signer waiting on somebody else is not owed an acknowledgement yet, and asking
      // for one would be a step with nothing behind it.
      final SigningJourney journey = journeyOf(
        meStatus: 'waiting',
        attestation: attestationFrom(),
      );
      expect(journey.stage, SigningStage.waitingForTurn);
      expect(journey.needsAcknowledgement, isFalse);
    });

    test('it is not asked for after the signature is in', () {
      final SigningJourney journey = journeyOf(
        meStatus: 'signed',
        attestation: attestationFrom(),
      );
      expect(journey.stage, SigningStage.documentSigned);
      expect(journey.needsAcknowledgement, isFalse);
    });

    test(
      'a session that needs no acknowledgement goes straight to signing',
      () {
        expect(journeyOf(meStatus: 'current').stage, SigningStage.signDocument);
      },
    );

    test('the plot comes before the acknowledgement, as the server has it', () {
      // `initiateMeetingSigning` asserts the plot first and the attestation second, so
      // asking for the acknowledgement here would collect it and still be refused.
      final SigningJourney journey = journeyOf(
        meStatus: 'current',
        attestation: attestationFrom(),
        plotCompletedAt: null,
      );
      expect(journey.stage, SigningStage.awaitingPlot);
      expect(journey.needsAcknowledgement, isFalse);
      expect(journey.canSignDocument, isFalse);
    });
  });

  group('the statement the signer reads', () {
    Widget sheet(
      SignerAttestation attestation, {
      VoidCallback? onConfirm,
      bool isBusy = false,
    }) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(
        body: SigningAttestationSheet(
          attestation: attestation,
          isBusy: isBusy,
          onConfirm: onConfirm ?? () {},
          onClose: () {},
        ),
      ),
    );

    testWidgets('confirming it does not take the screen down', (
      WidgetTester tester,
    ) async {
      // `WN-235` — reported from a device as a red screen the moment Confirm was tapped
      // mid-session. `onPressed` and `disabledReason` were separate expressions and
      // disagreed on the one state a signer reaches by succeeding: ticked and submitting.
      // `isBusy` disabled the control while the ladder still returned null, because
      // `_acknowledged` was true, and the SF-08 assertion fired during the act.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(sheet(attestationFrom()));
      await tester.pump();

      await tester.tap(find.textContaining('read and acknowledge'));
      await tester.pump();

      // The rebuild the tap causes: same element, so the tick survives into the busy
      // frame — which is exactly the combination that crashed.
      await tester.pumpWidget(sheet(attestationFrom(), isBusy: true));
      await tester.pump();

      expect(tester.takeException(), isNull);
      final QButton confirm = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.vidSignAcknowledgeConfirm),
      );
      expect(confirm.onPressed, isNull);
      expect(confirm.disabledReason, l10n.vidSignAcknowledging);
    });

    testWidgets('is the server\'s, shown in full and word for word', (
      WidgetTester tester,
    ) async {
      // `resolveAttestationText` picks it per act, session mode, signing mode and role,
      // and an ENP may override any of those. It then files whatever it picked — so the
      // sentence on screen has to be the sentence in the record.
      await tester.pumpWidget(sheet(attestationFrom()));
      await tester.pump();
      expect(find.text(serverText), findsOneWidget);
    });

    testWidgets('is not composed, defaulted or fallen back to by the app', (
      WidgetTester tester,
    ) async {
      // The original note on `AttestationText` said the wording "belongs to whoever is
      // accountable for the act". A fallback sentence in the client would be this app
      // putting words in a signer's mouth that nobody approved.
      final String sheetSource = File(
        'lib/features/session/presentation/widgets/signing_attestation_sheet.dart',
      ).readAsStringSync();
      for (final String phrase in <String>[
        'I acknowledge that',
        'free act and deed',
        'appeared before',
      ]) {
        expect(sheetSource, isNot(contains(phrase)), reason: phrase);
      }
    });

    testWidgets('a missing statement is said out loud, not papered over', (
      WidgetTester tester,
    ) async {
      // The notary has configured no text for this role. The session cannot proceed, and
      // inventing a sentence to unblock it is the one thing this screen must never do.
      await tester.pumpWidget(sheet(attestationFrom(text: null)));
      await tester.pump();
      expect(
        find.textContaining("couldn't load the statement"),
        findsOneWidget,
      );
    });

    testWidgets('confirming is unavailable until the box is ticked', (
      WidgetTester tester,
    ) async {
      bool confirmed = false;
      await tester.pumpWidget(
        sheet(attestationFrom(), onConfirm: () => confirmed = true),
      );
      await tester.pump();

      // SF-08 — the disabled control names the next action.
      expect(find.textContaining('Tick the box above'), findsOneWidget);
      await tester.tap(find.text('I acknowledge this'));
      await tester.pump();
      expect(confirmed, isFalse, reason: 'the statement was not acknowledged');
    });

    testWidgets('ticking the box makes the acknowledgement recordable', (
      WidgetTester tester,
    ) async {
      bool confirmed = false;
      await tester.pumpWidget(
        sheet(attestationFrom(), onConfirm: () => confirmed = true),
      );
      await tester.pump();

      await tester.tap(find.textContaining('read and acknowledge'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('I acknowledge this'));
      await tester.pump();

      expect(confirmed, isTrue);
    });

    testWidgets('the capacity being acknowledged in is named', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(sheet(attestationFrom(role: 'witness')));
      await tester.pump();
      expect(find.text('Witness'), findsOneWidget);
    });

    testWidgets('while it is being recorded, it says so', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(sheet(attestationFrom(), isBusy: true));
      await tester.pump();
      expect(
        find.textContaining('Recording your acknowledgement'),
        findsOneWidget,
      );
    });
  });

  group('the copy that was written and never read', () {
    test('all four approved strings are now in use', () {
      // These existed in the catalogue from VID-2 and no screen referenced any of them —
      // the clearest sign the step had been designed and dropped. `vidSignNotReady` is
      // the exception and stays unused: it describes a state the roster now answers
      // properly, and reviving it would put a second explanation beside the server's.
      final String sheetSource = File(
        'lib/features/session/presentation/widgets/signing_attestation_sheet.dart',
      ).readAsStringSync();
      for (final String key in <String>[
        'vidSignAcknowledgeConfirm',
        'vidSignAcknowledgeMissing',
        'vidSignAcknowledging',
      ]) {
        expect(sheetSource, contains('l10n.$key'), reason: key);
      }
    });
  });

  group('the shell still owns protocol failures', () {
    test('the attestation client catches no DioException of its own', () {
      final String source = File(
        'lib/features/session/data/ien_attestation_client.dart',
      ).readAsStringSync();
      expect(source, isNot(contains('on DioException')));
      expect(source, contains('FailureMapper.of'));
    });

    test('a failed read never reports the acknowledgement as done', () {
      // Defaulting to "not required" on a failed read would offer a signing control the
      // server is about to refuse — the exact experience this step exists to remove.
      final String route = File(
        'lib/features/session/presentation/screens/notarial_session_route.dart',
      ).readAsStringSync();
      final int start = route.indexOf('could not read the statement');
      expect(start, greaterThan(-1));
      final String around = route.substring(start - 400, start);
      expect(around, isNot(contains('SignerAttestation.notRequired')));
    });
  });
}
