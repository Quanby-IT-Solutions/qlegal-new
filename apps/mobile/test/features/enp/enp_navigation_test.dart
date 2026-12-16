import 'package:flutter/material.dart';
import 'package:mobile/shared/widgets/q_client_nav_bar.dart';
import 'package:mobile/shared/widgets/q_nav_bar.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

void main() {
  testWidgets('ENP has the docked bar: four tabs, a centre + and no sidebar', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 700);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    const pages = [
      (label: 'Home', route: AppRoutes.home),
      (label: 'Appointments', route: AppRoutes.enpAppointments),
      (label: 'Documents', route: AppRoutes.enpAvailable),
      (label: 'More', route: AppRoutes.others),
    ];
    final router = GoRouter(
      routes: [
        ShellRoute(
          builder: (context, state, child) =>
              QAppShell(location: state.matchedLocation, child: child),
          routes: [
            for (final page in pages)
              GoRoute(
                path: page.route,
                builder: (_, _) => Scaffold(body: Text('Page ${page.label}')),
              ),
          ],
        ),
      ],
    );
    addTearDown(router.dispose);
    final profile = UserProfile.fromJson({
      'id': 'enp-1',
      'name': 'Maria Santos',
      'role': 'enp',
      'identityStatus': 'verified',
    });
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          currentProfileProvider.overrideWith((ref) async => profile),
        ],
        child: MaterialApp.router(
          theme: AppTheme.light(),
          routerConfig: router,
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
        ),
      ),
    );
    await tester.pumpAndSettle();
    // The old ENP bar and its drawer are gone: it is the client's docked bar.
    expect(find.byType(QNavBar), findsNothing);
    expect(find.byType(QClientNavBar), findsOneWidget);
    expect(find.byType(Drawer), findsNothing);
    expect(find.byKey(QClientNavBar.createKey), findsOneWidget);
    expect(
      tester
          .widget<QClientNavBar>(find.byType(QClientNavBar))
          .destinations
          .map((QNavDestination d) => d.label),
      <String>['Home', 'Appointments', 'Documents', 'More'],
    );
    expect(find.text('Dashboard'), findsNothing);
    expect(find.text('Notifications'), findsNothing);
    expect(find.text('Help'), findsNothing);
    for (final page in pages) {
      expect(find.text(page.label), findsOneWidget);
      await tester.tap(find.text(page.label));
      await tester.pumpAndSettle();
      expect(find.text('Page ${page.label}'), findsOneWidget);
      expect(router.routeInformationProvider.value.uri.path, page.route);
      expect(tester.takeException(), isNull);
    }
    await tester.tap(find.text('Home'));
    await tester.pumpAndSettle();
    expect(find.text('Page Home'), findsOneWidget);
  });
}
