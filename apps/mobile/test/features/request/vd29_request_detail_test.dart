
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/presentation/screens/request_detail_screen.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// VD-29 job A — the redesigned request detail page.
final DateTime _now = DateTime.utc(2026, 12, 15, 2, 15);

Map<String, Object?> _request({
  String status = 'open',
  String? enpName,
  int files = 2,
  Duration sentAgo = const Duration(hours: 2),
}) {
  final DateTime created = _now.subtract(sentAgo);
  return <String, Object?>{
    'id': 'req-1',
    'title': 'Deed of Sale',
    'status': status,
    'createdAt': created.toIso8601String(),
    'offersOpenUntil': status == 'open'
        ? created.add(const Duration(hours: 24)).toIso8601String()
        : null,
    'enpName': enpName,
    'files': <Object?>[
      for (int i = 0; i < files; i++)
        <String, Object?>{
          'fileObjectId': 'file-$i',
          'displayName': 'Document $i',
          'mimeType': 'application/pdf',
          'sizeBytes': 1258291,
        },
    ],
  };
}

class _Adapter implements HttpClientAdapter {
  _Adapter(this.body);
  Map<String, Object?> body;
  final List<String> calls = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    calls.add('${options.method} ${options.path}');
    if (options.path.contains('/files/')) {
      // Not a PDF: the page shows it as an image that fails to decode, which is fine.
      return ResponseBody.fromBytes(<int>[1, 2, 3, 4], 200);
    }
    return ResponseBody.fromString(
      jsonEncode(body),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _SubmittingClient extends UnavailableRequestClient {
  @override
  Future<SubmittedRequest> submit(RequestDraft draft) async =>
      const SubmittedRequest(id: 'req-1', status: 'open');
}

void main() {
  Future<_Adapter> pumpDetail(
    WidgetTester tester,
    Map<String, Object?> body,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final _Adapter adapter = _Adapter(body);
    final Dio dio = Dio()..httpClientAdapter = adapter;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(dio),
          requestDetailClockProvider.overrideWithValue(() => _now),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: const RequestDetailScreen(requestId: 'req-1'),
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    return adapter;
  }

  testWidgets('the timer is visible while waiting for a notary', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request());
    expect(find.byKey(const Key('request-detail-timer-card')), findsOneWidget);
    expect(find.text('Waiting for notary to accept'), findsOneWidget);
    // Sent 2h ago, 24h window from the server's offersOpenUntil: 22h left.
    expect(find.text('22:00:00'), findsOneWidget);
    expect(find.text('hours left to find a notary'), findsOneWidget);
    expect(find.textContaining('Request sent Dec 15, 2026'), findsOneWidget);
    expect(find.text('Waiting for notary'), findsOneWidget);
    expect(find.text("We'll notify you once a notary is ready."), findsOneWidget);
    expect(find.text('Deed of Sale'), findsNothing);
    expect(find.text('Read it here'), findsNothing);
  });

  testWidgets('the timer is hidden once the deadline has passed', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request(sentAgo: const Duration(hours: 25)));
    expect(find.byKey(const Key('request-detail-timer-card')), findsNothing);
  });

  testWidgets('Review quote is disabled without a quote, with the helper', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request());
    final FilledButton button = tester.widget<FilledButton>(
      find.byKey(const Key('request-detail-review-quote')),
    );
    expect(button.onPressed, isNull);
    expect(
      find.text('Review quote unlocks once the notary sends a quote.'),
      findsOneWidget,
    );
    expect(find.byKey(const Key('request-detail-cancel')), findsOneWidget);
  });

  testWidgets('Review quote is enabled once the notary sent a quote', (
    WidgetTester tester,
  ) async {
    await pumpDetail(
      tester,
      _request(status: 'quote_sent', enpName: 'Juan Cruz'),
    );
    final FilledButton button = tester.widget<FilledButton>(
      find.byKey(const Key('request-detail-review-quote')),
    );
    expect(button.onPressed, isNotNull);
    expect(find.byKey(const Key('request-detail-quote-helper')), findsNothing);
  });

  testWidgets('approved shows the approved status and offers Replace', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request(status: 'pending', enpName: 'Juan Cruz'));
    expect(find.byKey(const Key('request-detail-timer-card')), findsNothing);
    expect(find.text('Approved by notary'), findsOneWidget);
    expect(find.text('Atty. Juan Cruz accepted your request.'), findsOneWidget);
    for (int i = 0; i < 2; i++) {
      expect(find.byKey(Key('request-detail-delete-$i')), findsNothing);
      expect(find.byKey(Key('request-detail-view-$i')), findsOneWidget);
      expect(find.byKey(Key('request-detail-replace-$i')), findsOneWidget);
    }
    expect(find.text('Replace'), findsNWidgets(2));
    expect(
      find.text("Documents can't be removed after approval."),
      findsNothing,
    );
  });

  testWidgets('while waiting the documents are view only: no trash, no Replace', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request());
    for (int i = 0; i < 2; i++) {
      expect(find.byKey(Key('request-detail-delete-$i')), findsNothing);
      expect(find.byKey(Key('request-detail-replace-$i')), findsNothing);
      expect(find.byKey(Key('request-detail-view-$i')), findsOneWidget);
    }
    expect(find.byIcon(Icons.delete_outline), findsNothing);
    expect(find.byKey(const Key('request-detail-delete-dialog')), findsNothing);
  });

  testWidgets('Replace is hidden once the notary sent a quote', (
    WidgetTester tester,
  ) async {
    await pumpDetail(
      tester,
      _request(status: 'quote_sent', enpName: 'Juan Cruz'),
    );
    expect(find.byKey(const Key('request-detail-replace-0')), findsNothing);
    expect(find.byKey(const Key('request-detail-delete-0')), findsNothing);
    expect(
      find.text("Documents can't be removed after approval."),
      findsNothing,
    );
  });

  testWidgets('Replace opens the upload options: take a photo or choose from files', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request(status: 'pending', enpName: 'Juan Cruz'));
    await tester.tap(find.byKey(const Key('request-detail-replace-0')));
    await tester.pumpAndSettle();
    expect(find.text('Take a photo'), findsOneWidget);
    expect(find.textContaining('Choose from files'), findsOneWidget);
  });

  testWidgets('the eye opens the single-file page', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request());
    expect(find.byKey(const Key('request-detail-documents-sheet')), findsOneWidget);
    expect(find.text('2'), findsOneWidget);
    await tester.tap(find.byKey(const Key('request-detail-view-0')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('request-file-page')), findsOneWidget);
    expect(find.byKey(const Key('request-file-download')), findsOneWidget);
    expect(find.text('Back'), findsOneWidget);
  });

  test('the deadline comes from the server offersOpenUntil', () {
    final RequestDetail d = RequestDetail.fromJson(_request());
    expect(
      d.notaryDeadline,
      _now.subtract(const Duration(hours: 2)).add(const Duration(hours: 24)),
    );
    final Map<String, Object?> noUntil = _request()..['offersOpenUntil'] = null;
    expect(
      RequestDetail.fromJson(noUntil).notaryDeadline,
      _now.subtract(const Duration(hours: 2)).add(const Duration(hours: 24)),
    );
  });

  testWidgets('Send request lands on the new request detail page', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final Dio dio = Dio()..httpClientAdapter = _Adapter(_request());
    final GoRouter router = GoRouter(
      initialLocation: '/documents',
      routes: <RouteBase>[
        ShellRoute(
          builder: (BuildContext context, GoRouterState state, Widget c) =>
              QAppShell(location: state.matchedLocation, child: c),
          routes: <RouteBase>[
            for (final NavDestination d in NavDestination.values)
              GoRoute(
                path: d.route,
                builder: (BuildContext context, GoRouterState state) =>
                    Scaffold(body: Center(child: Text('tab ${d.route}'))),
              ),
          ],
        ),
        GoRoute(
          path: AppRoutes.requestWizard,
          builder: (_, _) => const Scaffold(body: RequestWizardRoute()),
        ),
      ],
    );
    addTearDown(router.dispose);
    final ProviderContainer container = ProviderContainer(
      overrides: [
        draftSecureStorageProvider.overrideWithValue(InMemorySecureStore()),
        dioProvider.overrideWithValue(dio),
        requestDetailClockProvider.overrideWithValue(() => _now),
        requestClientProvider.overrideWithValue(_SubmittingClient()),
        currentProfileProvider.overrideWith(
          (Ref ref) async => UserProfile.fromJson(<String, Object?>{
            'id': 'u1',
            'name': 'Maria Santos',
            'email': 'maria@example.ph',
            'role': 'client',
            'identityStatus': 'verified',
            'emailVerified': true,
            'phone': '+639171234567',
          })!,
        ),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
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
    await tester.tap(find.byKey(QClientNavBar.createKey));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('service-select-card-notarization')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-card-remote')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-continue')));
    await tester.pumpAndSettle();
    final RequestDraft draft = await container.read(
      requestDraftControllerProvider.future,
    );
    await container
        .read(requestDraftControllerProvider.notifier)
        .record(
          draft.withDocument(
            RequestDocument(
              fileObjectIds: <String>['f-1'],
              title: 'Doc A',
              mimeType: 'application/pdf',
              sizeBytes: 1000,
            ),
          ),
        );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    final DateTime manila = DateTime.now().toUtc().add(const Duration(hours: 8));
    final DateTime tomorrow = DateTime(manila.year, manila.month, manila.day + 1);
    if (tomorrow.month != manila.month) {
      await tester.tap(find.byKey(const Key('preferred-appointment-next')));
      await tester.pumpAndSettle();
    }
    await tester.tap(
      find.byKey(Key('preferred-appointment-day-${tomorrow.day}')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('preferred-appointment-time')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('preferred-appointment-continue')));
    await tester.pumpAndSettle();
    // One document: "Send request" straight away, and one press sends.
    expect(find.text('Next document'), findsNothing);
    expect(find.text('Send request'), findsOneWidget);
    // VD-29 job C: step 4 has an X that exits to Home.
    expect(find.byKey(const Key('document-details-close')), findsOneWidget);
    await tester.tap(find.byKey(const Key('document-details-primary')));
    await tester.pumpAndSettle();
    await tester.pump(const Duration(seconds: 1));
    expect(find.byKey(const Key('request-detail-page')), findsOneWidget);
    expect(container.read(serviceSelectSheetVisibilityProvider), isFalse);

    // Back goes to Home, and the nav is back.
    await tester.tap(find.byKey(const Key('request-detail-back')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('request-detail-page')), findsNothing);
    expect(
      router.routerDelegate.currentConfiguration.uri.path,
      AppRoutes.home,
    );
  });
}
