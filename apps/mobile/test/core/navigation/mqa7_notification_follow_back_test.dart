import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/step_back.dart';

/// MQA-7 (PAL-182), 2026-10-29: Android Back from a notification's conversation closed
/// the app.
///
/// Walked on the emulator: Notifications, "2 unread messages from Enp Testing", the
/// thread opened; the system Back put the launcher up. The centre followed every target
/// with `go`, which replaces the stack, so there was nothing under the thread to return
/// to. The on-screen Back already fell back to the centre (`WN-263`); the system one had
/// nowhere to go.
void main() {
  GoRouter router() => GoRouter(
    initialLocation: AppRoutes.notifications,
    routes: <RouteBase>[
      GoRoute(
        path: AppRoutes.notifications,
        builder: (BuildContext context, GoRouterState _) => Scaffold(
          body: Column(
            children: <Widget>[
              const Text('centre'),
              TextButton(
                onPressed: () => followDeepLink(
                  context,
                  '${AppRoutes.messages}?conversation=c1',
                ),
                child: const Text('open thread'),
              ),
              TextButton(
                onPressed: () => followDeepLink(context, AppRoutes.help),
                child: const Text('open tab'),
              ),
            ],
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.messages,
        builder: (BuildContext _, GoRouterState _) =>
            const Scaffold(body: Text('thread')),
      ),
      GoRoute(
        path: AppRoutes.help,
        builder: (BuildContext _, GoRouterState _) =>
            const Scaffold(body: Text('help tab')),
      ),
    ],
  );

  testWidgets('the system Back from a followed page returns to the centre', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(MaterialApp.router(routerConfig: router()));
    await tester.tap(find.text('open thread'));
    await tester.pumpAndSettle();
    expect(find.text('thread'), findsOneWidget);

    final bool handled = await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    expect(handled, isTrue, reason: 'not handled means the app closes');
    expect(find.text('centre'), findsOneWidget);
  });

  testWidgets('a tab is still switched to, not stacked', (
    WidgetTester tester,
  ) async {
    final GoRouter r = router();
    await tester.pumpWidget(MaterialApp.router(routerConfig: r));
    await tester.tap(find.text('open tab'));
    await tester.pumpAndSettle();

    expect(find.text('help tab'), findsOneWidget);
    expect(r.canPop(), isFalse);
  });
}
