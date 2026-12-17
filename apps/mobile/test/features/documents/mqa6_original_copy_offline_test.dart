import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/documents/data/device_downloads.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/services/api/api_client.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// MQA-6 F3 (PAL-181), 2026-10-28: a session that ended with no sealed copy saves the
/// original file. Offline, Read refused it ("Try again once you're back online") under a
/// page that had just said "read it here any time, even without a connection". It now
/// opens, and says it is not the notarized copy.
///
/// Kept apart from the F1 file: two tests that open the PDF viewer in one file outlive
/// the test platform's PDF engine, which fails to load in a worker after the first ends.
///
/// The F1 note this harness came from:
///
/// Found on the iPhone pass: after Download the page said "Already saved. You can read it
/// here any time, even without a connection", but the saved state lived only in the
/// screen and every read fetched the sealed PDF again, so offline it could not open.
void main() {
  late Directory temp;

  setUp(() {
    temp = Directory.systemTemp.createTempSync('saved-offline');
    PathProviderPlatform.instance = _Paths(temp.path);
  });
  tearDown(() => temp.deleteSync(recursive: true));

  const DocumentSummary row = DocumentSummary(
    id: 'apt-1',
    title: 'Deed of Sale',
    status: PlainStatus.sessionEndedUnnotarized,
    kind: DocumentRowKind.appointment,
  );

  testWidgets('MQA6-T02: a saved original opens offline, labelled as not the '
      'notarized copy', (WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(402, 1400));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    final _Network network = _Network();
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    Future<void> waitFor(Finder finder) async {
      for (int i = 0; i < 80 && finder.evaluate().isEmpty; i++) {
        await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 25)),
        );
        await tester.pump(const Duration(milliseconds: 25));
      }
      expect(finder, findsWidgets);
    }

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          documentListControllerProvider.overrideWith(() => _FixedList(row)),
          documentCacheStorageProvider.overrideWithValue(InMemorySecureStore()),
          ienSigningReaderProvider.overrideWithValue(_OneDocument(network)),
          ienSigningClientProvider.overrideWithValue(
            _Signing(network, sealed: false),
          ),
          dioProvider.overrideWithValue(network.dio),
          deviceDownloadsProvider.overrideWithValue(_Downloads()),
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

    // Online: open the document and download it.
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
    final Finder download = find.text(l10n.delDownload);
    await tester.ensureVisible(download);
    await tester.pumpAndSettle();
    await tester.tap(download);
    await waitFor(find.text(l10n.docPreviewDownloaded));

    // Offline from here: every request fails.
    network.offline = true;

    tester.state<NavigatorState>(find.byType(Navigator).last).pop();
    await tester.pumpAndSettle();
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

    // The page knows on arrival, rather than offering Download again.
    await waitFor(find.text(l10n.docPreviewDownloaded));
    expect(find.text(l10n.delDownload), findsNothing);

    // And Read opens the saved file without a request. Counted from here: opening the
    // page may still ask for the password, and fail.
    final Finder read = find.byKey(const Key('document-preview-view-action'));
    await tester.ensureVisible(read);
    await tester.pumpAndSettle();
    final int callsBefore = network.calls;
    await tester.tap(read);
    await waitFor(find.byType(NotarizedPdfViewerScreen));
    expect(
      network.calls,
      greaterThan(callsBefore),
      reason: 'an original is asked for first, in case it was notarized since',
    );
    expect(find.text(l10n.delViewerOriginalNotice), findsOneWidget);
  });
}

/// Counts every request, and fails them all once [offline] is set.
class _Network {
  bool offline = false;
  int calls = 0;

  void call() {
    calls++;
    if (offline) {
      throw DioException.connectionError(
        requestOptions: RequestOptions(path: '/'),
        reason: 'offline',
      );
    }
  }

  late final Dio dio = Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (RequestOptions o, RequestInterceptorHandler h) {
          calls++;
          if (offline) {
            h.reject(
              DioException.connectionError(
                requestOptions: o,
                reason: 'offline',
              ),
            );
            return;
          }
          h.resolve(
            Response<List<int>>(
              requestOptions: o,
              data: <int>[0x25, 0x50, 0x44, 0x46],
            ),
          );
        },
      ),
    );
}

class _FixedList extends DocumentListController {
  _FixedList(this.row);
  final DocumentSummary row;

  @override
  Future<DocumentList> build() async =>
      DocumentList(documents: <DocumentSummary>[row], isStale: false);
}

class _OneDocument implements IenSigningReader {
  _OneDocument(this.network);
  final _Network network;

  @override
  Future<AppointmentSigning> read(String appointmentId) async {
    network.call();
    return const AppointmentSigning(
      isActive: false,
      notarisationType: 'ien',
      sessionMode: 'remote',
      documents: <SigningDocument>[
        SigningDocument(fileObjectId: 'doc-1', name: 'Deed of Sale'),
      ],
    );
  }
}

class _Signing implements IenSigningClient {
  _Signing(this.network, {this.sealed = true});
  final _Network network;

  /// Whether the server has the sealed PDF yet. False is a session that ended without one.
  final bool sealed;

  @override
  Future<MeetingDocumentSigners> signers({
    required String meetingId,
    required String documentId,
    bool awaitProviderSync = false,
  }) async {
    network.call();
    return MeetingDocumentSigners(
      signers: const <Never>[],
      signedCount: 1,
      totalCount: 1,
      completed: true,
      declined: false,
      notarizedPdfReady: sealed,
    );
  }

  @override
  Future<List<int>> notarizedPdf({
    required String meetingId,
    required String documentId,
  }) async {
    network.call();
    return <int>[0x25, 0x50, 0x44, 0x46];
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Downloads implements DeviceDownloads {
  @override
  Future<String?> publish({
    required String fileName,
    required List<int> bytes,
  }) async => 'content://downloads/1';
}

class _Paths extends PathProviderPlatform {
  _Paths(this.root);
  final String root;

  @override
  Future<String?> getApplicationDocumentsPath() async => root;

  @override
  Future<String?> getTemporaryPath() async => root;
}
