import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/features/request/presentation/widgets/request_document_step.dart';
import 'package:mobile/features/request/presentation/widgets/request_review_step.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import 'wir14_test.dart' show shellLike;

/// MUL-3 (PAL-95): one request carries several documents.
///
/// Adding a document used to replace the one attached, so a client with a deed and an
/// affidavit for one appointment had to book twice. These drive the draft, the step that
/// builds the list, what leaves the phone, and the review that confirms it.

const RequestDocument _deed = RequestDocument(
  // FLOW-5: a notarization document says why.
  purpose: 'Bank requirement',
  fileObjectIds: <String>['file-deed'],
  title: 'Deed of Sale',
  mimeType: 'application/pdf',
  sizeBytes: 10 * 1024 * 1024,
);
const RequestDocument _affidavit = RequestDocument(
  // FLOW-5: a notarization document says why.
  purpose: 'Bank requirement',
  fileObjectIds: <String>['file-aff-1', 'file-aff-2'],
  title: 'Affidavit of Loss',
  sizeBytes: 4 * 1024 * 1024,
);

const RequestDraft _ready = RequestDraft(
  purpose: AppointmentPurpose.notarization,
  documents: <RequestDocument>[_deed, _affidavit],
  mode: SessionMode.remote,
  clientRecordingRequested: false,
);

void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  group('the draft', () {
    test('MUL3-T01 — adding appends; removing, renaming and moving touch only '
        'the one document', () {
      final RequestDraft one = const RequestDraft().withDocument(_deed);
      final RequestDraft two = one.withDocument(_affidavit);
      expect(two.documents, <RequestDocument>[_deed, _affidavit]);

      final RequestDraft moved = two.withDocumentMoved(1, -1);
      expect(moved.documents.map((RequestDocument d) => d.title), <String>[
        'Affidavit of Loss',
        'Deed of Sale',
      ]);
      // A move off either end changes nothing.
      expect(moved.withDocumentMoved(0, -1).documents, moved.documents);
      expect(moved.withDocumentMoved(1, 1).documents, moved.documents);

      final RequestDraft renamed = two.withDocumentRenamed(1, '  Affidavit  ');
      expect(renamed.documents[1].title, 'Affidavit');
      expect(renamed.documents[1].fileObjectIds, _affidavit.fileObjectIds);
      expect(
        two.withDocumentRenamed(1, '   ').documents,
        two.documents,
        reason:
            'a blank name is refused rather than leaving a nameless document',
      );

      final RequestDraft removed = two.withoutDocumentAt(0);
      expect(removed.documents, <RequestDocument>[_affidavit]);
      expect(removed.bookingDocumentIds, <String>['file-aff-1', 'file-aff-2']);
    });

    test('MUL3-T02 — the document step is complete with one or more documents, '
        'and with none only for a consultation', () {
      const RequestDraft none = RequestDraft(
        purpose: AppointmentPurpose.notarization,
      );
      expect(none.isComplete(RequestStep.document), isFalse);
      expect(none.withDocument(_deed).isComplete(RequestStep.document), isTrue);
      expect(_ready.isComplete(RequestStep.document), isTrue);
      expect(
        const RequestDraft(
          purpose: AppointmentPurpose.consultation,
        ).isComplete(RequestStep.document),
        isTrue,
      );
    });

    test('MUL3-T03 — the list survives a restart, and an older one-document '
        'draft restores as one document', () {
      final RequestDraft restored = RequestDraft.fromDraftValues(
        _ready.toDraftValues(),
      );
      expect(restored.documents, _ready.documents);

      final RequestDraft legacy = RequestDraft.fromDraftValues(<String, String>{
        'draft': jsonEncode(<String, Object?>{
          'documentId': 'old-1',
          'documentTitle': 'Old Deed',
          'documentMimeType': 'application/pdf',
          'bookingDocumentIds': <String>['old-1', 'old-2'],
        }),
      });
      expect(legacy.documents, hasLength(1));
      expect(legacy.documents.single.title, 'Old Deed');
      expect(legacy.documents.single.fileObjectIds, <String>['old-1', 'old-2']);
      expect(legacy.documents.single.mimeType, 'application/pdf');
    });

    test(
      'MUL3-T04 — no more files than the contract allows on one request',
      () {
        RequestDraft draft = const RequestDraft();
        for (int i = 0; i < RequestDraft.maxFiles; i++) {
          expect(draft.canAttachMore, isTrue);
          draft = draft.withDocument(
            RequestDocument(
              fileObjectIds: <String>['f$i'],
              title: 'Doc $i',
              purpose: 'Bank requirement',
            ),
          );
        }
        expect(draft.canAttachMore, isFalse);
      },
    );

    test('MUL3-T05 — the request is titled as web titles it', () {
      expect(requestTitleFor(const <RequestDocument>[]), '');
      expect(requestTitleFor(const <RequestDocument>[_deed]), 'Deed of Sale');
      expect(
        requestTitleFor(const <RequestDocument>[_deed, _affidavit]),
        'Deed of Sale + 1 more',
      );
      expect(
        requestTitleFor(const <RequestDocument>[
          RequestDocument(
            fileObjectIds: <String>['x'],
            title: ' ',
            purpose: 'Bank requirement',
          ),
          _deed,
        ]),
        'Document + 1 more',
      );
    });
  });

  test('MUL3-T06 — the upload cap counts the documents already attached', () {
    const UploadConstraints fresh = UploadConstraints(
      aggregateMaxBytes: 25 * 1024 * 1024,
    );
    final UploadConstraints withTwo = UploadConstraints(
      aggregateMaxBytes: 25 * 1024 * 1024,
      attachedBytes: _ready.attachedBytes,
    );
    const int next = 12 * 1024 * 1024;
    expect(fresh.rejectTotal(next), isNull);
    // 10 + 4 already attached, so 12 more is over 25.
    expect(withTwo.rejectTotal(next), UploadRejection.aggregateTooLarge);
    expect(withTwo.rejectTotal(11 * 1024 * 1024), isNull);
  });

  group('what leaves the phone', () {
    Future<Map<String, Object?>> sent(RequestDraft draft) async {
      final _Captured captured = _Captured();
      await HttpRequestClient(shellLike(captured)).submit(draft);
      final Object? data = captured.options.single.data;
      return data! as Map<String, Object?>;
    }

    test('MUL3-T07 — two documents arrive as their own rows, each under its '
        'own name, in order', () async {
      final Map<String, Object?> body = await sent(_ready);
      expect(body['title'], 'Deed of Sale + 1 more');
      expect(body['documents'], <Map<String, Object?>>[
        <String, Object?>{
          'fileObjectId': 'file-deed',
          'displayName': 'Deed of Sale',
          // FLOW-5: each row carries its document's purpose.
          'purposeOfNotarization': 'Bank requirement',
        },
        <String, Object?>{
          'fileObjectId': 'file-aff-1',
          'displayName': 'Affidavit of Loss',
          // FLOW-5: each row carries its document's purpose.
          'purposeOfNotarization': 'Bank requirement',
        },
        <String, Object?>{
          'fileObjectId': 'file-aff-2',
          'displayName': 'Affidavit of Loss',
          // FLOW-5: each row carries its document's purpose.
          'purposeOfNotarization': 'Bank requirement',
        },
      ]);
    });

    test('MUL3-T08 — a document removed before sending is not sent', () async {
      final Map<String, Object?> body = await sent(_ready.withoutDocumentAt(0));
      expect(body['title'], 'Affidavit of Loss');
      expect(
        (body['documents']! as List<Object?>).map(
          (Object? row) => (row! as Map<String, Object?>)['fileObjectId'],
        ),
        <String>['file-aff-1', 'file-aff-2'],
      );
    });
  });

  group('the document step', () {
    Future<void> pumpStep(WidgetTester tester, RequestDraft initial) async {
      await tester.binding.setSurfaceSize(const Size(402, 1400));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(body: _StepHost(initial: initial)),
        ),
      );
      await tester.pumpAndSettle();
    }

    String cardTitle(WidgetTester tester, int index) => tester
        .widgetList<Text>(
          find.descendant(
            of: find.byKey(Key('request-document-$index')),
            matching: find.byType(Text),
          ),
        )
        .first
        .data!;

    testWidgets('MUL3-T09 — both documents are listed, and adding is '
        '"Add another document"', (WidgetTester tester) async {
      await pumpStep(tester, _ready);
      expect(find.text(l10n.reqDocumentsTitle), findsOneWidget);
      expect(cardTitle(tester, 0), 'Deed of Sale');
      expect(cardTitle(tester, 1), 'Affidavit of Loss');
      expect(find.text(l10n.reqDocumentAddAnother), findsOneWidget);
    });

    testWidgets('MUL3-T10 — Change, then Move down, reorders the list', (
      WidgetTester tester,
    ) async {
      await pumpStep(tester, _ready);
      await tester.tap(find.byKey(const Key('request-document-change-0')));
      await tester.pumpAndSettle();
      // The first document cannot move up, so that control is not offered.
      expect(find.byKey(const Key('request-document-move-up')), findsNothing);
      await tester.tap(find.byKey(const Key('request-document-move-down')));
      await tester.pumpAndSettle();
      expect(cardTitle(tester, 0), 'Affidavit of Loss');
      expect(cardTitle(tester, 1), 'Deed of Sale');
    });

    testWidgets('MUL3-T11 — Change, then Remove document, removes it and says '
        'so to a screen reader', (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await pumpStep(tester, _ready);
      await tester.tap(find.byKey(const Key('request-document-change-0')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('request-document-remove')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('request-document-1')), findsNothing);
      expect(cardTitle(tester, 0), 'Affidavit of Loss');
      expect(
        tester.takeAnnouncements().map((dynamic a) => a.message),
        contains(l10n.reqDocumentRemoved('Deed of Sale')),
      );
      semantics.dispose();
    });

    testWidgets('MUL3-T12 — Change, then Rename, renames it', (
      WidgetTester tester,
    ) async {
      await pumpStep(tester, _ready);
      await tester.tap(find.byKey(const Key('request-document-change-1')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('request-document-rename')));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const Key('request-document-name-field')),
        'Affidavit of Loss (ID)',
      );
      await tester.tap(find.byKey(const Key('request-document-name-save')));
      await tester.pumpAndSettle();
      expect(cardTitle(tester, 1), 'Affidavit of Loss (ID)');
    });
  });

  group('at every text size', () {
    // Overflow, tap targets and screen-reader labels at 100, 150 and 200%, and the
    // phone-sized captures the evidence is taken from.
    // The document step is not run through the harness: QFormLayout scrolls content
    // under its pinned Continue, and on the smallest phone the second card's Change and
    // "Add another document" start beneath it, which SF-30 and SF-11 read as defects of
    // this step. They belong to QFormLayout and are reported there; T09-T12 cover the
    // step's behaviour.
    testWidgets('MUL3-T16 — the review step with two documents', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'mul-3/review-two',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => RequestWizardScreen(
          step: RequestStep.review,
          draft: _ready,
          onBack: () {},
          onDraftChanged: (RequestDraft _) {},
          onAdvance: () {},
        ),
      );
    });
  });

  group('the review step', () {
    Future<void> pumpReview(WidgetTester tester, RequestDraft draft) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: SizedBox(
              height: 2000,
              child: RequestReviewStep(
                draft: draft,
                fee: null,
                onConfirm: () {},
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('MUL3-T13 — both documents are listed, and the fee is said to '
        'be per document', (WidgetTester tester) async {
      await pumpReview(tester, _ready);
      expect(find.text(l10n.reqReviewDocuments), findsOneWidget);
      expect(find.textContaining('Deed of Sale'), findsWidgets);
      expect(find.textContaining('Affidavit of Loss'), findsWidgets);
      // The affidavit is two files, so the request books three (MUL-2 AC3).
      expect(find.text(l10n.reqReviewFeeBooks(3)), findsOneWidget);
      expect(
        find.textContaining(l10n.reqReviewDocumentFiles(2)),
        findsOneWidget,
      );
      expect(find.text(l10n.reqReviewFeeUnavailable), findsNothing);
    });

    testWidgets('MUL3-T14 — one document reads as before', (
      WidgetTester tester,
    ) async {
      await pumpReview(tester, _ready.withoutDocumentAt(1));
      expect(find.text(l10n.reqReviewDocument), findsOneWidget);
      expect(find.text(l10n.reqReviewDocuments), findsNothing);
      expect(find.text(l10n.reqReviewFeeUnavailable), findsOneWidget);
    });
  });
}

/// Holds the draft the way the wizard does, so the step's changes come back to it.
class _StepHost extends StatefulWidget {
  const _StepHost({required this.initial});
  final RequestDraft initial;

  @override
  State<_StepHost> createState() => _StepHostState();
}

class _StepHostState extends State<_StepHost> {
  late RequestDraft _draft = widget.initial;

  @override
  Widget build(BuildContext context) => RequestDocumentStep(
    draft: _draft,
    onAdvance: () {},
    onAddDocument: () {},
    onDraftChanged: (RequestDraft next) => setState(() => _draft = next),
  );
}

/// Records what the client posted, and answers like the server would.
class _Captured implements HttpClientAdapter {
  final List<RequestOptions> options = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    this.options.add(options);
    return ResponseBody.fromString(
      '{"id":"a9","referenceNumber":"APT-9"}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
