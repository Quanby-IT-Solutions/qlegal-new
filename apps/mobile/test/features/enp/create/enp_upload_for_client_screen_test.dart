import 'dart:io';
import 'dart:typed_data';

import 'package:image_picker/image_picker.dart';
import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/create/enp_upload_for_client_api.dart';
import 'package:mobile/features/enp/presentation/create/enp_upload_for_client_screen.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

class _FakeApi extends EnpUploadForClientApi {
  _FakeApi() : super(Dio());

  final List<String> queries = <String>[];
  final List<({String clientId, String name})> uploads =
      <({String clientId, String name})>[];
  Map<String, dynamic>? sent;

  @override
  Future<List<EnpClientOption>> clients(String query) async {
    queries.add(query);
    return const <EnpClientOption>[
      EnpClientOption(id: 'c-1', name: 'Juan Dela Cruz', email: 'juan@x.ph'),
      EnpClientOption(id: 'c-2', name: 'Ana Reyes', email: 'ana@x.ph'),
    ];
  }

  @override
  Future<UploadedClientFile> uploadFile({
    required String path,
    required String name,
    required String mimeType,
    required String clientUserId,
    String? clientEmail,
    void Function(int sent, int total)? onProgress,
  }) async {
    uploads.add((clientId: clientUserId, name: name));
    return UploadedClientFile(
      fileObjectId: 'file-${uploads.length}',
      displayName: name,
      mimeType: mimeType,
      sizeBytes: 5,
    );
  }

  @override
  Future<Map<String, dynamic>> createWithQuote(
    Map<String, dynamic> body,
  ) async {
    sent = body;
    return <String, dynamic>{'id': 'rev-1'};
  }
}

class _FakeAppts extends EnpAppointmentsClient {
  _FakeAppts() : super(Dio());

  @override
  Future<List<Map<String, dynamic>>> quoteDocumentTypes(
    EnpRecord record, {
    bool bookingQuote = false,
  }) async => const <Map<String, dynamic>>[];

  @override
  Future<Map<String, dynamic>?> savedExternalPayment() async => null;

  @override
  Future<List<Map<String, dynamic>>> billingCompanies() async =>
      const <Map<String, dynamic>>[];
}

void main() {
  final UserProfile enp = UserProfile.fromJson(<String, Object?>{
    'id': 'enp-1',
    'name': 'Maria Santos',
    'email': 'maria@example.ph',
    'role': 'enp',
    'identityStatus': 'verified',
    'emailVerified': true,
  })!;

  late _FakeApi api;

  Future<void> pump(WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    api = _FakeApi();
    final GoRouter router = GoRouter(
      initialLocation: '/start',
      routes: <RouteBase>[
        GoRoute(
          path: '/start',
          builder: (BuildContext c, GoRouterState s) =>
              EnpUploadForClientScreen(
                pick: () async => <PlatformFile>[_PickedFile('/tmp/Deed.pdf')],
              ),
        ),
        GoRoute(
          path: AppRoutes.enpAppointments,
          builder: (BuildContext c, GoRouterState s) =>
              const Scaffold(body: Text('appointments page')),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          enpUploadForClientApiProvider.overrideWithValue(api),
          enpAppointmentsClientProvider.overrideWithValue(_FakeAppts()),
          currentProfileProvider.overrideWith((Ref ref) async => enp),
        ],
        child: MaterialApp.router(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          routerConfig: router,
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> pickClient(WidgetTester tester) async {
    await tester.tap(find.byKey(const Key('enp-upload-client')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('enp-client-c-1')));
    await tester.pumpAndSettle();
  }

  testWidgets('step 1 asks for a client before documents', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    expect(find.text('Step 1 of 3'), findsOneWidget);
    expect(find.byKey(const Key('q-sticky-footer')), findsOneWidget);
    expect(
      find.text('Select a client before attaching documents.'),
      findsOneWidget,
    );

    await tester.tap(find.byKey(const Key('enp-upload-next')));
    await tester.pumpAndSettle();
    expect(find.text('Select a client to continue.'), findsOneWidget);
  });

  testWidgets('picks a client, uploads for them, then needs a document', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await pickClient(tester);
    expect(find.text('Juan Dela Cruz'), findsOneWidget);
    expect(api.queries, <String>['']);

    await tester.tap(find.byKey(const Key('enp-upload-next')));
    await tester.pumpAndSettle();
    expect(
      find.text('Attach at least one document to continue.'),
      findsOneWidget,
    );

    await tester.tap(find.byKey(const Key('enp-upload-add')));
    await tester.pumpAndSettle();
    expect(api.uploads, <({String clientId, String name})>[
      (clientId: 'c-1', name: 'Deed.pdf'),
    ]);
    expect(find.text('Deed.pdf'), findsOneWidget);
    expect(find.text('Uploaded'), findsOneWidget);
  });

  testWidgets('step 2 blocks on missing details and then opens the quote', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await pickClient(tester);
    await tester.tap(find.byKey(const Key('enp-upload-add')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('enp-upload-next')));
    await tester.pumpAndSettle();
    expect(find.text('Document details'), findsOneWidget);

    await tester.tap(find.byKey(const Key('enp-upload-next')));
    await tester.pumpAndSettle();
    expect(find.text('Choose the document type.'), findsOneWidget);
    expect(find.text('Choose the notarial act.'), findsOneWidget);
    expect(find.text('Enter the purpose of notarization.'), findsOneWidget);
    expect(find.byType(EnpQuoteSheet), findsNothing);

    await tester.tap(find.byKey(const Key('enp-doc-type-file-1')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Affidavit').last);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('enp-doc-act-file-1')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Jurat').last);
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const Key('enp-doc-purpose-file-1')),
      'Employment',
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('enp-upload-next')));
    await tester.pumpAndSettle();

    expect(find.byType(EnpQuoteSheet), findsOneWidget);
  });
}

/// `PlatformFile` is an `abstract base class` with no public constructor, so a picked file
/// is stood in for by extending it, as the documents intake tests do.
final class _PickedFile extends PlatformFile {
  _PickedFile(this._path);

  final String _path;

  @override
  String get name => _path.split(Platform.pathSeparator).last.split('/').last;

  @override
  Uri get uri => Uri.file(_path);

  @override
  XFile get xFile => XFile(_path);

  @override
  Future<int> length() async => 5;

  @override
  Future<Uint8List> readAsBytes() async => Uint8List(5);

  @override
  Stream<Uint8List> readAsByteStream() => Stream<Uint8List>.value(Uint8List(5));
}
