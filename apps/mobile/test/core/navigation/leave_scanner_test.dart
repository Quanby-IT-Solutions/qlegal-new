import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/q_button.dart';

/// Home's Scan button waits for the scanner route to close (`QSingleTap` holds it while
/// `context.push(scan)` is pending). Every scanner exit used to replace the route, so the
/// push never completed and the button ignored taps until a restart (Miguel's iPhone,
/// 2026-10-14). These drive the real button and the real [leaveScanner].
void main() {
  GoRouter router({String initial = '/'}) => GoRouter(
    initialLocation: initial,
    routes: [
      GoRoute(
        path: '/',
        builder: (BuildContext context, _) => Scaffold(
          body: Center(
            child: QButton.secondary(
              key: const Key('home-scan'),
              label: 'Scan a QR code',
              onPressed: () => context.push('/scan'),
            ),
          ),
        ),
      ),
      GoRoute(
        path: '/scan',
        // As the app does: the callbacks close over the *route builder's* context, which
        // sits above the root navigator (`Navigator.of` on it throws).
        pageBuilder: (BuildContext routeContext, GoRouterState state) =>
            MaterialPage<void>(
              key: state.pageKey,
              child: Scaffold(
                body: Column(
                  children: [
                    const Text('scanner'),
                    TextButton(
                      onPressed: () => leaveScanner(
                        routeContext,
                        (GoRouter r, _) => r.push('/sign'),
                      ),
                      child: const Text('read a signing code'),
                    ),
                    TextButton(
                      onPressed: () => leaveScanner(
                        routeContext,
                        (_, NavigatorState navigator) => navigator.push(
                          MaterialPageRoute<void>(
                            builder: (BuildContext pageContext) => Scaffold(
                              body: TextButton(
                                onPressed: () =>
                                    Navigator.of(pageContext).pop(),
                                child: const Text('commission page'),
                              ),
                            ),
                          ),
                        ),
                      ),
                      child: const Text('read a commission'),
                    ),
                    TextButton(
                      onPressed: () => leaveScanner(routeContext, null),
                      child: const Text('scanner back'),
                    ),
                  ],
                ),
              ),
            ),
      ),
      GoRoute(
        path: '/sign',
        builder: (BuildContext context, _) => Scaffold(
          body: TextButton(
            onPressed: () => context.pop(),
            child: const Text('Done'),
          ),
        ),
      ),
    ],
  );

  Future<void> pump(WidgetTester tester, GoRouter r) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp.router(
          theme: AppTheme.light(),
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          routerConfig: r,
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> tap(WidgetTester tester, Finder f) async {
    await tester.tap(f);
    await tester.pumpAndSettle();
  }

  testWidgets(
    'scan, sign page, Done: the Scan button opens the scanner again',
    (tester) async {
      final r = router();
      await pump(tester, r);
      await tap(tester, find.byKey(const Key('home-scan')));
      await tap(tester, find.text('read a signing code'));
      expect(find.text('Done'), findsOneWidget);
      await tap(tester, find.text('Done'));
      expect(
        find.byKey(const Key('home-scan')),
        findsOneWidget,
        reason: 'back from the sign page returns to where the scan started',
      );

      await tap(tester, find.byKey(const Key('home-scan')));
      expect(find.text('scanner'), findsOneWidget);
    },
  );

  testWidgets(
    'a navigator exit (commission) opens its page and frees the button',
    (tester) async {
      final r = router();
      await pump(tester, r);
      await tap(tester, find.byKey(const Key('home-scan')));
      await tap(tester, find.text('read a commission'));
      expect(find.text('commission page'), findsOneWidget);
      await tap(tester, find.text('commission page'));
      await tap(tester, find.byKey(const Key('home-scan')));
      expect(find.text('scanner'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('the scanner\'s own back also frees the button', (tester) async {
    final r = router();
    await pump(tester, r);
    await tap(tester, find.byKey(const Key('home-scan')));
    await tap(tester, find.text('scanner back'));
    expect(find.byKey(const Key('home-scan')), findsOneWidget);
    await tap(tester, find.byKey(const Key('home-scan')));
    expect(find.text('scanner'), findsOneWidget);
  });

  testWidgets('a scanner with nothing under it goes Home on back', (
    tester,
  ) async {
    final r = router(initial: '/scan');
    await pump(tester, r);
    await tap(tester, find.text('scanner back'));
    expect(find.byKey(const Key('home-scan')), findsOneWidget);
  });
}
