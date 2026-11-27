import 'package:flutter/material.dart';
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
  testWidgets('ENP has exactly four bottom tabs and no sidebar', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 700);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    const pages = [
      (label: 'Dashboard', route: AppRoutes.home),
      (label: 'Appointments', route: AppRoutes.enpAppointments),
      (label: 'Notifications', route: AppRoutes.notifications),
      (label: 'Help', route: AppRoutes.help),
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
    expect(
      find.descendant(
        of: find.byType(QNavBar),
        matching: find.byType(Scrollable),
      ),
      findsNothing,
    );
    expect(find.text('More'), findsNothing);
    expect(find.text('QChat'), findsNothing);
    expect(find.byIcon(Icons.menu), findsNothing);
    for (final page in pages) {
      expect(find.text(page.label), findsOneWidget);
      await tester.tap(find.text(page.label));
      await tester.pumpAndSettle();
      expect(find.text('Page ${page.label}'), findsOneWidget);
      expect(router.routeInformationProvider.value.uri.path, page.route);
      expect(tester.takeException(), isNull);
    }
    await tester.tap(find.text('Dashboard'));
    await tester.pumpAndSettle();
    expect(find.text('Page Dashboard'), findsOneWidget);
  });
}
