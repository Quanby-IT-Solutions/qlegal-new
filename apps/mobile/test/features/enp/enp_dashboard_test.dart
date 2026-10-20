import 'dart:io';
import 'dart:ui' as ui;
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/presentation/enp_dashboard_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

final profile = <String, dynamic>{
  'id': 'enp-1',
  'role': 'enp',
  'name': 'Maria Santos',
  'certificateStatus': 'active',
  'identityStatus': 'verified',
  'onboardingStep': 'complete',
  'commissionNumber': 'NPN-123',
  'createdAt': '2026-01-01T00:00:00Z',
};
Map<String, Object?> fixture() => {
  'tokens': {'availableTokens': 3},
  'maintenance': <Map<String, dynamic>>[],
  'appointments': {
    'items': [
      {
        'id': 'a',
        'clientName': 'Client A',
        'status': 'confirmed',
        'scheduledAt': '2026-10-02T08:00:00Z',
        'quoteTotalPhp': 1250,
      },
      {
        'id': 'b',
        'clientName': 'Client B',
        'status': 'ended',
        'scheduledAt': '2026-09-02T08:00:00Z',
        'quoteTotalPhp': 500,
      },
      {
        'id': 'c',
        'status': 'cancelled',
        'scheduledAt': '2026-10-02T08:00:00Z',
        'quoteTotalPhp': 9999,
      },
    ],
    'statusCounts': {'all': 23, 'confirmed': 2, 'in_session': 1, 'pending': 4},
    'documentTypeOverview': {
      'total': 3,
      'items': [
        {'key': 'affidavit', 'label': 'Affidavit', 'value': 3},
      ],
    },
  },
};
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    await (FontLoader(
      'MaterialIcons',
    )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load();
    await (FontLoader(
      'Inter',
    )..addFont(rootBundle.load('assets/fonts/inter/Inter.ttf'))).load();
  });
  test('web earnings, six months and upcoming cap preserve semantics', () {
    final data = DashboardData(profile, fixture(), {});
    expect(data.counts['all'], 23);
    expect(data.earnings, 1750);
    expect(data.upcoming(DateTime.utc(2026, 10, 1)).map((a) => a.id), ['a']);
    final months = data.monthly(DateTime(2026, 10, 1));
    expect(months.length, 6);
    expect(months.last.amount, 1250);
    expect(months[4].amount, 500);
    expect(data.missingCredentials, contains('Commission start date'));
  });
  test(
    'dashboard uses published read endpoints and keeps partial errors',
    () async {
      final calls = <RequestOptions>[];
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (o, h) {
              calls.add(o);
              if (o.path.endsWith('/tokens')) {
                h.reject(
                  DioException(
                    requestOptions: o,
                    type: DioExceptionType.connectionError,
                  ),
                );
                return;
              }
              h.resolve(
                Response(
                  requestOptions: o,
                  statusCode: 200,
                  data: o.path.endsWith('/profile/me')
                      ? profile
                      : o.path.endsWith('/appointments')
                      ? fixture()['appointments']
                      : [],
                ),
              );
            },
          ),
        );
      final data = await EnpDashboardClient(dio).load();
      expect(data.errors, contains('tokens'));
      expect(data.counts['all'], 23);
      expect(calls.every((c) => c.method == 'GET'), isTrue);
      expect(
        calls
            .singleWhere((c) => c.path.endsWith('/appointments'))
            .queryParameters,
        {'page': 1, 'limit': 100},
      );
      expect(calls.any((c) => c.path.contains('certificate')), isFalse);
    },
  );
  test('non ENP profiles cannot read dashboard data', () async {
    var calls = 0;
    final dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            calls++;
            h.resolve(Response(requestOptions: o, data: {'role': 'client'}));
          },
        ),
      );
    await expectLater(EnpDashboardClient(dio).load(), throwsStateError);
    expect(calls, 1);
  });
  Future<void> mount(
    WidgetTester tester,
    DashboardData data, {
    double width = 390,
    double scale = 1,
  }) async {
    tester.view.physicalSize = Size(width, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [enpDashboardProvider.overrideWith((ref) async => data)],
        child: MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          theme: AppTheme.light(),
          builder: (ctx, child) => MediaQuery(
            data: MediaQuery.of(
              ctx,
            ).copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: const RepaintBoundary(
            key: Key('dashboard-preview'),
            child: EnpDashboardScreen(
              profile: UserProfile(
                id: 'enp-1',
                name: 'Maria Santos',
                email: 'maria@example.com',
                role: 'enp',
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('web mobile order, loaded values and phone layout', (
    tester,
  ) async {
    await mount(tester, DashboardData(profile, fixture(), {}));
    expect(find.text('Welcome back, Atty Santos'), findsOneWidget);
    expect(find.text('23'), findsOneWidget);
    expect(find.text('₱1,750'), findsOneWidget);
    expect(find.text('ACCOUNT STATUS'), findsOneWidget);
    expect(tester.takeException(), isNull);
    final boundary = tester.renderObject<RenderRepaintBoundary>(
      find.byKey(const Key('dashboard-preview')),
    );
    await tester.runAsync(() async {
      final image = await boundary.toImage();
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      await File(
        '/tmp/enp-dashboard-preview.png',
      ).writeAsBytes(bytes!.buffer.asUint8List());
      image.dispose();
    });
  });

  /// `WN-289` — Qredits paid for but not yet approved are not in the balance.
  ///
  /// **`availableTokens` deliberately excludes them.** `storedPendingApprovalTokens` is the
  /// gap between what the ENP bought and what they can spend, so an ENP who has just paid
  /// sees a balance that did not move. Without a line saying why, the only available
  /// reading is that the payment failed.
  testWidgets('Qredits waiting for approval say so beside the balance', (
    tester,
  ) async {
    final Map<String, Object?> waiting = fixture();
    waiting['tokens'] = <String, Object?>{
      'availableTokens': 3,
      'pendingApprovalTokens': 10,
    };
    await mount(tester, DashboardData(profile, waiting, {}));

    expect(find.text('3'), findsWidgets);
    expect(
      find.textContaining('10 Qredits paid and waiting for approval'),
      findsOneWidget,
    );
  });

  testWidgets('and an outstanding debt still speaks first', (tester) async {
    final Map<String, Object?> both = fixture();
    both['tokens'] = <String, Object?>{
      'availableTokens': 0,
      'tokenDebt': 2,
      'pendingApprovalTokens': 10,
    };
    await mount(tester, DashboardData(profile, both, {}));

    // Debt blocks a session; waiting Qredits only explain a balance. One line, and it is
    // the one that stops the ENP working.
    expect(find.textContaining('Outstanding debt'), findsOneWidget);
    expect(find.textContaining('waiting for approval'), findsNothing);
  });

  testWidgets('failed balance does not claim zero and large text fits', (
    tester,
  ) async {
    await mount(
      tester,
      DashboardData(profile, fixture(), {'tokens': 'Connection unavailable'}),
      width: 320,
      scale: 1.5,
    );
    expect(find.text('TOKENS UNAVAILABLE'), findsOneWidget);
    expect(find.text('AVAILABLE QREDITS'), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
