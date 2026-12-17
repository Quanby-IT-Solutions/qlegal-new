import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/device_downloads.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/services/api/api_client.dart';

/// Download leaves a real file, in the folder the phone can browse.
///
/// Reported twice — "i downloaded it says saved to the phone but i dont see it on the
/// downloads folder", then "i dont see the downloaded file on my phone". The write was
/// always happening; what was missing was anywhere to see it. On iOS an app's container
/// is invisible until `UIFileSharingEnabled` is declared, so the file sat in a folder
/// nothing could open.
///
/// Android has no such flag, so the same bytes are published a second time into the
/// system Downloads folder through `MediaStore`.
///
/// Three halves, then, and these are the two a Dart test can hold: the bytes land on disk
/// under `Documents/`, which is what the Files app lists, and the device is offered the
/// same bytes under the document's own name. The plist is asserted in
/// `ios_download_is_visible_test.dart` and the `MediaStore` write lives in Kotlin.
void main() {
  late Directory temp;

  setUp(() {
    temp = Directory.systemTemp.createTempSync('download-lands');
    PathProviderPlatform.instance = _Paths(temp.path);
  });
  tearDown(() => temp.deleteSync(recursive: true));

  const DocumentSummary row = DocumentSummary(
    id: 'apt-1',
    title: 'Deed of Sale',
    status: PlainStatus.notarized,
    kind: DocumentRowKind.appointment,
  );

  testWidgets('pressing Download writes the file where it can be found', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(402, 1400));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    final _Downloads downloads = _Downloads();
    final Dio dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (RequestOptions o, RequestInterceptorHandler h) =>
              h.resolve(
                Response<List<int>>(
                  requestOptions: o,
                  data: <int>[0x25, 0x50, 0x44, 0x46],
                ),
              ),
        ),
      );

    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          documentListControllerProvider.overrideWith(() => _FixedList(row)),
          ienSigningReaderProvider.overrideWithValue(_OneDocument()),
          ienSigningClientProvider.overrideWithValue(_Signing()),
          dioProvider.overrideWithValue(dio),
          deviceDownloadsProvider.overrideWithValue(downloads),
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

    // Real disk I/O, which the test clock does not advance — and no `pumpAndSettle`,
    // because a control with a progress indicator never settles. Waits for the control
    // to say it is done, which is the end of the download rather than a guess at how
    // long one takes.
    final Directory browsable = Directory('${temp.path}/Notarized documents');
    bool finished = false;
    for (int i = 0; i < 80 && !finished; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 25)),
      );
      await tester.pump(const Duration(milliseconds: 25));
      finished = find.text(l10n.docPreviewDownloaded).evaluate().isNotEmpty;
    }
    expect(finished, isTrue, reason: 'the download never finished');

    expect(
      browsable.existsSync(),
      isTrue,
      reason:
          'the folder the Files app lists is the app\'s own Documents directory — a '
          'download anywhere else is one the user cannot reach',
    );
    final List<FileSystemEntity> saved = browsable.listSync();
    expect(saved, hasLength(1));
    // Named for the document, not its id (SHIP-1): this is the name Files shows.
    expect(saved.single.path, endsWith('/Deed of Sale (notarized).pdf'));
    expect(
      File(saved.single.path).lengthSync(),
      greaterThan(0),
      reason: 'a named empty file is not a saved document',
    );

    // And the phone's own Downloads folder is offered the same bytes, named for the
    // document rather than for its id — the name the user will see in the list.
    expect(
      downloads.published,
      hasLength(1),
      reason:
          'on Android the app folder is private, so this is the only reachable copy',
    );
    expect(downloads.published.single.fileName, 'Deed of Sale (notarized).pdf');
    expect(downloads.published.single.bytes, isNotEmpty);
  });
}

class _FixedList extends DocumentListController {
  _FixedList(this.row);
  final DocumentSummary row;

  @override
  Future<DocumentList> build() async =>
      DocumentList(documents: <DocumentSummary>[row], isStale: false);
}

class _OneDocument implements IenSigningReader {
  @override
  Future<AppointmentSigning> read(String appointmentId) async =>
      const AppointmentSigning(
        isActive: false,
        notarisationType: 'ien',
        sessionMode: 'remote',
        documents: <SigningDocument>[
          SigningDocument(fileObjectId: 'doc-1', name: 'Deed of Sale'),
        ],
      );
}

class _Signing implements IenSigningClient {
  @override
  Future<MeetingDocumentSigners> signers({
    required String meetingId,
    required String documentId,
    bool awaitProviderSync = false,
  }) async => const MeetingDocumentSigners(
    signers: <Never>[],
    signedCount: 1,
    totalCount: 1,
    completed: true,
    declined: false,
    notarizedPdfReady: true,
  );

  @override
  Future<List<int>> notarizedPdf({
    required String meetingId,
    required String documentId,
  }) async => <int>[0x25, 0x50, 0x44, 0x46];

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// Stands in for the platform channel the Android host answers.
class _Downloads implements DeviceDownloads {
  final List<({String fileName, List<int> bytes})> published =
      <({String fileName, List<int> bytes})>[];

  @override
  Future<String?> publish({
    required String fileName,
    required List<int> bytes,
  }) async {
    published.add((fileName: fileName, bytes: bytes));
    return 'content://downloads/1';
  }
}

class _Paths extends PathProviderPlatform {
  _Paths(this.root);
  final String root;

  @override
  Future<String?> getApplicationDocumentsPath() async => root;

  @override
  Future<String?> getTemporaryPath() async => root;
}
