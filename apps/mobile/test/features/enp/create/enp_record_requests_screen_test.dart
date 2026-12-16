import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/presentation/record_requests/enp_record_request_detail_screen.dart';
import 'package:mobile/features/enp/presentation/record_requests/enp_record_requests_api.dart';
import 'package:mobile/features/enp/presentation/record_requests/enp_record_requests_screen.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_request_models.dart';

class _FakeApi extends EnpRecordRequestsApi {
  _FakeApi() : super(Dio());

  final List<({String id, String action, Map<String, dynamic> body})> calls =
      <({String id, String action, Map<String, dynamic> body})>[];
  String detailStatus = 'received';

  @override
  Future<List<RecordRequestSummary>> list() async => <RecordRequestSummary>[
    const RecordRequestSummary(<String, dynamic>{
      'id': 'r1',
      'kind': 'reproduction',
      'status': 'received',
      'referenceNo': 'RR-001',
      'documentTitle': 'Deed of Sale',
      'requesterName': 'Pedro Cruz',
      'updatedAt': '2026-03-02T01:00:00Z',
    }),
    const RecordRequestSummary(<String, dynamic>{
      'id': 'r2',
      'kind': 'inspection',
      'status': 'completed',
      'referenceNo': 'RI-002',
      'documentTitle': 'Affidavit',
      'requesterName': 'Ana Reyes',
      'updatedAt': '2026-03-01T01:00:00Z',
    }),
  ];

  @override
  Future<RecordRequestDetail> detail(String id) async =>
      RecordRequestDetail(<String, dynamic>{
        'id': id,
        'kind': 'reproduction',
        'status': detailStatus,
        'viewerRole': 'enp',
        'referenceNo': 'RR-001',
        'documentTitle': 'Deed of Sale',
        'requesterName': 'Pedro Cruz',
        'letterFields': <String, dynamic>{'purpose': 'Court submission'},
        'review': <String, dynamic>{},
      });

  @override
  Future<RecordRequestDetail> act(
    String id,
    String action, [
    Map<String, dynamic> body = const <String, dynamic>{},
  ]) async {
    calls.add((id: id, action: action, body: body));
    detailStatus = action == 'accept' ? 'accepted' : detailStatus;
    return detail(id);
  }
}

void main() {
  late _FakeApi api;

  Future<void> pump(WidgetTester tester, {required String start}) async {
    tester.view.physicalSize = const Size(390, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    api = _FakeApi();
    final GoRouter router = GoRouter(
      initialLocation: start,
      routes: <RouteBase>[
        GoRoute(
          path: AppRoutes.enpRecordRequests,
          builder: (BuildContext c, GoRouterState s) =>
              const EnpRecordRequestsScreen(),
        ),
        GoRoute(
          path: AppRoutes.enpRecordRequestDetail,
          builder: (BuildContext c, GoRouterState s) =>
              EnpRecordRequestDetailScreen(
                requestId: s.pathParameters['requestId']!,
              ),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [enpRecordRequestsApiProvider.overrideWithValue(api)],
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

  testWidgets('the list shows the requests and searches them', (
    WidgetTester tester,
  ) async {
    await pump(tester, start: AppRoutes.enpRecordRequests);
    expect(find.text('Deed of Sale'), findsOneWidget);
    expect(find.text('Affidavit'), findsOneWidget);
    expect(find.text('Received'), findsOneWidget);
    expect(find.text('Completed'), findsOneWidget);

    await tester.enterText(find.byType(TextField).first, 'Ana');
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    expect(find.text('Deed of Sale'), findsNothing);
    expect(find.text('Affidavit'), findsOneWidget);
  });

  testWidgets('opening a row shows the request and its next step', (
    WidgetTester tester,
  ) async {
    await pump(tester, start: AppRoutes.enpRecordRequests);
    await tester.tap(find.byKey(const Key('record-request-r1')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-record-request-detail')), findsOneWidget);
    expect(
      find.text(
        'Accept the request (1 Qredit is charged to you) or return it.',
      ),
      findsOneWidget,
    );
    expect(find.text('Court submission'), findsOneWidget);
    expect(find.byKey(const Key('record-action-accept')), findsOneWidget);
  });

  testWidgets('accepting posts /accept and moves on to the fee step', (
    WidgetTester tester,
  ) async {
    await pump(tester, start: AppRoutes.enpRecordRequestDetailFor('r1'));
    await tester.tap(find.byKey(const Key('record-action-accept')));
    await tester.pumpAndSettle();
    expect(find.textContaining('1 Qredit'), findsWidgets);

    await tester.tap(find.byKey(const Key('record-action-submit')));
    await tester.pumpAndSettle();
    expect(api.calls, hasLength(1));
    expect(api.calls.single.action, 'accept');
    expect(api.calls.single.id, 'r1');
    expect(
      find.text('Send the reproduction fee and payment instructions.'),
      findsOneWidget,
    );
  });

  testWidgets('a form action validates before it posts', (
    WidgetTester tester,
  ) async {
    await pump(tester, start: AppRoutes.enpRecordRequestDetailFor('r1'));
    await tester.ensureVisible(find.byKey(const Key('record-action-return')));
    await tester.tap(find.byKey(const Key('record-action-return')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('record-action-submit')));
    await tester.pumpAndSettle();
    expect(find.text('Required'), findsOneWidget);
    expect(api.calls, isEmpty);

    await tester.enterText(
      find.byKey(const Key('record-field-reason')),
      'Entry not found',
    );
    await tester.tap(find.byKey(const Key('record-action-submit')));
    await tester.pumpAndSettle();
    expect(api.calls.single.action, 'return');
    expect(api.calls.single.body, <String, dynamic>{
      'reason': 'Entry not found',
    });
  });
}
