import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart';
import 'package:mobile/features/enp/presentation/enp_dashboard_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/shared/widgets/q_screen_header.dart';

/// UI pass 1014 finding 7: the lawyer's tabs drew three different headers. Every one now
/// uses the client's `QScreenHeader`: logo left, initials right, opening account settings.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const UserProfile enp = UserProfile(
    id: 'enp-1',
    name: 'enp test',
    email: 'enp@example.com',
    role: 'enp',
    appointmentsModuleEnabled: true,
  );

  Future<GoRouter> mount(
    WidgetTester tester,
    Widget screen,
    List<Override> o,
  ) async {
    tester.view.physicalSize = const Size(375, 667);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final GoRouter router = GoRouter(
      routes: <RouteBase>[
        GoRoute(path: '/', builder: (_, _) => screen),
        GoRoute(
          path: AppRoutes.settings,
          builder: (_, _) => const Scaffold(body: Text('SETTINGS PAGE')),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: o,
        child: MaterialApp.router(
          routerConfig: router,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          theme: AppTheme.light(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return router;
  }

  Future<void> expectClientHeader(WidgetTester tester) async {
    expect(find.byType(QScreenHeader), findsOneWidget);
    // The page gutter every other tab uses (24 dp), not the old 16.
    expect(
      tester.getTopLeft(find.byType(QScreenHeader)).dx,
      AppLayout.pageGutter,
    );
    // Initials, not the generic person glyph, and no second header.
    expect(find.text('ET'), findsOneWidget);
    expect(find.byIcon(Icons.account_circle), findsNothing);
    expect(find.byType(AppBar), findsNothing);
    await tester.tap(find.text('ET'));
    await tester.pumpAndSettle();
    expect(find.text('SETTINGS PAGE'), findsOneWidget);
  }

  /// What a screen reader receives for the header: the avatar must be its own node,
  /// labelled "Your profile", not folded into the logo's node (UI pass 1015 finding 2).
  void expectAvatarIsOwnNode(WidgetTester tester) {
    final SemanticsHandle handle = tester.ensureSemantics();
    final List<String> labels = <String>[];
    void walk(SemanticsNode n) {
      if (!n.isMergedIntoParent) labels.add(n.getSemanticsData().label);
      n.visitChildren((SemanticsNode c) {
        walk(c);
        return true;
      });
    }

    walk(
      tester
          .binding
          .renderViews
          .first
          .owner!
          .semanticsOwner!
          .rootSemanticsNode!,
    );
    final Iterable<String> profile = labels.where(
      (String l) => l.contains('Your profile'),
    );
    expect(profile, hasLength(1), reason: 'nodes: $labels');
    expect(profile.single, 'Your profile', reason: 'nodes: $labels');
    expect(
      labels.where((String l) => l.contains('NotarioPH')),
      isNotEmpty,
      reason: 'nodes: $labels',
    );
    handle.dispose();
  }

  testWidgets(
    'UIE7-T01 the Dashboard uses the client header and opens settings',
    (WidgetTester tester) async {
      final DashboardData data = DashboardData(
        <String, dynamic>{'id': 'enp-1', 'role': 'enp', 'name': 'enp test'},
        <String, Object?>{
          'tokens': <String, Object?>{'availableTokens': 3},
          'maintenance': <Object?>[],
          'appointments': <String, Object?>{
            'items': <Object?>[],
            'statusCounts': <String, Object?>{},
          },
        },
        <String, String>{},
      );
      await mount(tester, const EnpDashboardScreen(profile: enp), <Override>[
        enpDashboardProvider.overrideWith((Ref ref) async => data),
      ]);
      expectAvatarIsOwnNode(tester);
      await expectClientHeader(tester);
    },
  );

  testWidgets(
    'UIE7-T02 Appointments carries its own title row with calendar and overflow',
    (WidgetTester tester) async {
      final Dio dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (RequestOptions o, RequestInterceptorHandler h) {
              h.resolve(
                Response<Object?>(
                  requestOptions: o,
                  statusCode: 200,
                  data: o.path.endsWith('/in-person-sessions')
                      ? <Object?>[]
                      : o.path.endsWith('/document-review-requests')
                      ? <Object?>[]
                      : <String, Object?>{
                          'items': <Object?>[],
                          'meta': <String, Object?>{'totalPages': 1},
                          'statusCounts': <String, Object?>{'all': 0},
                        },
                ),
              );
            },
          ),
        );
      await mount(tester, const EnpAppointmentsScreen(profile: enp), <Override>[
        enpAppointmentEventsProvider.overrideWith(
          (Ref ref) => const Stream<int>.empty(),
        ),
        enpAppointmentsClientProvider.overrideWithValue(
          EnpAppointmentsClient(dio),
        ),
      ]);
      // p1 spec 4.2: Appointments carries its own title row (calendar toggle and overflow
      // menu) in place of the shared client header; QChat / profile live on Home and More.
      expect(find.text('Appointments'), findsWidgets);
      expect(find.byKey(const Key('enp-appts-view-toggle')), findsOneWidget);
      expect(find.byKey(const Key('enp-appts-overflow')), findsOneWidget);
    },
  );
}
