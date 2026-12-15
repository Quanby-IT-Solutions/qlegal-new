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
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/home/presentation/screens/home_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// The lawyer's upload button on Documents, inside the real shell.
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

  Future<GoRouter> pumpShell(
    WidgetTester tester, {
    String at = AppRoutes.documents,
  }) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final GoRouter router = GoRouter(
      initialLocation: at,
      routes: <RouteBase>[
        ShellRoute(
          builder: (BuildContext context, GoRouterState state, Widget c) =>
              QAppShell(location: state.matchedLocation, child: c),
          routes: <RouteBase>[
            for (final String path in <String>[
              for (final NavDestination d in NavDestination.values) d.route,
              AppRoutes.enpAppointments,
            ])
              GoRoute(
                path: path,
                builder: (BuildContext context, GoRouterState state) =>
                    Scaffold(
                      body: Center(
                        child: Consumer(
                          builder:
                              (BuildContext context, WidgetRef ref, Widget? _) {
                                ref.watch(currentProfileProvider);
                                return TextButton(
                                  onPressed: () => startRequest(
                                    context,
                                    ref,
                                    isVerified: true,
                                  ),
                                  child: const Text('upload'),
                                );
                              },
                        ),
                      ),
                    ),
              ),
          ],
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          draftSecureStorageProvider.overrideWithValue(InMemorySecureStore()),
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
    return router;
  }

  String location(GoRouter r) => r.routerDelegate.currentConfiguration.uri.path;

  int selectedTab(WidgetTester tester) =>
      tester.widget<QNavBar>(find.byType(QNavBar)).selectedIndex;

  Finder sheet() => find.byKey(const Key('service-select-sheet'));

  Future<void> openSheet(WidgetTester tester) async {
    await tester.tap(find.text('upload'));
    await tester.pumpAndSettle();
  }

  testWidgets('upload opens the service sheet for a lawyer', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openSheet(tester);

    expect(sheet(), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Notarization continues to the documents step', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openSheet(tester);
    await tester.tap(find.byKey(const Key('service-select-card-notarization')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('service-select-continue')));
    await tester.pumpAndSettle();

    expect(sheet(), findsNothing);
    expect(find.text('Upload document'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('closing the sheet stays on Documents', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openSheet(tester);
    await tester.tap(find.byKey(const Key('service-select-close')));
    await tester.pumpAndSettle();

    expect(sheet(), findsNothing);
    expect(location(router), AppRoutes.documents);
  });

  testWidgets('a bottom tab closes the sheet and opens that tab', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openSheet(tester);
    expect(selectedTab(tester), -1);
    await tester.tap(find.text('Appointments'));
    await tester.pumpAndSettle();

    expect(sheet(), findsNothing);
    expect(location(router), AppRoutes.enpAppointments);
    expect(selectedTab(tester), 1);
  });

  for (final String route in <String>[
    AppRoutes.documents,
    AppRoutes.messages,
  ]) {
    testWidgets('no lawyer tab is marked on $route', (
      WidgetTester tester,
    ) async {
      await pumpShell(tester, at: route);

      expect(selectedTab(tester), -1);
    });
  }

  testWidgets('the Dashboard is still marked on the Dashboard', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester, at: AppRoutes.home);

    expect(selectedTab(tester), 0);
  });

  for (final (bool forYourself, String label) in <(bool, String)>[
    (true, 'Upload for yourself'),
    (false, 'Upload a document'),
  ]) {
    testWidgets('the Documents button reads "$label"', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: Scaffold(
              body: DocumentListScreen(
                list: const DocumentList(documents: <DocumentSummary>[]),
                onOpen: (_) {},
                onGetHelp: (_) {},
                onStartRequest: () {},
                uploadForYourself: forYourself,
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text(label), findsOneWidget);
    });
  }
}
