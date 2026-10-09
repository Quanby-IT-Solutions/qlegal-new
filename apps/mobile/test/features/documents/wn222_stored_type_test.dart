import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/http_document_uploader.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/document_type.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/presentation/widgets/upload_progress_card.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

/// `WN-222` — the type the document was **stored** as, on the screen that sent it.
///
/// A `.docx` is converted to PDF server-side (`FilesService.asPdfIfWord`, `WN-172`,
/// `WN-173`), and until now the reply carried only a `fileObjectId`: neither client could
/// tell a conversion that worked from one that silently did not, and neither could the user.
/// The upload now answers with the stored mime and the card names it.
void main() {
  const String docxMime =
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  group('WN222-T01 — the mime is read, never assumed', () {
    test('the three types the bucket accepts are named', () {
      expect(DocumentType.fromMime('application/pdf'), DocumentType.pdf);
      expect(DocumentType.fromMime(docxMime), DocumentType.wordDocument);
      expect(DocumentType.fromMime('image/jpeg'), DocumentType.photo);
      expect(DocumentType.fromMime('image/png'), DocumentType.photo);
    });

    test('a mime this build does not know is unnamed, not guessed', () {
      // A wrong type on a legal document is worse than no type, so an unfamiliar mime —
      // the bucket rules having changed underneath this build — shows nothing at all.
      expect(DocumentType.fromMime('application/zip'), isNull);
      expect(DocumentType.fromMime('application/msword'), isNull);
    });

    test('an absent or empty mime is unknown', () {
      // The case that matters in the field: a server deployed before this change reports no
      // mime, and the card must fall back to what it always showed.
      expect(DocumentType.fromMime(null), isNull);
      expect(DocumentType.fromMime(''), isNull);
      expect(DocumentType.fromMime('   '), isNull);
    });

    test('casing and padding from a header are tolerated', () {
      expect(DocumentType.fromMime(' Application/PDF '), DocumentType.pdf);
      expect(DocumentType.fromMime('IMAGE/JPEG'), DocumentType.photo);
    });
  });

  group('WN222-T02 — the upload carries the stored type back', () {
    late Directory dir;
    late File document;

    setUp(() async {
      dir = await Directory.systemTemp.createTemp('wn222');
      document = File('${dir.path}/deed.docx')..writeAsStringSync('PK body');
    });

    tearDown(() => dir.delete(recursive: true));

    void noProgress(int sent, int total) {}

    test('a converted Word document comes back as a PDF', () async {
      // The whole point: what was sent was a `.docx`, what was stored is a PDF, and only
      // the reply can say so.
      final _Adapter a = _Adapter(
        body: '{"fileObjectId":"file-1","mimeType":"application/pdf"}',
      );
      final UploadReceipt receipt = await HttpDocumentUploader(
        shellLike(a),
      ).send(document.path, mimeType: docxMime, onProgress: noProgress);

      expect(receipt.fileObjectId, 'file-1');
      expect(receipt.mimeType, 'application/pdf');
      expect(DocumentType.fromMime(receipt.mimeType), DocumentType.pdf);
    });

    test(
      'an unconverted Word document says so, rather than claiming PDF',
      () async {
        // `asPdfIfWord` stores the original when no converter is configured or the converter
        // fails. That is deliberate and not fatal — but it must not read as a conversion.
        final _Adapter a = _Adapter(
          body: '{"fileObjectId":"file-1","mimeType":"$docxMime"}',
        );
        final UploadReceipt receipt = await HttpDocumentUploader(
          shellLike(a),
        ).send(document.path, mimeType: docxMime, onProgress: noProgress);

        expect(
          DocumentType.fromMime(receipt.mimeType),
          DocumentType.wordDocument,
        );
      },
    );

    test('a reply with no mime still completes the upload', () async {
      // An older server. The id is what the request needs; the type is what the card would
      // like. Missing one must never fail the other.
      final _Adapter a = _Adapter(body: '{"fileObjectId":"file-1"}');
      final UploadReceipt receipt = await HttpDocumentUploader(
        shellLike(a),
      ).send(document.path, mimeType: docxMime, onProgress: noProgress);

      expect(receipt.fileObjectId, 'file-1');
      expect(receipt.mimeType, isNull);
    });

    test('the queue records the sent type the moment a file is queued', () async {
      // Not only on completion: a queue that learned the type from the reply had nothing to
      // show for every state before it.
      final UploadManager manager = UploadManager(
        uploader: const _SilentUploader(),
        connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      );
      addTearDown(manager.dispose);

      await manager.enqueue(
        const UploadTask(
          id: 'doc-1',
          displayName: 'Deed of Sale.pdf',
          totalBytes: 8,
        ),
        path: document.path,
        mimeType: 'application/pdf',
      );

      expect(manager.taskOf('doc-1')!.sentMimeType, 'application/pdf');
      expect(manager.taskOf('doc-1')!.documentType, DocumentType.pdf);
    });

    test('the queue records the stored type on the finished task', () async {
      final UploadManager manager = UploadManager(
        uploader: const _PdfUploader(),
        connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      );
      addTearDown(manager.dispose);

      await manager.enqueue(
        const UploadTask(
          id: 'doc-1',
          displayName: 'Deed of Sale.docx',
          totalBytes: 8,
        ),
        path: document.path,
        mimeType: docxMime,
      );

      final UploadTask done = manager.taskOf('doc-1')!;
      expect(done.state, UploadState.completed);
      expect(done.storedMimeType, 'application/pdf');
      expect(done.documentType, DocumentType.pdf);
    });
  });

  group('WN222-T03 — the card names the stored document', () {
    Widget card(UploadTask task) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(body: UploadProgressCard(task: task, onRetry: null)),
    );

    UploadTask sent({String? mime}) => UploadTask(
      id: 'doc-1',
      displayName: 'Deed of Sale.docx',
      totalBytes: 1024,
      sentBytes: 1024,
      state: UploadState.completed,
      storedMimeType: mime,
    );

    testWidgets('a converted document reads PDF next to Sent', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(card(sent(mime: 'application/pdf')));
      await tester.pump();

      expect(find.text('Sent'), findsOneWidget);
      expect(find.text('PDF'), findsOneWidget);
    });

    testWidgets('a document stored as Word says Word document', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(card(sent(mime: docxMime)));
      await tester.pump();
      expect(find.text('Word document'), findsOneWidget);
    });

    testWidgets('a photographed page reads Photo', (WidgetTester tester) async {
      await tester.pumpWidget(card(sent(mime: 'image/jpeg')));
      await tester.pump();
      expect(find.text('Photo'), findsOneWidget);
    });

    testWidgets('no type is shown when neither type is known', (
      WidgetTester tester,
    ) async {
      // Nothing stored and nothing sent — a task that knew neither.
      await tester.pumpWidget(card(sent()));
      await tester.pump();

      expect(find.text('Sent'), findsOneWidget);
      expect(find.text('PDF'), findsNothing);
      expect(find.text('Word document'), findsNothing);
    });

    testWidgets('the sent type is shown when the server reported none', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        card(
          const UploadTask(
            id: 'doc-1',
            displayName: 'Deed of Sale.pdf',
            totalBytes: 1024,
            sentBytes: 1024,
            state: UploadState.completed,
            sentMimeType: 'application/pdf',
          ),
        ),
      );
      await tester.pump();
      expect(find.text('PDF'), findsOneWidget);
    });

    testWidgets('the stored type wins over the sent one', (
      WidgetTester tester,
    ) async {
      // The conversion case: a Word document was sent, a PDF was stored, and the PDF is
      // what the notary will open.
      await tester.pumpWidget(
        card(
          const UploadTask(
            id: 'doc-1',
            displayName: 'Deed of Sale.docx',
            totalBytes: 1024,
            sentBytes: 1024,
            state: UploadState.completed,
            storedMimeType: 'application/pdf',
            sentMimeType: docxMime,
          ),
        ),
      );
      await tester.pump();

      expect(find.text('PDF'), findsOneWidget);
      expect(find.text('Word document'), findsNothing);
    });

    testWidgets('a converted photo reads PDF, not Photo', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        card(
          const UploadTask(
            id: 'doc-1',
            displayName: 'page-1.jpg',
            totalBytes: 1024,
            sentBytes: 1024,
            state: UploadState.completed,
            storedMimeType: 'application/pdf',
            sentMimeType: 'image/jpeg',
          ),
        ),
      );
      await tester.pump();

      expect(find.text('PDF'), findsOneWidget);
      expect(find.text('Photo'), findsNothing);
    });

    testWidgets('an upload still running names no type yet', (
      WidgetTester tester,
    ) async {
      // There is no stored file to name until the upload completes, and the type that was
      // *sent* is exactly the one that would be wrong for a converted document.
      await tester.pumpWidget(
        card(
          const UploadTask(
            id: 'doc-1',
            displayName: 'page-1.jpg',
            totalBytes: 1024,
            sentBytes: 512,
            state: UploadState.uploading,
            sentMimeType: 'image/jpeg',
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Photo'), findsNothing);
      expect(find.text('Word document'), findsNothing);
      expect(find.text('PDF'), findsNothing);
    });
  });

  group('WN222-T04 — the request wizard names the document it holds', () {
    // The screen the user was looking at. `_withoutExtension` strips the picked extension
    // from the title on purpose (`WN-178`) — a `.docx` becomes a PDF server-side, so
    // "Test.docx" would name a file that no longer exists. Correct, and it left this card
    // showing the bare word "Test" and nothing else.
    DocumentIntake intakeWith(DocumentUploader uploader) => DocumentIntake(
      picker: const _CancellingPicker(),
      uploads: UploadManager(
        uploader: uploader,
        connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      ),
      constraints: const UploadConstraints.undecided(),
    );

    ChosenDocument chosen({
      String path = '/tmp/deed.docx',
      String mime = docxMime,
    }) => ChosenDocument(
      path: path,
      mimeType: mime,
      sizeBytes: 1024,
      displayName: path.split('/').last,
    );

    test('the intake reports the type the server stored', () async {
      final IntakeOutcome outcome = await intakeWith(
        const _PdfUploader(),
      ).take(<ChosenDocument>[chosen()]);

      final IntakeCompleted done = outcome as IntakeCompleted;
      expect(done.title, 'deed', reason: 'the extension is still not claimed');
      expect(done.storedMimeType, 'application/pdf');
    });

    test(
      'pages stored as different non-image types report no single type',
      () async {
        // A capture that produced two formats has no one answer, and naming either would be
        // wrong about half the pages.
        final IntakeOutcome outcome =
            await intakeWith(
              const _AlternatingUploader(),
            ).take(<ChosenDocument>[
              chosen(path: '/tmp/p1.docx', mime: docxMime),
              chosen(path: '/tmp/p2.docx', mime: docxMime),
            ]);

        expect((outcome as IntakeCompleted).storedMimeType, isNull);
      },
    );

    test(
      'captured images are named as stored PDFs even with an image reply',
      () async {
        // The step-2 request card is after upload. A captured JPEG may be echoed by an older
        // or stale upload reply, but the merged backend stores photographed pages as PDFs.
        final IntakeOutcome outcome =
            await intakeWith(
              const _AlternatingUploader(),
            ).take(<ChosenDocument>[
              chosen(path: '/tmp/p1.jpg', mime: 'image/jpeg'),
              chosen(path: '/tmp/p2.jpg', mime: 'image/jpeg'),
            ]);

        expect((outcome as IntakeCompleted).storedMimeType, 'application/pdf');
      },
    );

    test('a server that reports no type falls back to what was sent', () async {
      // The case that made this invisible in the running app: the type line depended on a
      // reply the deployed backend does not send yet, so it never appeared at all. The sent
      // type is known before the upload starts and needs nobody's permission.
      final IntakeOutcome outcome = await intakeWith(const _SilentUploader())
          .take(<ChosenDocument>[
            chosen(path: '/tmp/deed.pdf', mime: 'application/pdf'),
          ]);

      expect((outcome as IntakeCompleted).storedMimeType, 'application/pdf');
    });

    test('the draft keeps the type across a save and restore', () {
      // SF-25: the draft is persisted at every change, so a field the wizard draws must
      // survive the round trip or the card empties itself on the way back.
      const RequestDraft draft = RequestDraft(
        documents: <RequestDocument>[
          RequestDocument(
            fileObjectIds: <String>['doc-1'],
            title: 'Test',
            mimeType: 'application/pdf',
          ),
        ],
      );
      final RequestDraft restored = RequestDraft.fromDraftValues(
        draft.toDraftValues(),
      );
      expect(restored.documentMimeType, 'application/pdf');
    });

    testWidgets('the document card shows the stored type under the name', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        _wizard(
          const RequestDraft(
            documents: <RequestDocument>[
              RequestDocument(
                fileObjectIds: <String>['doc-1'],
                title: 'Test',
                mimeType: 'application/pdf',
              ),
            ],
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Test'), findsOneWidget);
      expect(find.text('PDF'), findsOneWidget);
    });

    testWidgets('an unconverted Word document is named as one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        _wizard(
          const RequestDraft(
            documents: <RequestDocument>[
              RequestDocument(
                fileObjectIds: <String>['doc-1'],
                title: 'Test',
                mimeType: docxMime,
              ),
            ],
          ),
        ),
      );
      await tester.pump();
      expect(find.text('Word document'), findsOneWidget);
    });

    testWidgets('a draft with no stored type shows the name alone', (
      WidgetTester tester,
    ) async {
      // A draft written before the type existed, or a server that does not report one.
      await tester.pumpWidget(
        _wizard(
          const RequestDraft(
            documents: <RequestDocument>[
              RequestDocument(fileObjectIds: <String>['doc-1'], title: 'Test'),
            ],
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Test'), findsOneWidget);
      expect(find.text('PDF'), findsNothing);
      expect(find.text('Word document'), findsNothing);
    });
  });
}

Widget _wizard(RequestDraft draft) => MaterialApp(
  theme: AppTheme.light(),
  locale: AppLocale.english,
  localizationsDelegates: AppL10n.localizationsDelegates,
  supportedLocales: AppLocale.supported,
  home: AnalyticsScope(
    service: AnalyticsService(
      sink: RecordingAnalyticsSink(),
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    ),
    child: Scaffold(
      body: RequestWizardScreen(
        step: RequestStep.document,
        draft: draft,
        onBack: () {},
        onDraftChanged: (RequestDraft _) {},
        onAdvance: () {},
      ),
    ),
  ),
);

/// Never opens anything: these tests hand the intake its files directly.
class _CancellingPicker implements DocumentPicker {
  const _CancellingPicker();

  @override
  Future<DocumentChoice> choose(DocumentSource source) async =>
      const DocumentChoiceCancelled();
}

/// Reports no type at all, as a server deployed before `WN-222` does.
class _SilentUploader implements DocumentUploader {
  const _SilentUploader();

  @override
  bool get supportsResume => true;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async {
    onProgress(1024, 1024);
    return const UploadReceipt(fileObjectId: 'file-1');
  }
}

/// Stores one page as a PDF and the next as a JPEG.
class _AlternatingUploader implements DocumentUploader {
  const _AlternatingUploader();

  @override
  bool get supportsResume => true;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async {
    onProgress(1024, 1024);
    return UploadReceipt(
      fileObjectId: 'file-$path',
      // Keyed on the page, not on its extension. The non-image case sends `p1.docx` and
      // `p2.docx`, so `endsWith('p1.jpg')` answered `image/jpeg` for *both* pages — one
      // type, where the test exists to prove two produce none.
      mimeType: path.contains('p1.') ? 'application/pdf' : 'image/jpeg',
    );
  }
}

/// Answers every send with a PDF, as a converting server does.
class _PdfUploader implements DocumentUploader {
  const _PdfUploader();

  @override
  bool get supportsResume => true;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async {
    onProgress(8, 8);
    return const UploadReceipt(
      fileObjectId: 'file-1',
      mimeType: 'application/pdf',
    );
  }
}

class _Adapter implements HttpClientAdapter {
  _Adapter({required this.body});
  final String body;
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    return ResponseBody.fromString(
      body,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

Dio shellLike(HttpClientAdapter a) {
  final Dio dio = Dio()..httpClientAdapter = a;
  dio.interceptors.add(
    ShellInterceptor(
      policy: const NetworkPolicy(),
      connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      client: dio,
      sleep: (Duration _) async {},
    ),
  );
  return dio;
}
