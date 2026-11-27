import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/session/domain/signing_queue.dart';
import 'package:mobile/features/session/domain/signing_refusal.dart';
import 'package:mobile/features/session/presentation/widgets/session_document_queue.dart';

/// `WN-294` — a session carrying two documents can sign both of them.
///
/// **Reported from a device:** two documents uploaded, the ENP had plotted, and signing
/// answered "Please check the details you entered" — the app's copy for a 400 on a screen
/// with nothing to enter.
///
/// The session had room for one document. `/appointments/{id}/attachments` answers every
/// document linked to the appointment and the app read row `[0]`; because that route
/// orders by `desc(appointmentDocuments.createdAt)`, the one document a phone could reach
/// was whichever had been uploaded **last**. Everything downstream — the roster, the
/// statement, the signing link, `mark-signed`, the sealed PDF — was keyed on that single
/// id, so the other document was not merely hard to find, it was unreachable.
///
/// And when the reachable one was the document the notary had not plotted yet,
/// `initiateMeetingSigning` refused it on its first precondition:
/// `assertMeetingDocumentPlotCompleted` → `BAD_REQUEST`, "Signature fields have not been
/// plotted yet." A 400 with no field marks is the validation copy, so a server sentence
/// naming the notary's next step arrived as an instruction to check one's typing.
void main() {
  group('WN294-T01 — every document is read, oldest first', () {
    test('two attachments are two documents, not one', () {
      // Server order: newest first. Presented order: the one the client uploaded first.
      final List<SigningDocument> documents = HttpIenSigningReader.documentsIn(
        <Object?>[
          <String, Object?>{
            'fileObjectId': 'file-new',
            'documentName': 'Affidavit of Loss',
          },
          <String, Object?>{
            'fileObjectId': 'file-old',
            'documentName': 'Deed of Sale',
          },
        ],
      );

      expect(documents.map((SigningDocument d) => d.fileObjectId), <String>[
        'file-old',
        'file-new',
      ]);
      expect(documents.first.name, 'Deed of Sale');
    });

    test('the same file linked twice is one row in a list being counted', () {
      final List<SigningDocument> documents = HttpIenSigningReader.documentsIn(
        <Object?>[
          <String, Object?>{'fileObjectId': 'file-1'},
          <String, Object?>{'fileObjectId': 'file-1'},
          <String, Object?>{'fileObjectId': 'file-2'},
        ],
      );

      expect(documents, hasLength(2));
    });

    test('a nameless row is still a document', () {
      final List<SigningDocument> documents = HttpIenSigningReader.documentsIn(
        <Object?>[
          <String, Object?>{'fileObjectId': 'file-1'},
          <String, Object?>{'documentName': 'no id, no document'},
        ],
      );

      expect(documents, hasLength(1));
      expect(documents.single.name, isNull);
    });

    test('an appointment with one document still reports one', () {
      const AppointmentSigning one = AppointmentSigning(
        isActive: true,
        notarisationType: 'acknowledgment',
        sessionMode: 'remote',
        documents: <SigningDocument>[SigningDocument(fileObjectId: 'file-1')],
      );
      expect(one.documentFileId, 'file-1');
      expect(one.isMultiDocument, isFalse);
    });
  });

  group('WN294-T02 — the queue offers the document the server will take', () {
    MeetingDocumentSigners roster({
      String meStatus = 'current',
      String otherStatus = 'signed',
      bool plotted = true,
      bool completed = false,
    }) => MeetingDocumentSigners.fromJson(<String, Object?>{
      'signers': <Object?>[
        <String, Object?>{
          'userId': 'u-other',
          'email': 'notary@example.com',
          'displayName': 'Atty. Reyes',
          'role': 'notary',
          'sequence': 1,
          'status': otherStatus,
        },
        <String, Object?>{
          'userId': 'u-me',
          'email': 'me@example.com',
          'displayName': 'Ana Cruz',
          'role': 'principal',
          'sequence': 2,
          'status': meStatus,
        },
      ],
      'signedCount': 1,
      'totalCount': 2,
      'completed': completed,
      if (plotted) 'plotCompletedAt': '2026-01-01T00:00:00.000Z',
    });

    const List<SigningDocument> two = <SigningDocument>[
      SigningDocument(fileObjectId: 'file-1', name: 'Deed of Sale'),
      SigningDocument(fileObjectId: 'file-2', name: 'Affidavit of Loss'),
    ];

    SessionSigningQueue queueOf(
      Map<String, MeetingDocumentSigners> rosters, {
      List<SigningDocument> documents = two,
      Map<String, SignerAttestation> attestations =
          const <String, SignerAttestation>{},
      EnbSigningStatus? enb,
    }) => SessionSigningQueue.from(
      documents: documents,
      rosters: rosters,
      attestations: attestations,
      enb: enb ?? const EnbSigningStatus.notStarted(),
      email: 'me@example.com',
    );

    test('an unplotted document yields to one that is ready', () {
      // **The defect, in the one place that decides it.** The phone used to point at
      // whichever document was uploaded last; here that is `file-2`, and the notary has
      // not plotted it. Offering it opens a sheet whose only possible content is the
      // server's refusal (`WN-220`), so the queue offers the document that can be signed.
      final SessionSigningQueue queue = queueOf(
        <String, MeetingDocumentSigners>{
          'file-1': roster(),
          'file-2': roster(plotted: false),
        },
      );

      expect(queue.current?.fileObjectId, 'file-1');
      expect(queue.current?.position, 1);
      expect(
        queue.entries.last.journey.stage,
        SigningStage.awaitingPlot,
        reason:
            'and the other one says why it is waiting, rather than vanishing',
      );
    });

    test('a signed document yields to the one still owed', () {
      final SessionSigningQueue queue = queueOf(
        <String, MeetingDocumentSigners>{
          'file-1': roster(meStatus: 'signed'),
          'file-2': roster(),
        },
      );

      expect(queue.current?.fileObjectId, 'file-2');
      expect(queue.signedByMe, 1);
    });

    test('the signer is sent back to nothing once both are signed', () {
      final SessionSigningQueue queue = queueOf(
        <String, MeetingDocumentSigners>{
          'file-1': roster(meStatus: 'signed'),
          'file-2': roster(meStatus: 'signed'),
        },
      );

      expect(queue.signedByMe, 2);
      expect(queue.current?.fileObjectId, 'file-1');
      expect(
        queue.entries.every((SigningQueueEntry e) => !e.isOutstanding),
        isFalse,
        reason:
            'documentSigned is not finished — the act is not over until the notary '
            'seals, and the row still has something to report',
      );
    });

    test('a document not yet asked about comes before a blocked one', () {
      // `SigningStage.unknown` keeps offering the control (`WN-210`), and a document the
      // roster has not answered for may well be the live one. It yields to a definite
      // turn and outranks a definite wait.
      final SessionSigningQueue queue = queueOf(
        <String, MeetingDocumentSigners>{'file-1': roster(plotted: false)},
      );

      expect(queue.current?.fileObjectId, 'file-2');
      expect(queue.entries.last.journey.stage, SigningStage.unknown);
    });

    test('the acknowledgement owed on one document does not move the queue', () {
      // The statement is per document and per role, and owing one is this signer's turn
      // rather than a block: `acknowledge` ranks with `signDocument`, because pressing
      // Sign on it opens the statement and then the signing page.
      final SessionSigningQueue queue = queueOf(
        <String, MeetingDocumentSigners>{
          'file-1': roster(),
          'file-2': roster(),
        },
        attestations: const <String, SignerAttestation>{
          'file-1': SignerAttestation(
            required_: true,
            role: 'principal',
            text: 'I acknowledge',
            acknowledged: false,
          ),
        },
      );

      expect(queue.current?.fileObjectId, 'file-1');
      expect(queue.current?.journey.stage, SigningStage.acknowledge);
    });

    test('a document that left the appointment is no longer selectable', () {
      final SessionSigningQueue queue = queueOf(
        <String, MeetingDocumentSigners>{'file-1': roster()},
      );

      expect(queue.entryFor('file-1'), isNotNull);
      expect(queue.entryFor('file-gone'), isNull);
      expect(queue.entryFor(null), isNull);
    });

    test('one document is not a queue', () {
      final SessionSigningQueue queue = queueOf(
        <String, MeetingDocumentSigners>{'file-1': roster()},
        documents: const <SigningDocument>[
          SigningDocument(fileObjectId: 'file-1'),
        ],
      );

      expect(queue.hasSeveral, isFalse);
      expect(const SessionSigningQueue.empty().current, isNull);
    });
  });

  group('WN294-T03 — and the session says which document it is signing', () {
    late AppL10n l10n;
    setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

    Widget card(List<SessionDocumentRow> rows) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(body: SessionDocumentQueueCard(rows: rows)),
    );

    testWidgets('both documents are named, with where each one stands', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        card(<SessionDocumentRow>[
          const SessionDocumentRow(
            position: 1,
            name: 'Deed of Sale',
            state: SessionDocumentState.signed,
            isCurrent: false,
          ),
          const SessionDocumentRow(
            position: 2,
            name: 'Affidavit of Loss',
            state: SessionDocumentState.yourTurn,
            isCurrent: true,
          ),
        ]),
      );

      expect(find.text('Document 2 of 2'), findsOneWidget);
      expect(find.text('Deed of Sale'), findsOneWidget);
      expect(find.text('Affidavit of Loss'), findsOneWidget);
      expect(find.text(l10n.vidDocsStateSigned), findsOneWidget);
      expect(find.text(l10n.vidDocsStateYourTurn), findsOneWidget);

      // The open row cannot be given a tap at all: nothing to go to, and a tap that does
      // nothing is the promise `WN-089` forbids. Structural rather than remembered.
      expect(
        () => SessionDocumentRow(
          position: 2,
          state: SessionDocumentState.yourTurn,
          isCurrent: true,
          onOpen: () {},
        ),
        throwsAssertionError,
      );
    });

    testWidgets('tapping the other document opens it', (
      WidgetTester tester,
    ) async {
      String? opened;
      await tester.pumpWidget(
        card(<SessionDocumentRow>[
          SessionDocumentRow(
            position: 1,
            name: 'Deed of Sale',
            state: SessionDocumentState.awaitingNotary,
            isCurrent: false,
            onOpen: () => opened = 'file-1',
          ),
          const SessionDocumentRow(
            position: 2,
            name: 'Affidavit of Loss',
            state: SessionDocumentState.yourTurn,
            isCurrent: true,
          ),
        ]),
      );

      await tester.tap(find.byKey(const Key('session-document-1')));
      await tester.pump();
      expect(opened, 'file-1');
      expect(find.text(l10n.vidDocsSwitchHint), findsOneWidget);
    });

    testWidgets('a document the server did not name is numbered', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        card(<SessionDocumentRow>[
          const SessionDocumentRow(
            position: 1,
            state: SessionDocumentState.yourTurn,
            isCurrent: true,
          ),
          const SessionDocumentRow(
            position: 2,
            state: SessionDocumentState.waitingOthers,
            isCurrent: false,
          ),
        ]),
      );

      expect(find.text('Document 1'), findsOneWidget);
      expect(find.text('Document 2'), findsOneWidget);
      // No hint: neither row leads anywhere, so there is nothing to tap.
      expect(find.text(l10n.vidDocsSwitchHint), findsNothing);
    });

    test('every stage has a word for the list', () {
      for (final SigningStage stage in SigningStage.values) {
        final SessionDocumentState state = SessionDocumentState.ofStage(stage);
        if (state == SessionDocumentState.none) continue;
        expect(state.labelOf(l10n), isNotNull, reason: stage.name);
      }
      expect(SessionDocumentState.none.labelOf(l10n), isNull);
    });
  });

  group('WN294-T04 — a refused signing call says something true', () {
    late AppL10n l10n;
    setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

    test('an unmarked 400 is not an instruction to check your typing', () {
      // The sentence the device reported. Every precondition `initiateMeetingSigning`
      // refuses on is a 400 with no field marks, and the shell's copy for one of those is
      // "Please check the details you entered." — on a screen with nothing to enter.
      final QFailure refused = FailureMapper.of(FailureKind.validation);
      expect(refused.fieldErrors, isEmpty);
      expect(
        signingRefusalCopy(l10n, refused),
        l10n.vidSignRefusedUnknown,
        reason: 'the notary is on the call and can start it from their side',
      );
      expect(
        signingRefusalCopy(l10n, refused),
        isNot(FailureCopy.of(l10n, refused).body),
      );
    });

    test('a 400 that does name a field keeps the copy written for it', () {
      final QFailure marked = QFailure(
        kind: FailureKind.validation,
        recovery: FailureRecovery.alternative,
        supportCode: 'QL42',
        fieldErrors: const <String, String>{'email': 'Invalid email address'},
      );
      expect(
        signingRefusalCopy(l10n, marked),
        FailureCopy.of(l10n, marked).body,
      );
    });

    test('every other refusal is left to the shell', () {
      for (final FailureKind kind in <FailureKind>[
        FailureKind.conflict,
        FailureKind.forbidden,
        FailureKind.notFound,
        FailureKind.offline,
        FailureKind.server,
      ]) {
        final QFailure failure = FailureMapper.of(kind);
        expect(
          signingRefusalCopy(l10n, failure),
          FailureCopy.of(l10n, failure).body,
          reason: kind.name,
        );
      }
    });
  });
}
