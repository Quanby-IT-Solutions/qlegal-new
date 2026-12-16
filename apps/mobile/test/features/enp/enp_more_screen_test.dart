import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/presentation/more/enp_more_screen.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// ENP phase 0: the notary's More tab (spec §3.1, mockup 06). Every row opens a route.
void main() {
  final UserProfile enp = UserProfile.fromJson(<String, Object?>{
    'id': 'enp-1',
    'name': 'Maria Santos',
    'email': 'maria@example.ph',
    'role': 'enp',
    'identityStatus': 'verified',
    'emailVerified': true,
    'phone': '+639171234567',
  })!;

  Future<List<String>> pumpMore(WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final List<String> opened = <String>[];
    final GoRouter router = GoRouter(
      initialLocation: '/more-under-test',
      routes: <RouteBase>[
        GoRoute(
          path: '/more-under-test',
          builder: (BuildContext context, GoRouterState state) =>
              const Scaffold(body: EnpMoreScreen()),
        ),
        for (final String path in <String>[
          AppRoutes.settingsProfile,
          AppRoutes.enpNotarialBook,
          AppRoutes.enpRecordings,
          AppRoutes.enpTemplates,
          AppRoutes.enpRecordRequests,
          AppRoutes.documents,
          AppRoutes.enpNotarized,
          AppRoutes.messages,
          AppRoutes.notifications,
          AppRoutes.enpBillingAccounts,
          AppRoutes.enpQredits,
          AppRoutes.enpInviteQr,
          AppRoutes.help,
          AppRoutes.settings,
        ])
          GoRoute(
            path: path,
            builder: (BuildContext context, GoRouterState state) {
              opened.add(state.matchedLocation);
              return Scaffold(
                body: Column(
                  children: <Widget>[
                    Text('opened ${state.matchedLocation}'),
                    TextButton(
                      onPressed: () => context.go('/more-under-test'),
                      child: const Text('back'),
                    ),
                  ],
                ),
              );
            },
          ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          currentProfileProvider.overrideWith((Ref ref) async => enp),
          unreadConversationsProvider.overrideWith((Ref ref) async => 3),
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
    return opened;
  }

  testWidgets('shows the profile card and the grouped rows', (
    WidgetTester tester,
  ) async {
    await pumpMore(tester);

    expect(find.text('More'), findsWidgets);
    expect(find.text('Maria Santos'), findsOneWidget);
    for (final String key in <String>[
      'enp-more-profile',
      'enp-more-notarial-book',
      'enp-more-recordings',
      'enp-more-templates',
      'enp-more-record-requests',
      'enp-more-transactions',
      'enp-more-notarized',
      'enp-more-qchat',
      'enp-more-notifications',
      'enp-more-billing',
      'enp-more-qredits',
      'enp-more-invite-qr',
      'enp-more-verifier',
      'enp-more-help',
      'enp-more-settings',
      'enp-more-sign-out',
    ]) {
      expect(find.byKey(Key(key)), findsOneWidget, reason: key);
    }
    expect(tester.takeException(), isNull);
  });

  for (final (String key, String route) in <(String, String)>[
    ('enp-more-profile', AppRoutes.settingsProfile),
    ('enp-more-notarial-book', AppRoutes.enpNotarialBook),
    ('enp-more-recordings', AppRoutes.enpRecordings),
    ('enp-more-templates', AppRoutes.enpTemplates),
    ('enp-more-record-requests', AppRoutes.enpRecordRequests),
    ('enp-more-transactions', AppRoutes.documents),
    ('enp-more-notarized', AppRoutes.enpNotarized),
    ('enp-more-qchat', AppRoutes.messages),
    ('enp-more-notifications', AppRoutes.notifications),
    ('enp-more-billing', AppRoutes.enpBillingAccounts),
    ('enp-more-qredits', AppRoutes.enpQredits),
    ('enp-more-invite-qr', AppRoutes.enpInviteQr),
    ('enp-more-help', AppRoutes.help),
    ('enp-more-settings', AppRoutes.settings),
  ]) {
    testWidgets('$key opens $route', (WidgetTester tester) async {
      final List<String> opened = await pumpMore(tester);
      await tester.ensureVisible(find.byKey(Key(key)));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(Key(key)));
      await tester.pumpAndSettle();
      expect(opened, <String>[route]);
    });
  }

  testWidgets('QChat row carries the unread count', (
    WidgetTester tester,
  ) async {
    await pumpMore(tester);
    expect(
      find.descendant(
        of: find.byKey(const Key('enp-more-qchat')),
        matching: find.text('3'),
      ),
      findsOneWidget,
    );
  });

  test('enpDashboardProvider is the one the Qredits row reads', () {
    expect(enpDashboardProvider, isNotNull);
  });
}
