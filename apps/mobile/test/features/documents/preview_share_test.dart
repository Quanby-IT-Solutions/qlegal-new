import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/services/api/api_client.dart';

/// A saved document can be got off the phone.
///
/// Reported twice: "i downloaded it says saved to the phone but i dont see it" and then
/// "i dont see the downloaded file on my phone". Both were true. Download writes where
/// only this app can read — deliberately, because a notarised instrument readable by
/// every app on the device is not something to leave lying about — and the preview had
/// no control that could hand it over. So the file really was unreachable.
///
/// Share is the way out, and the destination is the user's to pick: on iOS the sheet
/// offers Save to Files, which is the folder they went looking in.
void main() {
  late Directory temp;

  setUp(() {
    temp = Directory.systemTemp.createTempSync('preview-share');
    PathProviderPlatform.instance = _Paths(temp.path);
  });
  tearDown(() => temp.deleteSync(recursive: true));

  const DocumentSummary row = DocumentSummary(
    id: 'apt-1',
    title: 'Deed of Sale',
    status: PlainStatus.notarized,
    kind: DocumentRowKind.appointment,
  );

  testWidgets('Share hands the saved file to the OS sheet', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(402, 1400));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    final _Sheet sheet = _Sheet();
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
          shareSheetProvider.overrideWithValue(sheet),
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

    await tester.tap(find.text('Deed of Sale').first);
    await tester.pumpAndSettle();

    final Finder share = find.byKey(const Key('document-preview-share-action'));
    expect(
      share,
      findsOneWidget,
      reason: 'without this the saved copy cannot be reached at all',
    );

    await tester.ensureVisible(share);
    await tester.pumpAndSettle();
    await tester.tap(share);
    // Real disk I/O: the file is written before the sheet is offered it.
    for (int i = 0; i < 40 && sheet.shared.isEmpty; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 25)),
      );
      await tester.pump(const Duration(milliseconds: 25));
    }

    expect(sheet.shared, hasLength(1), reason: 'one press, one share sheet');
    expect(
      sheet.shared.single.path,
      endsWith('.pdf'),
      reason: 'the sheet is handed the written file, not a URL or an id',
    );
    expect(File(sheet.shared.single.path).existsSync(), isTrue);
    expect(sheet.shared.single.title, 'Deed of Sale');
    expect(l10n.delShare, 'Share');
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

/// Answers the two reads the fetch makes: the roster, and the sealed bytes.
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

class _Sheet implements ShareSheet {
  final List<({String path, String title})> shared =
      <({String path, String title})>[];

  @override
  Future<bool> shareFile(String path, {required String title}) async {
    shared.add((path: path, title: title));
    return true;
  }

  @override
  Future<bool> shareText(String text) async => true;
}

class _Paths extends PathProviderPlatform {
  _Paths(this.root);
  final String root;

  @override
  Future<String?> getApplicationDocumentsPath() async => root;

  @override
  Future<String?> getTemporaryPath() async => root;
}
