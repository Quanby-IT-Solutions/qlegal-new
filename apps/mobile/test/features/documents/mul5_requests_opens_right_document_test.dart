import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/features/delivery/presentation/screens/certified_copy_route.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/services/api/api_client.dart';

/// `MUL-5` — the Requests list opens the document that was chosen, not the first one.
///
/// After MUL-1 a signer can sign every document in a session, and the Requests row still
/// opened `AppointmentSigning.documentFileId`, "Document 1". These drive the row the way a
/// client does: tap, choose, download, and read which file the app asked the server for.
void main() {
  late Directory temp;
  late _Signing signing;
  late _Clipboard clipboard;
  late List<String> plainFetches;

  setUp(() {
    temp = Directory.systemTemp.createTempSync('mul5');
    PathProviderPlatform.instance = _Paths(temp.path);
    signing = _Signing();
    clipboard = _Clipboard();
    plainFetches = <String>[];
  });
  tearDown(() => temp.deleteSync(recursive: true));

  const DocumentSummary row = DocumentSummary(
    id: 'apt-1',
    title: 'Deed of Sale',
    status: PlainStatus.notarized,
    kind: DocumentRowKind.appointment,
  );

  Future<void> pumpList(
    WidgetTester tester,
    List<SigningDocument> documents,
  ) async {
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final Dio dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (RequestOptions o, RequestInterceptorHandler h) {
            plainFetches.add(o.path);
            h.resolve(
              Response<List<int>>(
                requestOptions: o,
                data: <int>[0x25, 0x50, 0x44, 0x46],
              ),
            );
          },
        ),
      );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          documentListControllerProvider.overrideWith(() => _FixedList(row)),
          ienSigningReaderProvider.overrideWithValue(_Reader(documents)),
          ienSigningClientProvider.overrideWithValue(signing),
          clipboardWriterProvider.overrideWithValue(clipboard),
          signedDocumentsProvider.overrideWith(_NoSignedRows.new),
          dioProvider.overrideWithValue(dio),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(body: DocumentListRoute(onGetHelp: () {})),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  /// Taps Download and lets it finish: the file write is real disk I/O, which the test
  /// clock does not advance, and the password is copied only after it.
  Future<void> download(WidgetTester tester, AppL10n l10n) async {
    final Finder action = find.text(l10n.delDownload);
    await tester.ensureVisible(action);
    await tester.tap(action);
    // Until the control reads "Saved to this phone": the end of the download, not a
    // guess at how long it takes.
    for (int i = 0; i < 40; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 25)),
      );
      // The test clock too: Dio queues its request on a timer.
      await tester.pump(const Duration(milliseconds: 25));
      if (find.text(l10n.docPreviewDownloaded).evaluate().isNotEmpty) return;
    }
    fail('the download never finished');
  }

  const List<SigningDocument> two = <SigningDocument>[
    SigningDocument(fileObjectId: 'doc-1', name: 'Deed of Sale'),
    SigningDocument(fileObjectId: 'doc-2', name: 'Affidavit of Loss'),
  ];

  testWidgets(
    'MUL5-T01 — a two-document row offers both, and the one chosen is '
    'the one fetched, sealed, with its own password',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      signing.sealed = <String>{'doc-1', 'doc-2'};
      signing.passwords = <String, String>{
        'doc-1': 'pw-one',
        'doc-2': 'pw-two',
      };
      await pumpList(tester, two);

      if (find
          .byKey(const Key('requests-history-button'))
          .evaluate()
          .isNotEmpty) {
        // Requests History: finished requests are listed on the History page.
        await tester.tap(find.byKey(const Key('requests-history-button')));
        await tester.pumpAndSettle();
      }
      await tester.tap(find.text('Deed of Sale').first);
      await tester.pumpAndSettle();
      expect(find.text(l10n.docAppointmentDocumentsTitle(2)), findsOneWidget);
      expect(find.text('Deed of Sale'), findsWidgets);
      expect(find.text('Affidavit of Loss'), findsOneWidget);

      await tester.tap(find.text('Affidavit of Loss'));
      await tester.pumpAndSettle();
      // The preview is the chosen document's.
      expect(find.text('Affidavit of Loss'), findsWidgets);

      await download(tester, l10n);
      expect(signing.rosterReads, <String>['doc-2']);
      expect(signing.sealedReads, <String>['doc-2']);
      expect(clipboard.copied, contains('pw-two'));
      expect(clipboard.copied, isNot(contains('pw-one')));
    },
  );

  testWidgets('MUL5-T02 — a sealed and an unsealed document on one appointment '
      'each open their own file', (WidgetTester tester) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    // Document 1 is sealed; document 2 is not yet. The client asks for document 2.
    signing.sealed = <String>{'doc-1'};
    await pumpList(tester, two);

    if (find
        .byKey(const Key('requests-history-button'))
        .evaluate()
        .isNotEmpty) {
      // Requests History: finished requests are listed on the History page.
      await tester.tap(find.byKey(const Key('requests-history-button')));
      await tester.pumpAndSettle();
    }
    await tester.tap(find.text('Deed of Sale').first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Affidavit of Loss'));
    await tester.pumpAndSettle();
    await download(tester, l10n);

    // Its own original, never document 1's seal.
    expect(signing.rosterReads, <String>['doc-2']);
    expect(signing.sealedReads, isEmpty);
    expect(plainFetches.where((String p) => p.contains('doc-2')), isNotEmpty);
    expect(plainFetches.where((String p) => p.contains('doc-1')), isEmpty);
  });

  testWidgets('MUL5-T03 — a one-document row opens its preview directly, '
      'as before', (WidgetTester tester) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    signing.sealed = <String>{'doc-1'};
    await pumpList(tester, const <SigningDocument>[
      SigningDocument(fileObjectId: 'doc-1', name: 'Deed of Sale'),
    ]);

    if (find
        .byKey(const Key('requests-history-button'))
        .evaluate()
        .isNotEmpty) {
      // Requests History: finished requests are listed on the History page.
      await tester.tap(find.byKey(const Key('requests-history-button')));
      await tester.pumpAndSettle();
    }
    await tester.tap(find.text('Deed of Sale').first);
    await tester.pumpAndSettle();
    expect(find.text(l10n.docAppointmentDocumentsTitle(1)), findsNothing);
    expect(find.text(l10n.delDownload), findsOneWidget);
    await download(tester, l10n);
    expect(signing.sealedReads, <String>['doc-1']);
  });

  testWidgets('MQA13-W1 — Read here opens the sealed copy without putting its '
      'password on the clipboard', (WidgetTester tester) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    signing.sealed = <String>{'doc-1'};
    signing.passwords = <String, String>{'doc-1': 'pw-one'};
    await pumpList(tester, const <SigningDocument>[
      SigningDocument(fileObjectId: 'doc-1', name: 'Deed of Sale'),
    ]);
    if (find
        .byKey(const Key('requests-history-button'))
        .evaluate()
        .isNotEmpty) {
      // Requests History: finished requests are listed on the History page.
      await tester.tap(find.byKey(const Key('requests-history-button')));
      await tester.pumpAndSettle();
    }
    await tester.tap(find.text('Deed of Sale').first);
    await tester.pumpAndSettle();

    // The in-app viewer is handed the password and never asks for it, so nothing goes
    // to the system clipboard (iOS shares it with other apps and the owner's other
    // devices). Download still copies it: MUL5-T01.
    final Finder read = find.text(l10n.delView);
    await tester.ensureVisible(read);
    await tester.tap(read);
    final Finder viewer = find.byType(NotarizedPdfViewerScreen);
    for (int i = 0; i < 80 && viewer.evaluate().isEmpty; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 25)),
      );
      await tester.pump(const Duration(milliseconds: 25));
    }
    expect(viewer, findsOneWidget);
    expect(signing.sealedReads, <String>['doc-1']);
    expect(clipboard.copied, isEmpty);
  });
}

class _FixedList extends DocumentListController {
  _FixedList(this.row);
  final DocumentSummary row;

  @override
  Future<DocumentList> build() async =>
      DocumentList(documents: <DocumentSummary>[row], isStale: false);
}

class _Reader implements IenSigningReader {
  _Reader(this.documents);
  final List<SigningDocument> documents;

  @override
  Future<AppointmentSigning> read(String appointmentId) async =>
      AppointmentSigning(
        isActive: false,
        notarisationType: 'ien',
        sessionMode: 'remote',
        documents: documents,
      );
}

class _Signing implements IenSigningClient {
  Set<String> sealed = <String>{};
  Map<String, String> passwords = <String, String>{};
  final List<String> rosterReads = <String>[];
  final List<String> sealedReads = <String>[];

  @override
  Future<MeetingDocumentSigners> signers({
    required String meetingId,
    required String documentId,
    bool awaitProviderSync = false,
  }) async {
    rosterReads.add(documentId);
    return MeetingDocumentSigners(
      signers: const <Never>[],
      signedCount: 1,
      totalCount: 1,
      completed: true,
      declined: false,
      notarizedPdfReady: sealed.contains(documentId),
      documentPassword: passwords[documentId],
    );
  }

  @override
  Future<List<int>> notarizedPdf({
    required String meetingId,
    required String documentId,
  }) async {
    sealedReads.add(documentId);
    return <int>[0x25, 0x50, 0x44, 0x46];
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Clipboard implements ClipboardWriter {
  final List<String> copied = <String>[];
  @override
  Future<void> copy(String text) async => copied.add(text);
}

class _Paths extends PathProviderPlatform {
  _Paths(this.root);
  final String root;
  @override
  Future<String?> getApplicationDocumentsPath() async => root;
  @override
  Future<String?> getTemporaryPath() async => root;
  @override
  Future<String?> getApplicationSupportPath() async => root;
}

class _NoSignedRows extends SignedDocuments {
  @override
  Future<List<SignedDocumentRecord>> build() async =>
      const <SignedDocumentRecord>[];
}
