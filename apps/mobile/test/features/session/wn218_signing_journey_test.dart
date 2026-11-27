import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';
import 'package:mobile/features/session/presentation/widgets/enb_book_signing_sheet.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// `WN-218` — the signer's whole journey: the document, then the notarial book.
void main() {
  group('how the signing page ended', () {
    // DocuSign returns to one address for every ending. Before this the app treated
    // arriving there as finishing, so a decline and an expiry both produced "your
    // signature was recorded" — and then a `mark-signed` against a signature that did
    // not exist, unblocking the next signer over nothing.
    const String base = 'https://app.example.com/quicksign/docusign-return';

    test('only signing_complete is a signature', () {
      expect(
        DocusignReturn.parse('$base?kind=sign&event=signing_complete')?.outcome,
        SigningOutcome.signed,
      );
    });

    test('a decline is recorded as a decline, not as a failure to retry', () {
      // The difference matters: a refusal ends the act, and offering "try again" over
      // one would ask the signer to undo a decision they made.
      expect(
        DocusignReturn.parse('$base?kind=sign&event=decline')?.outcome,
        SigningOutcome.declined,
      );
      expect(
        DocusignReturn.parse('$base?kind=sign&event=id_check_failed')?.outcome,
        SigningOutcome.declined,
      );
    });

    test('cancel, timeout and expiry leave no signature', () {
      for (final String event in <String>[
        'cancel',
        'ttl_expired',
        'session_timeout',
        'exception',
        'viewing_complete',
      ]) {
        expect(
          DocusignReturn.parse('$base?kind=sign&event=$event')?.outcome,
          SigningOutcome.abandoned,
          reason: event,
        );
      }
    });

    test('an event nobody has seen before is not a signature', () {
      // The direction to fail in is the one that asks the user to sign again, never the
      // one that claims a signature nobody made.
      expect(
        DocusignReturn.parse('$base?kind=sign&event=something_new')?.outcome,
        SigningOutcome.abandoned,
      );
    });

    test('no event at all is success, matching apps/web', () {
      // A deliberate compatibility allowance rather than an oversight: the configured
      // return URL has not always carried an event, and treating those deployments'
      // every signature as abandoned would break signing outright.
      expect(
        DocusignReturn.parse('$base?kind=sign')?.outcome,
        SigningOutcome.signed,
      );
    });

    test('the sender view is read as the sender view', () {
      // Only "send" put the envelope out — and none of the sender view's endings is a
      // signature under any reading.
      expect(
        DocusignReturn.parse('$base?kind=plot&event=send')?.kind,
        SigningViewKind.plot,
      );
      expect(
        DocusignReturn.parse('$base?kind=plot&event=send')?.outcome,
        SigningOutcome.abandoned,
      );
    });

    test('the signing page\'s own navigations are not its ending', () {
      // The provider navigates constantly while the user works through the document. A
      // parser that answered "finished" to any of these would close the sheet mid-act.
      for (final String url in <String>[
        'https://demo.docusign.net/Signing/StartInSession.aspx?t=abc',
        'https://demo.docusign.net/signing/emails?state=xyz',
        'https://app.example.com/appointments/apt-1',
        'not a url at all',
      ]) {
        expect(DocusignReturn.parse(url), isNull, reason: url);
      }
    });

    test('a custom return URL is still recognised by its event', () {
      // `DOCUSIGN_EMBEDDED_RETURN_URL` overrides the path wholesale, and the backend
      // returns it verbatim — dropping the `kind` parameter it would otherwise add. The
      // event is then the only thing identifying the return, and without this rule any
      // deployment that sets the override has a sheet that never closes.
      final DocusignReturn? ending = DocusignReturn.parse(
        'https://custom.example.com/after-signing?event=signing_complete',
      );
      expect(ending, isNotNull);
      expect(ending!.kind, SigningViewKind.sign, reason: 'sign is the default');
      expect(ending.outcome, SigningOutcome.signed);
    });

    test('the host is never matched, only the path', () {
      // The return URL is built from the server's own public app URL, which is a
      // different origin in every environment and one the app is never told.
      expect(
        DocusignReturn.parse(
          'https://staging.somewhere-else.test/quicksign/docusign-return'
          '?kind=sign&event=signing_complete',
        )?.outcome,
        SigningOutcome.signed,
      );
    });
  });

  group('the roster the server answers with', () {
    Map<String, Object?> row(String email, String status) => <String, Object?>{
      'userId': 'u-$email',
      'email': email,
      'displayName': email.split('@').first,
      'role': 'principal',
      'sequence': 1,
      'status': status,
    };

    test('a signer is found however their address was cased', () {
      // DocOnChain and legacy rows do not preserve the case a signer typed, which is why
      // the contract relaxes its own email validation on this route.
      final MeetingDocumentSigners roster = MeetingDocumentSigners.fromJson(
        <String, Object?>{
          'signers': <Object?>[row('Ana.Cruz@Example.COM', 'current')],
        },
      );
      expect(roster.forEmail('ana.cruz@example.com'), isNotNull);
      expect(roster.forEmail(' ANA.CRUZ@EXAMPLE.COM '), isNotNull);
      expect(roster.forEmail(''), isNull, reason: 'no address is not a match');
    });

    test('an unreadable turn is read as waiting', () {
      // It offers nothing and claims nothing, which is the only safe reading of a state
      // we did not understand.
      final MeetingDocumentSigners roster = MeetingDocumentSigners.fromJson(
        <String, Object?>{
          'signers': <Object?>[row('a@b.test', 'something-new')],
        },
      );
      expect(roster.signers.single.turn, SignerTurn.waiting);
    });

    test('a decline is read from the field the server sets', () {
      expect(
        MeetingDocumentSigners.fromJson(<String, Object?>{
          'doconchainDeclined': true,
        }).declined,
        isTrue,
      );
      expect(const MeetingDocumentSigners.empty().declined, isFalse);
    });

    test('the notarised PDF is read from the meeting, not the delivered list', () {
      // `WN-240` — the delivered list is what a client is handed after the act is filed
      // and is empty for a session that has only just finished, which is why asking for
      // the document there answered "no documents yet".
      expect(
        HttpIenSigningClient.notarizedPdfEndpoint('apt-1', 'doc-1'),
        endsWith('/sessions/meetings/apt-1/documents/doc-1/notarized-pdf'),
      );
    });

    test('the endpoints are the ones the web app calls', () {
      expect(
        HttpIenSigningClient.markSignedEndpoint('apt-1', 'doc-1'),
        endsWith('/sessions/meetings/apt-1/documents/doc-1/mark-signed'),
      );
      expect(
        HttpIenSigningClient.signersEndpoint('apt-1', 'doc-1'),
        endsWith('/sessions/meetings/apt-1/documents/doc-1/signers'),
      );
      expect(
        HttpEnbSigningClient.statusEndpoint('apt-1'),
        endsWith('/sessions/meetings/apt-1/enb-signing'),
      );
      expect(
        HttpEnbSigningClient.signEndpoint('apt-1'),
        endsWith('/sessions/meetings/apt-1/enb-signing/sign'),
      );
    });
  });

  group('where the signer stands', () {
    // `plotCompletedAt` is set by default because these cases are all about what happens
    // *after* the notary has prepared the document; the unplotted case has its own tests
    // below (`WN-220`). A fixture silent about it would have every one of them read as
    // "waiting for the notary" and prove nothing.
    MeetingDocumentSigners roster({
      required String meStatus,
      String otherStatus = 'signed',
      bool declined = false,
      bool completed = false,
      bool notarizedPdfReady = false,
      String? plotCompletedAt = '2026-01-01T00:00:00.000Z',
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
      'notarizedPdfReady': notarizedPdfReady,
      'doconchainDeclined': declined,
      'plotCompletedAt': plotCompletedAt,
    });

    EnbSigningStatus enb({
      String status = 'not_started',
      int pending = 0,
      bool usesProvider = false,
    }) => EnbSigningStatus.fromJson(<String, Object?>{
      'status': status,
      'ienLiveUsesDoconchainPrincipalSignature': usesProvider,
      'myPending': <Object?>[
        for (int i = 0; i < pending; i++)
          <String, Object?>{
            'id': 'req-$i',
            'signerRole': 'principal',
            'signerName': 'Ana Cruz',
            'entryNumber': '2026-00$i',
            'documentTitle': 'Deed of Sale',
          },
      ],
    });

    SigningJourney journeyOf({
      String? documentFileId = 'doc-1',
      MeetingDocumentSigners? signers,
      EnbSigningStatus? book,
    }) => SigningJourney.from(
      documentFileId: documentFileId,
      roster: signers,
      enb: book ?? enb(),
      email: 'me@example.com',
    );

    test('a session with no document asks for nothing', () {
      final SigningJourney journey = journeyOf(documentFileId: null);
      expect(journey.stage, SigningStage.noDocument);
      expect(journey.canSignDocument, isFalse);
      expect(journey.canSignBookEntry, isFalse);
    });

    test('an unread roster still offers signing', () {
      // The server is the authority on whose turn it is and says so in sentences worth
      // showing. Hiding the button whenever a read had not returned is `WN-210` again:
      // the control missing at exactly the moment the notary is waiting for it.
      final SigningJourney journey = journeyOf();
      expect(journey.stage, SigningStage.unknown);
      expect(journey.canSignDocument, isTrue);
    });

    test('an empty roster is the notary not having assigned anyone yet', () {
      // Not a statement about this user. Read as `notAssigned` it would tell a principal
      // they are not on their own document.
      final SigningJourney journey = journeyOf(
        signers: MeetingDocumentSigners.fromJson(<String, Object?>{
          'signers': <Object?>[],
          'plotCompletedAt': '2026-01-01T00:00:00.000Z',
        }),
      );
      expect(journey.stage, SigningStage.unknown);
      expect(journey.canSignDocument, isTrue);
    });

    test('unplotted is a waiting state, not an invitation (`WN-220`)', () {
      // The button used to appear here — the empty roster read as `unknown`, and unknown
      // offers signing. `initiate-signing` answers "Signature fields have not been
      // plotted yet", so the only thing behind the button was that refusal.
      final SigningJourney journey = journeyOf(
        signers: const MeetingDocumentSigners.empty(),
      );
      expect(journey.stage, SigningStage.awaitingPlot);
      expect(journey.canSignDocument, isFalse);
      expect(journey.canSignBookEntry, isFalse);
      expect(journey.isFinished, isFalse);
    });

    test('their turn is still not their turn until the fields exist', () {
      // The roster can name this signer as current before the notary has plotted: the
      // signature requests are backfilled independently of the plot step.
      final SigningJourney journey = journeyOf(
        signers: roster(meStatus: 'current', plotCompletedAt: null),
      );
      expect(journey.stage, SigningStage.awaitingPlot);
      expect(journey.canSignDocument, isFalse);
    });

    test('an unread roster still outranks the plot gate', () {
      // `WN-210` insurance. The gate fires on a definite answer only; a roster that has
      // not arrived says nothing about plotting and must not withhold the control.
      final SigningJourney journey = journeyOf();
      expect(journey.stage, SigningStage.unknown);
      expect(journey.canSignDocument, isTrue);
    });

    test('a refusal still outranks the plot gate', () {
      final SigningJourney journey = journeyOf(
        signers: roster(
          meStatus: 'current',
          declined: true,
          plotCompletedAt: null,
        ),
      );
      expect(journey.stage, SigningStage.declined);
    });

    test('MQA10-S01 waiting before the fields exist is the plot wait', () {
      // Walked 10/29 with the notary on the phone: after "Not yet" on the plot question
      // the room said "Waiting for Client Testing to sign first", though nothing had been
      // sent and the client had nothing to sign.
      final SigningJourney journey = journeyOf(
        signers: roster(
          meStatus: 'waiting',
          otherStatus: 'current',
          plotCompletedAt: null,
        ),
      );
      expect(journey.stage, SigningStage.awaitingPlot);
      expect(journey.canSignDocument, isFalse);
    });

    test('waiting on someone else names them', () {
      final SigningJourney journey = journeyOf(
        signers: roster(meStatus: 'waiting', otherStatus: 'current'),
      );
      expect(journey.stage, SigningStage.waitingForTurn);
      expect(journey.canSignDocument, isFalse);
      expect(journey.nextSigner?.displayName, 'Atty. Reyes');
    });

    test('our own turn is never reported as waiting on ourselves', () {
      final SigningJourney journey = journeyOf(
        signers: roster(meStatus: 'current'),
      );
      expect(journey.stage, SigningStage.signDocument);
      expect(journey.canSignDocument, isTrue);
      expect(journey.nextSigner, isNull);
    });

    test('a participant who is not a signer is told so', () {
      final SigningJourney journey = SigningJourney.from(
        documentFileId: 'doc-1',
        roster: roster(meStatus: 'current'),
        enb: enb(),
        email: 'someone-else@example.com',
      );
      expect(journey.stage, SigningStage.notAssigned);
      expect(journey.canSignDocument, isFalse);
    });

    test('a pending book entry outranks the roster', () {
      // The server empties `myPending` until the signer has finished every document
      // signature they owe, so a non-empty list already means document signing is behind
      // them — including when our own roster read is a moment stale.
      final SigningJourney journey = journeyOf(
        signers: roster(meStatus: 'current'),
        book: enb(status: 'active', pending: 2),
      );
      expect(journey.stage, SigningStage.signBookEntry);
      expect(journey.canSignBookEntry, isTrue);
      expect(journey.canSignDocument, isFalse);
      expect(journey.pendingBookEntries, 2);
      expect(
        journey.coversMultipleBookEntries,
        isTrue,
        reason:
            'signing once records both, and a signer expecting a second round should '
            'be told that rather than left to find out',
      );
    });

    test('one pending entry does not claim to cover several', () {
      // `WN-228`: the sentence about covering all of them is only true when there are
      // several, and a screen that says it about one is a screen nobody trusts twice.
      final SigningJourney journey = journeyOf(
        signers: roster(meStatus: 'current'),
        book: enb(status: 'active', pending: 1),
      );
      expect(journey.stage, SigningStage.signBookEntry);
      expect(journey.coversMultipleBookEntries, isFalse);
    });

    group('WN233 — the book entry waits for the act to be signed', () {
      test('a co-signer still to sign holds the book shut', () {
        // Reported twice from a device: the party who signed first was offered the
        // notarial book while the others had not started. `myPending` proves this
        // signer's own signing is done and says nothing about anybody else's.
        final SigningJourney journey = journeyOf(
          signers: roster(meStatus: 'signed', otherStatus: 'current'),
          book: enb(status: 'active', pending: 1),
        );

        expect(journey.canSignBookEntry, isFalse);
        expect(journey.stage, SigningStage.documentSigned);
      });

      test('once every signer is done, it opens', () {
        final SigningJourney journey = journeyOf(
          signers: roster(meStatus: 'signed', completed: true),
          book: enb(status: 'active', pending: 1),
        );

        expect(journey.canSignBookEntry, isTrue);
        expect(journey.stage, SigningStage.signBookEntry);
      });

      test('a roster that cannot answer does not withhold it', () {
        // `WN-210` — an empty roster is the notary not having assigned signers yet, not a
        // statement that signing is outstanding. Withholding on an absent answer is what
        // left the control missing at the moment the notary was waiting for it.
        final SigningJourney journey = journeyOf(
          signers: MeetingDocumentSigners.fromJson(<String, Object?>{
            'signers': <Object?>[],
            'fieldsPlaced': true,
          }),
          book: enb(status: 'active', pending: 1),
        );

        expect(journey.canSignBookEntry, isTrue);
      });
    });

    test('a decline outranks everything, including a pending entry', () {
      // A screen still saying "waiting for the others" over a declined envelope is
      // telling a signer to wait for something that will never happen.
      final SigningJourney journey = journeyOf(
        signers: roster(meStatus: 'waiting', declined: true),
        book: enb(status: 'active', pending: 1),
      );
      expect(journey.stage, SigningStage.declined);
      expect(journey.canSignDocument, isFalse);
      expect(journey.canSignBookEntry, isFalse);
      expect(journey.isFinished, isTrue);
    });

    test('signed but the book is still open is not finished', () {
      final SigningJourney journey = journeyOf(
        signers: roster(meStatus: 'signed'),
        book: enb(status: 'active'),
      );
      expect(journey.stage, SigningStage.documentSigned);
      expect(journey.isFinished, isFalse);
    });

    test('a signer waiting on the notary is told it is the notary', () {
      // `WN-233` — the book entry now opens only once the whole act is signed, so a party
      // who has finished sits with no control on screen. The status line names the notary,
      // and this is the fact it branches on: the outstanding signer is the notary.
      final SigningJourney journey = journeyOf(
        signers: roster(meStatus: 'signed', otherStatus: 'current'),
        book: enb(status: 'active'),
      );

      expect(journey.stage, SigningStage.documentSigned);
      expect(journey.canSignBookEntry, isFalse);
      expect(journey.nextSigner?.isNotary, isTrue);
    });

    group('WN239 — the document is reachable when the act is done', () {
      test('a finished act with a sealed PDF says so', () {
        final SigningJourney journey = journeyOf(
          signers: roster(
            meStatus: 'signed',
            completed: true,
            notarizedPdfReady: true,
          ),
          book: enb(status: 'completed'),
        );

        expect(journey.stage, SigningStage.complete);
        expect(journey.notarizedPdfReady, isTrue);
      });

      test('a finished act whose PDF has not arrived does not', () {
        // The notary seals and the file follows. Offering the control in between opens a
        // screen with nothing on it, so the status line carries the wait instead.
        final SigningJourney journey = journeyOf(
          signers: roster(meStatus: 'signed', completed: true),
          book: enb(status: 'completed'),
        );

        expect(journey.stage, SigningStage.complete);
        expect(journey.notarizedPdfReady, isFalse);
      });
    });

    test('signed with the book completed is finished', () {
      final SigningJourney journey = journeyOf(
        signers: roster(meStatus: 'signed'),
        book: enb(status: 'completed'),
      );
      expect(journey.stage, SigningStage.complete);
      expect(journey.isFinished, isTrue);
    });

    test('a live session takes the book signature from the provider', () {
      // The party already signed on DocuSign; reusing that mark is what keeps one
      // signature behind one act.
      expect(
        journeyOf(
          signers: roster(meStatus: 'signed'),
          book: enb(status: 'active', pending: 1, usesProvider: true),
        ).bookEntryNeedsDrawnSignature,
        isFalse,
      );
      expect(
        journeyOf(
          signers: roster(meStatus: 'signed'),
          book: enb(status: 'active', pending: 1),
        ).bookEntryNeedsDrawnSignature,
        isTrue,
      );
    });
  });

  group('a drawn signature becomes something the server accepts', () {
    test('an empty pad produces nothing, rather than an empty image', () async {
      expect(
        await encodeSignatureAsPngDataUrl(
          const QSignature(strokes: <List<Offset>>[], size: Size(300, 200)),
        ),
        isNull,
      );
      expect(
        await encodeSignatureAsPngDataUrl(
          // A single point is a tap, not a signature — the pad's own painter skips it too.
          const QSignature(
            strokes: <List<Offset>>[
              <Offset>[Offset(10, 10)],
            ],
            size: Size(300, 200),
          ),
        ),
        isNull,
      );
    });

    test('a pad with no measured size produces nothing', () async {
      expect(
        await encodeSignatureAsPngDataUrl(
          const QSignature(
            strokes: <List<Offset>>[
              <Offset>[Offset(0, 0), Offset(10, 10)],
            ],
            size: Size.zero,
          ),
        ),
        isNull,
      );
    });

    test('a drawn mark encodes inside the bounds the contract sets', () async {
      // `SignMeetingEnbEntryInputSchema` rejects anything that does not begin
      // `data:image/`, anything under 32 characters and anything over 600,000. A
      // signature rejected at submission is a failure at the worst possible moment,
      // because by then the strokes are gone.
      final String? encoded = await encodeSignatureAsPngDataUrl(
        QSignature(
          strokes: <List<Offset>>[
            <Offset>[
              for (double x = 0; x < 280; x += 4) Offset(x, 100 + (x % 40)),
            ],
            <Offset>[
              for (double y = 20; y < 180; y += 4) Offset(150 + (y % 30), y),
            ],
          ],
          size: const Size(300, 200),
        ),
      );

      expect(encoded, isNotNull);
      expect(encoded!, startsWith('data:image/png;base64,'));
      expect(encoded.length, greaterThanOrEqualTo(kMinSignatureDataUrlLength));
      expect(encoded.length, lessThanOrEqualTo(kMaxSignatureDataUrlLength));
    });
  });

  group('the notarial book entry', () {
    EnbSigningStatus status({
      bool usesProvider = false,
      int pending = 1,
      String role = 'principal',
    }) => EnbSigningStatus.fromJson(<String, Object?>{
      'status': 'active',
      'ienLiveUsesDoconchainPrincipalSignature': usesProvider,
      'myPending': <Object?>[
        for (int i = 0; i < pending; i++)
          <String, Object?>{
            'id': 'req-$i',
            'signerRole': role,
            'signerName': 'Ana Cruz',
            'entryNumber': '2026-0042',
            'documentTitle': 'Deed of Sale',
          },
      ],
    });

    Widget sheet(
      EnbSigningStatus s, {
      void Function(String, QSignature?)? onSign,
      bool isBusy = false,
    }) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(
        body: EnbBookSigningSheet(
          status: s,
          isBusy: isBusy,
          onSign: onSign ?? (String _, QSignature? _) {},
          onClose: () {},
        ),
      ),
    );

    testWidgets('submitting the entry does not take the screen down', (
      WidgetTester tester,
    ) async {
      // `WN-235` — the same fault the attestation sheet had one step earlier, and reached
      // the same way: acknowledge, submit, and the busy rebuild disabled the control while
      // the reason ladder returned null, because every reason it knew about had been
      // satisfied. The SF-08 assertion then fired mid-act.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(sheet(status()));
      await tester.pump();

      await tester.tap(find.textContaining('read and acknowledge'));
      await tester.pump();

      await tester.pumpWidget(sheet(status(), isBusy: true));
      await tester.pump();

      expect(tester.takeException(), isNull);
      final QButton submit = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.enbSubmit),
      );
      expect(submit.onPressed, isNull);
      expect(submit.disabledReason, l10n.enbSubmitting);
    });

    testWidgets('the statement the signer files is shown in full', (
      WidgetTester tester,
    ) async {
      // It is what they are about to file in their own name, so it is not summarised.
      await tester.pumpWidget(sheet(status()));
      await tester.pump();
      expect(find.text(EnbAcknowledgment.text), findsOneWidget);
    });

    testWidgets('the statement matches the shared contract, word for word', (
      WidgetTester tester,
    ) async {
      // Both clients must file the same sentence or the notarial book holds two
      // different acknowledgements for the same act. Read from the source rather than
      // restated here, so a change on either side fails this.
      //
      // **Anchored on `@repo/contracts`, not on the web modal.** Both hold the sentence
      // today — `ENB_SIGNATURE_ACK_TEXT` and a local `ENB_ACK_TEXT` — and they agree.
      // The contracts package is the one that cannot be refactored away: if the modal is
      // ever changed to import the shared constant, a test pointed at the modal would
      // stop finding the sentence and pass for the wrong reason.
      final File canonical = File(
        '../../packages/contracts/src/modules/v1/ien-attestation'
        '/notarial-attestation-texts.ts',
      );
      expect(
        canonical.existsSync(),
        isTrue,
        reason: 'the contracts constant moved',
      );
      final String source = canonical.readAsStringSync();
      // The web constant is written across several source lines; comparing the collapsed
      // whitespace compares the sentence rather than its formatting.
      String collapse(String v) => v.replaceAll(RegExp(r'\s+'), ' ').trim();
      expect(collapse(source), contains(collapse(EnbAcknowledgment.text)));
    });

    testWidgets('the statement is not drawn from the catalogue', (
      WidgetTester tester,
    ) async {
      // The catalogue is pseudo-localised on every locale sweep. An acknowledgement
      // drawn from it would be *submitted* as `«Î áçķñôŵļéðğé…»` and stored as the
      // signer's own words.
      final String arb = File(
        'lib/core/l10n/arb/app_en.arb',
      ).readAsStringSync();
      expect(arb, isNot(contains('Electronic Notarization Facility')));
    });

    testWidgets('signing is unavailable until the statement is acknowledged', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(sheet(status(usesProvider: true)));
      await tester.pump();
      // SF-08 — the disabled control names the next action rather than restating that it
      // is disabled.
      expect(find.textContaining('Tick the box above'), findsOneWidget);
    });

    testWidgets('a live session asks for no second signature', (
      WidgetTester tester,
    ) async {
      // The party already signed with the provider. A sheet that simply omitted the pad
      // would read as a missing step to someone who signed a moment ago, so the reason
      // is said out loud.
      await tester.pumpWidget(sheet(status(usesProvider: true)));
      await tester.pump();
      expect(find.byType(QSignaturePad), findsNothing);
      expect(find.textContaining('used for this entry too'), findsOneWidget);
    });

    testWidgets('a pre-signed session asks for the pad', (
      WidgetTester tester,
    ) async {
      // The parties never touched the provider, so the pad is the only signature there
      // is and the server refuses the entry without one.
      await tester.pumpWidget(sheet(status()));
      await tester.pump();
      expect(find.byType(QSignaturePad), findsOneWidget);
    });

    testWidgets('one acknowledgement is said to cover every entry owed', (
      WidgetTester tester,
    ) async {
      // The server loops over the signer's whole pending set. A signer with three
      // documents deserves to be told that once rather than asked three times.
      await tester.pumpWidget(sheet(status(usesProvider: true, pending: 3)));
      await tester.pump();
      expect(find.textContaining('all 3 of your entries'), findsOneWidget);
    });

    testWidgets('a single entry is not described as several', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(sheet(status(usesProvider: true)));
      await tester.pump();
      expect(find.textContaining('of your entries'), findsNothing);
    });

    testWidgets('an acknowledged live entry can be signed', (
      WidgetTester tester,
    ) async {
      String? signed;
      await tester.pumpWidget(
        sheet(
          status(usesProvider: true),
          onSign: (String requestId, QSignature? _) => signed = requestId,
        ),
      );
      await tester.pump();

      await tester.tap(find.textContaining('read and acknowledge'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sign the book entry'));
      await tester.pump();

      expect(signed, 'req-0', reason: 'the entry the server named');
    });

    testWidgets('the role the signer is signing in is named', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(sheet(status(role: 'witness')));
      await tester.pump();
      expect(find.text('Witness'), findsOneWidget);
    });

    testWidgets('an empty pending list is a state, not a blank sheet', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(sheet(const EnbSigningStatus.notStarted()));
      await tester.pump();
      expect(find.textContaining('nothing waiting'), findsOneWidget);
    });
  });

  group('the shell still owns protocol failures', () {
    test('neither signing client catches a DioException of its own', () {
      // FND-6 keeps protocol errors inside `ShellInterceptor`, which maps them to copy
      // somebody approved. One `catch (DioException e)` in a feature re-opens the path
      // that whole layer exists to close, and `shell-gate.mjs` fails the build on it.
      for (final String path in <String>[
        'lib/features/session/data/enb_signing_client.dart',
        'lib/features/session/data/ien_signing_client.dart',
      ]) {
        final String source = File(path).readAsStringSync();
        expect(source, isNot(contains('on DioException')), reason: path);
      }
    });

    test('a signature that could not be told is not reported as a failure', () {
      // The signature exists with the provider; only `mark-signed` failed. Saying
      // "signing failed" would be false and would send the user to sign a second time
      // against a completed envelope.
      final String route = File(
        'lib/features/session/presentation/screens/notarial_session_route.dart',
      ).readAsStringSync();
      expect(route, contains('vidSignMarkFailed'));
      expect(route, contains('[signing] could not mark signed'));
    });

    test('a decline never marks the document signed', () {
      // `mark-signed` against a refused document would record a signature that does not
      // exist and unblock the next signer over it.
      final String route = File(
        'lib/features/session/presentation/screens/notarial_session_route.dart',
      ).readAsStringSync();
      final int declined = route.indexOf('case SigningOutcome.declined:');
      final int abandoned = route.indexOf('case SigningOutcome.abandoned:');
      expect(declined, greaterThan(-1));
      expect(abandoned, greaterThan(declined));
      expect(
        route.substring(declined, abandoned),
        isNot(contains('_recordSignature')),
      );
    });
  });
}
