import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/features/delivery/data/certified_copy_client.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/features/delivery/presentation/screens/certified_copy_route.dart';
import 'package:mobile/features/delivery/presentation/screens/request_certified_copy_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/request_void_screen.dart';
import 'package:mobile/features/delivery/presentation/widgets/notarized_document_actions.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// `WN-246` — the post-notarization lifecycle, on the screen a document is read from.
///
/// NPR-6 built the client and the five states behind it and nothing rendered them: a
/// finished document on a phone offered reading and nothing else, while web's Signed row
/// had offered a certified true copy, a registry check and a void request all along. These
/// prove the row decides what is offered, that a grant is not mistaken for a payment, and
/// that the compliance form refuses in the app rather than at the server.
void main() {
  SignedDocumentRecord record({
    String appointmentId = 'appt-1',
    String title = 'Deed of Sale',
    String? registryActId = 'act-9',
    String? entryHint = 'Book 6 / Entry 103',
    CertifiedCopyRequest? ctc,
    VoidRequest voided = const VoidRequest(stage: VoidStage.available),
  }) => SignedDocumentRecord(
    id: '$appointmentId:file-1',
    appointmentId: appointmentId,
    documentFileId: 'file-1',
    documentTitle: title,
    enpName: 'Atty. Reyes',
    documentType: 'Deed',
    registryEntryHint: entryHint,
    registryActId: registryActId,
    ctc: ctc,
    voidRequest: voided,
  );

  CertifiedCopyRequest ctc({
    CtcOutcome? outcome = CtcOutcome.pending,
    int? fee,
    bool paid = false,
    int? balance,
    String? refusal,
  }) => CertifiedCopyRequest(
    id: 'ctc-1',
    outcome: outcome,
    refusalReason: refusal,
    quotedFeePhp: fee,
    paymentRequired: fee != null,
    paymentPaid: paid,
    walletBalancePhp: balance,
  );

  Widget panel(SignedDocumentRecord row, {VoidCallback? onVoid}) =>
      AnalyticsScope(
        service: AnalyticsService(
          sink: RecordingAnalyticsSink(),
          consent: AnalyticsConsent.unknown,
          releaseTag: const ReleaseTag(
            version: '1.0.0',
            build: '1',
            environment: 'test',
          ),
        ),
        child: NotarizedDocumentActions(
          record: row,
          onRequestCertifiedCopy: () {},
          onPayFromWallet: () {},
          onVerify: () {},
          onRequestVoid: onVoid ?? () {},
          onRefresh: () {},
        ),
      );

  group('WN246 — the server\'s row decides what is offered', () {
    test('a row missing either id is dropped, not rendered without actions', () {
      final List<SignedDocumentRecord>
      rows = HttpCertifiedCopyClient.rowsFrom(<Object?>[
        <String, Object?>{
          'id': 'a:b',
          'appointmentId': 'a',
          'documentFileId': 'b',
          'documentTitle': 'Deed',
          'enpName': 'Atty. Reyes',
        },
        // No documentFileId: every route in the lifecycle is addressed by the pair, so
        // this row could only produce controls that fail.
        <String, Object?>{'appointmentId': 'a', 'documentTitle': 'Deed'},
        'not a row',
      ]);

      expect(rows, hasLength(1));
      expect(rows.single.documentFileId, 'b');
    });

    test('a body that is not a list is no rows, never an exception', () {
      expect(HttpCertifiedCopyClient.rowsFrom(null), isEmpty);
      expect(HttpCertifiedCopyClient.rowsFrom(<String, Object?>{}), isEmpty);
    });

    test('the row carries the registry entry the form has to name', () {
      final SignedDocumentRecord? row = SignedDocumentRecord.fromJson(
        <String, Object?>{
          'id': 'a:b',
          'appointmentId': 'a',
          'documentFileId': 'b',
          'documentTitle': 'Deed of Sale',
          'documentType': 'Deed',
          'enpName': 'Atty. Reyes',
          'registryEntryHint': 'Book 6 / Entry 103',
          'registryActId': 'act-9',
          'ctcRequest': <String, Object?>{'id': 'ctc-1', 'outcome': 'pending'},
          'voidRequest': <String, Object?>{
            'status': 'pending',
            'reason': 'The parties withdrew',
          },
        },
      );

      expect(row, isNotNull);
      expect(row!.registryEntryHint, 'Book 6 / Entry 103');
      expect(row.ctcStage, CtcStage.awaitingQuote);
      expect(row.voidRequest.stage, VoidStage.pending);
    });

    test('void is offered only where there is an entry to void', () {
      expect(record().allowsVoidRequest, isTrue);
      expect(
        record(registryActId: null).allowsVoidRequest,
        isFalse,
        reason: 'no notarial book entry means there is nothing to void',
      );
      expect(
        record(
          voided: const VoidRequest(stage: VoidStage.pending),
        ).allowsVoidRequest,
        isFalse,
        reason: 'a second request is a duplicate the server refuses',
      );
    });

    test('a refusal may be answered; a live request may not be repeated', () {
      expect(record().allowsCtcRequest, isTrue);
      expect(record(ctc: ctc()).allowsCtcRequest, isFalse);
      expect(
        record(ctc: ctc(outcome: CtcOutcome.refused)).allowsCtcRequest,
        isTrue,
        reason: 'a refusal with a fixable reason must have a way back',
      );
      expect(
        record(
          voided: const VoidRequest(stage: VoidStage.voided),
        ).allowsCtcRequest,
        isFalse,
        reason: 'a voided entry has no certified copy to issue',
      );
    });

    test('a grant does not clear a debt', () {
      final SignedDocumentRecord owed = record(
        ctc: ctc(outcome: CtcOutcome.granted, fee: 250, balance: 500),
      );

      expect(
        owed.ctcStage,
        CtcStage.paymentDue,
        reason: 'granted with a quote outstanding is a payment state',
      );
      expect(
        owed.allowsCtcAccess,
        isFalse,
        reason: 'certified content must not open against an unpaid quote',
      );
      expect(owed.allowsCtcPayment, isTrue);

      final SignedDocumentRecord settled = record(
        ctc: ctc(outcome: CtcOutcome.granted, fee: 250, paid: true),
      );
      expect(settled.ctcStage, CtcStage.granted);
      expect(settled.allowsCtcAccess, isTrue);
    });

    test('replacing the money keeps the registry fields the form needs', () {
      final SignedDocumentRecord next = record().withCtc(ctc(fee: 250));

      expect(next.registryEntryHint, 'Book 6 / Entry 103');
      expect(next.registryActId, 'act-9');
      expect(next.ctc?.quotedFeePhp, 250);
    });
  });

  group('WN246 — the panel draws only what the row permits', () {
    testWidgets('a document with no request offers one', (
      WidgetTester tester,
    ) async {
      await pumpComponent(tester, panel(record()));

      expect(find.text('Request certified true copy'), findsOneWidget);
      expect(find.text('Pay from wallet'), findsNothing);
      expect(find.text('Verify'), findsOneWidget);
      expect(find.text('Void request'), findsOneWidget);
    });

    testWidgets('a priced, affordable request offers the wallet', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        panel(record(ctc: ctc(fee: 250, balance: 500))),
      );

      expect(find.text('Pay from wallet'), findsOneWidget);
      expect(
        find.text('Request certified true copy'),
        findsNothing,
        reason: 'a request already moving is not offered again',
      );
    });

    testWidgets('an unaffordable quote offers no doomed payment', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        panel(record(ctc: ctc(fee: 250, balance: 100))),
      );

      expect(find.text('Pay from wallet'), findsNothing);
      // The remedy is the funding path, and the sentence names both figures.
      expect(find.textContaining('Top up to continue'), findsOneWidget);
    });

    testWidgets('a refusal is shown verbatim, with a way back', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        panel(
          record(
            ctc: ctc(
              outcome: CtcOutcome.refused,
              refusal: 'The entry is under review',
            ),
          ),
        ),
      );

      expect(
        find.textContaining('The entry is under review'),
        findsOneWidget,
        reason: 'the ENP\'s own words, never paraphrased',
      );
      expect(find.text('Submit a new request'), findsOneWidget);
    });

    testWidgets('a document with no registry entry offers no void at all', (
      WidgetTester tester,
    ) async {
      await pumpComponent(tester, panel(record(registryActId: null)));

      expect(find.text('Void this entry'), findsNothing);
      expect(
        find.text('Void request'),
        findsNothing,
        reason: 'a disabled control here would have no answer to give (SF-08)',
      );
    });

    testWidgets('a voided entry shows both reasons and offers nothing', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        panel(
          record(
            voided: const VoidRequest(
              stage: VoidStage.voided,
              reason: 'The parties withdrew',
              voidReason: 'Superseded by a corrected deed',
            ),
          ),
        ),
      );

      expect(find.textContaining('The parties withdrew'), findsOneWidget);
      expect(
        find.textContaining('Superseded by a corrected deed'),
        findsOneWidget,
      );
      expect(find.text('Void request'), findsNothing);
    });
  });

  group('WN246 — the compliance form refuses in the app', () {
    late List<CtcComplianceForm> submitted;

    Widget form({SignedDocumentRecord? row}) => AnalyticsScope(
      service: AnalyticsService(
        sink: RecordingAnalyticsSink(),
        consent: AnalyticsConsent.unknown,
        releaseTag: const ReleaseTag(
          version: '1.0.0',
          build: '1',
          environment: 'test',
        ),
      ),
      child: RequestCertifiedCopyScreen(
        record: row ?? record(),
        requesterName: 'Maria Santos',
        onBack: () {},
        onGetHelp: () {},
        onSubmit:
            ({
              required String requesterAddress,
              required CtcComplianceForm compliance,
              required QSignature signature,
            }) => submitted.add(compliance),
      ),
    );

    setUp(() => submitted = <CtcComplianceForm>[]);

    testWidgets('an empty address is named before anything is sent', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        form(),
        chrome: PumpChrome.bare,
        // Tall enough that the whole form is laid out; the screen scrolls in the app.
        surfaceSize: const Size(420, 3200),
      );

      await tester.tap(find.text('Send request'));
      await tester.pump();

      expect(find.text('Please give your address.'), findsOneWidget);
      expect(submitted, isEmpty);
    });

    testWidgets('the entry is locked to the one the server named', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        form(),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 3200),
      );

      expect(
        find.text('Taken from the registry entry for this document.'),
        findsOneWidget,
        reason: 'a client must not ask about an entry other than this one',
      );
      expect(find.textContaining('Book 6 / Entry 103'), findsWidgets);
    });

    testWidgets('a document with no named entry leaves the field open', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        form(row: record(entryHint: null)),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 3200),
      );

      expect(
        find.text('Taken from the registry entry for this document.'),
        findsNothing,
      );
    });
  });

  group('WN246 — the void request is a request', () {
    testWidgets('an empty reason is refused here, not by the server', (
      WidgetTester tester,
    ) async {
      final List<String> sent = <String>[];
      await pumpComponent(
        tester,
        AnalyticsScope(
          service: AnalyticsService(
            sink: RecordingAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'test',
            ),
          ),
          child: RequestVoidScreen(
            documentTitle: 'Deed of Sale',
            onBack: () {},
            onSubmit: sent.add,
          ),
        ),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 1400),
      );

      await tester.tap(find.text('Send void request'));
      await tester.pump();

      expect(
        find.text('Please say why this entry should be voided.'),
        findsOneWidget,
      );
      expect(sent, isEmpty);

      await tester.enterText(
        find.byType(TextField).first,
        'The parties withdrew',
      );
      await tester.tap(find.text('Send void request'));
      await tester.pump();

      expect(sent, <String>['The parties withdrew']);
    });

    testWidgets('it says the document is not deleted, before the reason', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        AnalyticsScope(
          service: AnalyticsService(
            sink: RecordingAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'test',
            ),
          ),
          child: RequestVoidScreen(
            documentTitle: 'Deed of Sale',
            onBack: () {},
            onSubmit: (String _) {},
          ),
        ),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 1400),
      );

      expect(
        find.textContaining('The document itself is not deleted'),
        findsOneWidget,
      );
    });
  });

  group('WN253 — a quote is payable, not a dead end', () {
    /// The row exactly as `GET /signed/documents` sends it once the ENP sends a quote:
    /// a fee, a `quoteSentAt`, unpaid — and **no wallet balance**, because
    /// `SignedDocumentCtcRequestSchema` does not carry one.
    SignedDocumentRecord justQuoted() => record(
      ctc: CertifiedCopyRequest(
        id: 'ctc-1',
        outcome: CtcOutcome.pending,
        quotedFeePhp: 250,
        quoteSentAt: DateTime.utc(2026, 9, 22),
        paymentRequired: true,
      ),
    );

    test('a quote with no balance yet is not reported as unpayable', () {
      expect(justQuoted().ctc!.paymentOutstanding, isTrue);
      expect(
        justQuoted().ctcStage,
        CtcStage.insufficientBalance,
        reason: 'NPR-6 refuses to call an unknown wallet an affordable one',
      );
    });

    testWidgets('and the card does not claim a shortfall it cannot name', (
      WidgetTester tester,
    ) async {
      await pumpComponent(tester, panel(justQuoted()));

      // The defect: "Your certified copy costs PHP 250.00 and your wallet has . Top up to
      // continue." — a blank where the figure should be, beside no way to pay.
      expect(find.textContaining('your wallet has .'), findsNothing);
      expect(find.textContaining('Checking your wallet'), findsOneWidget);
    });

    test('the payment route supplies the balance the list lacks', () {
      // `GET /signed/ctc/{id}/payment` is the only route that reports one.
      final CertifiedCopyRequest money = CertifiedCopyRequest(
        id: 'ctc-1',
        outcome: CtcOutcome.pending,
        walletBalancePhp: 500,
      );
      final SignedDocumentRecord paid = justQuoted().withCtc(
        justQuoted().ctc!.withMoney(money),
      );

      expect(paid.ctcStage, CtcStage.paymentDue);
      expect(
        paid.allowsCtcPayment,
        isTrue,
        reason: 'the control the client needs in order to pay at all',
      );
    });

    test('a balance short of the fee names both figures', () {
      final SignedDocumentRecord short = justQuoted().withCtc(
        justQuoted().ctc!.withMoney(
          const CertifiedCopyRequest(
            id: 'ctc-1',
            outcome: CtcOutcome.pending,
            walletBalancePhp: 100,
          ),
        ),
      );

      expect(short.ctcStage, CtcStage.insufficientBalance);
      expect(short.allowsCtcPayment, isFalse, reason: 'no doomed payment');
      expect(short.ctc!.walletBalancePhp, 100);
    });

    test('the overlay keeps the ENP decision and never unpays a payment', () {
      final CertifiedCopyRequest listRow = CertifiedCopyRequest(
        id: 'ctc-1',
        outcome: CtcOutcome.granted,
        refusalReason: null,
        quotedFeePhp: 250,
        quoteSentAt: DateTime.utc(2026, 9, 22),
        paymentRequired: true,
        paymentPaid: true,
      );
      // A payment route that has not caught up must not drag the row backwards.
      final CertifiedCopyRequest merged = listRow.withMoney(
        const CertifiedCopyRequest(
          id: 'ctc-1',
          outcome: CtcOutcome.pending,
          walletBalancePhp: 0,
        ),
      );

      expect(merged.outcome, CtcOutcome.granted);
      expect(merged.paymentPaid, isTrue);
      expect(merged.walletBalancePhp, 0);
    });

    testWidgets('a paid, granted copy never shows a payment control', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        panel(
          record(ctc: ctc(outcome: CtcOutcome.granted, fee: 250, paid: true)),
        ),
      );

      expect(find.text('Pay from wallet'), findsNothing);
      expect(
        find.textContaining('Your certified copy is ready'),
        findsOneWidget,
      );
    });
  });

  group('WN249 — the phone is not told, so it asks', () {
    test(
      'a state somebody else still owes an answer to is worth re-reading',
      () {
        // The ENP\'s quote, grant and refusal all happen on another device, and
        // `decideEnbAccessRequest` emits nothing to the client.
        expect(record(ctc: ctc()).awaitsDecision, isTrue);
        expect(record(ctc: ctc(fee: 250, balance: 500)).awaitsDecision, isTrue);
        expect(record(ctc: ctc(fee: 250, balance: 10)).awaitsDecision, isTrue);
        expect(record(ctc: ctc(fee: 250, paid: true)).awaitsDecision, isTrue);
        expect(record(ctc: ctc(outcome: null)).awaitsDecision, isTrue);
        expect(
          record(
            voided: const VoidRequest(stage: VoidStage.pending),
          ).awaitsDecision,
          isTrue,
        );
      },
    );

    test('a settled state is not polled', () {
      expect(
        record().awaitsDecision,
        isFalse,
        reason: 'nothing has been asked for, so nobody owes an answer',
      );
      expect(
        record(ctc: ctc(outcome: CtcOutcome.granted)).awaitsDecision,
        isFalse,
      );
      expect(
        record(ctc: ctc(outcome: CtcOutcome.refused)).awaitsDecision,
        isFalse,
      );
    });

    test('a fee with no quote sent is not money owed', () {
      // `paymentRequired` is the server\'s own `Boolean(quoteSentAt)`. Reading the figure
      // alone would lock a granted copy behind a debt nobody had asked for.
      final SignedDocumentRecord granted = record(
        ctc: CertifiedCopyRequest(
          id: 'ctc-1',
          outcome: CtcOutcome.granted,
          quotedFeePhp: 250,
          walletBalancePhp: 500,
        ),
      );

      expect(granted.ctc!.paymentOutstanding, isFalse);
      expect(granted.ctcStage, CtcStage.granted);
      expect(granted.allowsCtcAccess, isTrue);
    });

    testWidgets('a waiting row offers a way to ask again', (
      WidgetTester tester,
    ) async {
      await pumpComponent(tester, panel(record(ctc: ctc())));

      expect(
        find.text('Refresh'),
        findsOneWidget,
        reason: 'the stage copy tells the user to refresh; this is the control',
      );
    });

    testWidgets('a decided row does not', (WidgetTester tester) async {
      await pumpComponent(
        tester,
        panel(record(ctc: ctc(outcome: CtcOutcome.granted))),
      );

      expect(find.text('Refresh'), findsNothing);
    });

    testWidgets('pressing it asks', (WidgetTester tester) async {
      int asked = 0;
      await pumpComponent(
        tester,
        AnalyticsScope(
          service: AnalyticsService(
            sink: RecordingAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'test',
            ),
          ),
          child: NotarizedDocumentActions(
            record: record(ctc: ctc()),
            onRequestCertifiedCopy: () {},
            onPayFromWallet: () {},
            onVerify: () {},
            onRequestVoid: () {},
            onRefresh: () => asked++,
          ),
        ),
      );

      await tester.tap(find.text('Refresh'));
      await tester.pump();

      expect(asked, 1);
    });
  });

  group('WN247 — the file is withheld until the copy is granted', () {
    Widget preview({String? lockedReason, bool hasFile = true}) =>
        AnalyticsScope(
          service: AnalyticsService(
            sink: RecordingAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'test',
            ),
          ),
          child: DocumentPreviewScreen(
            document: const PreviewDocument(
              id: 'appt-1',
              title: 'Deed of Sale',
              pageCount: 1,
            ),
            onBack: () {},
            onDelete: () {},
            onGetHelp: () {},
            onOpen: hasFile ? () async => null : null,
            onDownload: hasFile ? () async => null : null,
            fileLockedReason: lockedReason,
          ),
        );

    testWidgets('a granted, settled copy leaves Open and Download in place', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        preview(),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 2400),
      );

      expect(find.text('Open document'), findsOneWidget);
      expect(find.text('Download'), findsOneWidget);
      expect(find.text('Certified true copy needed'), findsNothing);
    });

    testWidgets('an ungranted request hides both, and says why', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        preview(
          lockedReason:
              'You can open and download this document once your notary '
              'grants your certified true copy.',
        ),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 2400),
      );

      expect(find.text('Open document'), findsNothing);
      expect(find.text('Download'), findsNothing);
      expect(find.text('Certified true copy needed'), findsOneWidget);
      expect(
        find.textContaining('once your notary grants'),
        findsOneWidget,
        reason: 'SF-08 — the control is absent and the reason is not',
      );
    });

    testWidgets('the lock reads differently from an unfetchable document', (
      WidgetTester tester,
    ) async {
      // `WN-241`'s panel means "we could not get this file"; the lock means "you have
      // not finished a step". A client whose copy is pending must not read the first.
      await pumpComponent(
        tester,
        preview(hasFile: false),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 2400),
      );

      expect(find.text('Certified true copy needed'), findsNothing);
      expect(find.text('Open document'), findsNothing);
    });

    testWidgets('a locked document still offers a way to a human', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        preview(lockedReason: 'Locked for the test.'),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 2400),
      );

      expect(find.text('Get help with this'), findsOneWidget);
    });

    test('only a granted, settled, unvoided row opens the file', () {
      // The rule web's Signed row applies, asserted on the value the gate reads.
      expect(record().allowsCtcAccess, isFalse, reason: 'no request, no copy');
      expect(record(ctc: ctc()).allowsCtcAccess, isFalse);
      expect(
        record(ctc: ctc(outcome: CtcOutcome.granted)).allowsCtcAccess,
        isTrue,
      );
      expect(
        record(
          ctc: ctc(outcome: CtcOutcome.granted, fee: 250, balance: 500),
        ).allowsCtcAccess,
        isFalse,
        reason: 'granted is not paid for',
      );
      expect(
        record(
          ctc: ctc(outcome: CtcOutcome.granted),
          voided: const VoidRequest(stage: VoidStage.voided),
        ).allowsCtcAccess,
        isFalse,
        reason: 'a voided entry has nothing valid to hand over',
      );
    });

    test('a document the signed list does not carry is never locked', () {
      // The gate is scoped to notarized documents: the list returns only those, and a
      // document still being prepared has no certified copy to grant.
      expect(
        matchSignedRow(
          <SignedDocumentRecord>[record()],
          appointmentId: 'other-appt',
          documentTitle: 'Deed of Sale',
        ),
        isNull,
      );
    });

    test('several documents in one appointment resolve by title', () {
      final List<SignedDocumentRecord> rows = <SignedDocumentRecord>[
        record(title: 'Affidavit'),
        record(title: 'Deed of Sale'),
      ];

      expect(
        matchSignedRow(
          rows,
          appointmentId: 'appt-1',
          documentTitle: 'Deed of Sale',
        )?.documentTitle,
        'Deed of Sale',
      );
      // A renamed document still resolves: the title is a tie-break, not a filter.
      expect(
        matchSignedRow(
          rows,
          appointmentId: 'appt-1',
          documentTitle: 'Renamed by the client',
        )?.documentTitle,
        'Affidavit',
      );
    });
  });

  group('WN246 — the document screen carries the section', () {
    testWidgets('the lifecycle slot renders beneath the document', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        AnalyticsScope(
          service: AnalyticsService(
            sink: RecordingAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'test',
            ),
          ),
          child: DocumentPreviewScreen(
            document: const PreviewDocument(
              id: 'appt-1',
              title: 'Deed of Sale',
              pageCount: 1,
            ),
            onBack: () {},
            onDelete: () {},
            onGetHelp: () {},
            lifecycle: panel(record()),
          ),
        ),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 2400),
      );

      expect(find.text('Certified true copy'), findsOneWidget);
      expect(find.text('Request certified true copy'), findsOneWidget);
    });

    testWidgets('a document with no lifecycle is unchanged', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        AnalyticsScope(
          service: AnalyticsService(
            sink: RecordingAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'test',
            ),
          ),
          child: DocumentPreviewScreen(
            document: const PreviewDocument(
              id: 'appt-1',
              title: 'Deed of Sale',
              pageCount: 1,
            ),
            onBack: () {},
            onDelete: () {},
            onGetHelp: () {},
          ),
        ),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 2400),
      );

      expect(find.text('Certified true copy'), findsNothing);
    });
  });
}
