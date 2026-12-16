import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/presentation/daily/available_documents_data.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/features/enp/presentation/enp_dashboard_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

const UserProfile _enp = UserProfile(
  id: 'enp-1',
  name: 'Santos',
  email: 'enp@example.com',
  role: 'enp',
  appointmentsModuleEnabled: true,
);

DashboardData _data({
  List<Object?> items = const [],
  Map<String, Object?> counts = const {},
  Map<String, Object?> tokens = const {'availableTokens': 12},
}) => DashboardData(
  {'id': 'enp-1', 'role': 'enp', 'name': 'Santos'},
  {
    'tokens': tokens,
    'maintenance': <Object?>[],
    'appointments': {'items': items, 'statusCounts': counts},
  },
  const {},
);

Map<String, Object?> _session(String id, {String status = 'confirmed'}) => {
  'id': id,
  'title': 'Deed of Sale',
  'clientName': 'Client $id',
  'status': status,
  'scheduledAt': DateTime.now()
      .add(const Duration(minutes: 40))
      .toUtc()
      .toIso8601String(),
  'durationMinutes': 30,
  'sessionMode': 'remote',
  'notarizationType': 'acknowledgment',
};

Future<List<String>> _mount(
  WidgetTester tester,
  DashboardData data, {
  List<EnpRecord> reviews = const [],
}) async {
  tester.view.physicalSize = const Size(390, 3000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final visited = <String>[];
  final router = GoRouter(
    routes: [
      GoRoute(
        path: '/',
        builder: (_, _) => const EnpDashboardScreen(profile: _enp),
      ),
      for (final path in [
        AppRoutes.enpAvailable,
        AppRoutes.enpQredits,
        AppRoutes.enpNotarialBook,
        AppRoutes.enpAppointments,
        AppRoutes.messages,
        AppRoutes.notifications,
        AppRoutes.settings,
        AppRoutes.sessionLobby,
      ])
        GoRoute(
          path: path,
          builder: (_, state) {
            visited.add(state.uri.toString());
            return Scaffold(body: Text('page ${state.uri.path}'));
          },
        ),
    ],
  );
  await tester.pumpWidget(
    ProviderScope(
      overrides: <Override>[
        enpDashboardProvider.overrideWith((Ref ref) async => data),
        enpAvailableDocumentsProvider.overrideWith((Ref ref) async => reviews),
      ],
      child: MaterialApp.router(
        routerConfig: router,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: AppTheme.light(),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return visited;
}

EnpRecord _review(
  String id, {
  String status = 'open',
  Map<String, dynamic>? extra,
}) => EnpRecord({
  'id': id,
  'title': 'Affidavit $id',
  'clientId': 'client-$id',
  'clientName': 'Client $id',
  'status': status,
  'createdAt': '2026-10-01T08:00:00Z',
  'files': <dynamic>[],
  ...?extra,
});

void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  testWidgets('greets the notary, shows the four KPI cells and the book row', (
    tester,
  ) async {
    await _mount(tester, _data(counts: {'pending': 4}, items: [_session('a')]));
    expect(find.textContaining('Atty. Santos'), findsOneWidget);
    expect(find.byKey(const Key('enp-home-kpi')), findsOneWidget);
    expect(find.text(DailyStrings.kpiAwaiting(l10n)), findsOneWidget);
    expect(find.text('4'), findsWidgets);
    expect(find.text(DailyStrings.kpiQredits(l10n)), findsOneWidget);
    expect(find.text('12'), findsWidgets);
    expect(find.byKey(const Key('enp-home-book')), findsOneWidget);
  });

  testWidgets(
    'the next confirmed session is the hero, and Open lobby goes to its lobby',
    (tester) async {
      final visited = await _mount(tester, _data(items: [_session('s-1')]));
      expect(find.byKey(const Key('enp-home-hero')), findsOneWidget);
      expect(find.text('Deed of Sale'), findsWidgets);
      await tester.tap(find.byKey(const Key('enp-home-open-lobby')));
      await tester.pumpAndSettle();
      expect(visited.single, AppRoutes.sessionLobbyFor('s-1'));
    },
  );

  testWidgets('no scheduled session hides the hero', (tester) async {
    await _mount(tester, _data());
    expect(find.byKey(const Key('enp-home-hero')), findsNothing);
  });

  testWidgets('a pending-only session is never the hero', (tester) async {
    await _mount(tester, _data(items: [_session('p', status: 'pending')]));
    expect(find.byKey(const Key('enp-home-hero')), findsNothing);
  });

  testWidgets(
    'available documents list the open uploads, newest first, two at most',
    (tester) async {
      await _mount(
        tester,
        _data(),
        reviews: [
          _review('1', extra: {'createdAt': '2026-10-01T08:00:00Z'}),
          _review('2', extra: {'createdAt': '2026-10-03T08:00:00Z'}),
          _review('3', extra: {'createdAt': '2026-10-02T08:00:00Z'}),
          _review('4', status: 'pending'),
          _review('mine', extra: {'clientId': 'enp-1'}),
        ],
      );
      expect(find.byKey(const Key('enp-home-available-2')), findsOneWidget);
      expect(find.byKey(const Key('enp-home-available-3')), findsOneWidget);
      expect(find.byKey(const Key('enp-home-available-1')), findsNothing);
      expect(find.byKey(const Key('enp-home-available-4')), findsNothing);
      expect(find.byKey(const Key('enp-home-available-mine')), findsNothing);
    },
  );

  testWidgets('an empty pool says so, and View all opens the Documents tab', (
    tester,
  ) async {
    final visited = await _mount(tester, _data());
    expect(find.text(DailyStrings.noAvailable(l10n)), findsOneWidget);
    await tester.tap(find.text(DailyStrings.viewAll(l10n)).first);
    await tester.pumpAndSettle();
    expect(visited.single, AppRoutes.enpAvailable);
  });

  testWidgets('the Qredits cell opens the Qredit wallet', (tester) async {
    final visited = await _mount(tester, _data());
    await tester.tap(find.text(DailyStrings.kpiQredits(l10n)));
    await tester.pumpAndSettle();
    expect(visited.single, AppRoutes.enpQredits);
  });

  testWidgets('the notarial book row opens the Notarial Book', (tester) async {
    final visited = await _mount(tester, _data());
    await tester.ensureVisible(find.byKey(const Key('enp-home-book')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('enp-home-book')));
    await tester.pumpAndSettle();
    expect(visited.single, AppRoutes.enpNotarialBook);
  });

  testWidgets('a failed balance reads as unavailable, not zero', (
    tester,
  ) async {
    final data = DashboardData(
      {'id': 'enp-1', 'role': 'enp', 'name': 'Santos'},
      {
        'maintenance': <Object?>[],
        'appointments': {
          'items': <Object?>[],
          'statusCounts': <String, Object?>{},
        },
      },
      {'tokens': 'Connection unavailable'},
    );
    await _mount(tester, data);
    expect(find.text('—'), findsWidgets);
    expect(find.text('TOKENS UNAVAILABLE'), findsOneWidget);
  });
}
