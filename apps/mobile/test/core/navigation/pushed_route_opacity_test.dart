import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_theme.dart';

/// A pushed route must hide the one it was pushed over.
///
/// **Ten routes did not.** The four tabs take their background from `AppShell`'s
/// `Scaffold`, so screens inside the shell can use `MaterialType.transparency` safely —
/// and Settings and its four children, recovery, signing, the invitation and
/// booking-invite screens and the completed delivery all sit *outside* that shell with no
/// opaque surface of their own. Settings drew its rows straight over a still-visible Home.
///
/// It was reported as a slow, stuttering transition. The animation was never involved:
/// both screens were genuinely on screen together, throughout the push and after it
/// settled.
void main() {
  testWidgets('a hierarchical page paints a surface over what it covers', (
    WidgetTester tester,
  ) async {
    final GoRouter router = GoRouter(
      initialLocation: '/under',
      routes: <RouteBase>[
        GoRoute(
          path: '/under',
          builder: (BuildContext context, GoRouterState state) => Scaffold(
            body: Center(
              child: TextButton(
                onPressed: () => context.push('/over'),
                child: const Text('go deeper'),
              ),
            ),
          ),
        ),
        GoRoute(
          path: '/over',
          pageBuilder: (BuildContext context, GoRouterState state) =>
              QPage.hierarchical(
                context,
                state,
                // Exactly what the full-screen screens do: no Scaffold, no background.
                child: const Material(
                  type: MaterialType.transparency,
                  child: Center(child: Text('pushed')),
                ),
              ),
        ),
      ],
    );

    await tester.pumpWidget(
      MaterialApp.router(routerConfig: router, theme: AppTheme.light()),
    );
    await tester.tap(find.text('go deeper'));
    await tester.pumpAndSettle();

    expect(find.text('pushed'), findsOneWidget);
    expect(
      find.text('go deeper'),
      findsNothing,
      reason: 'the covered route is still visible through the pushed one',
    );

    // And the surface is the scheme's, not an arbitrary fill — a route that painted white
    // over a dark theme would fix the see-through and introduce a flash instead.
    final BuildContext ctx = tester.element(find.text('pushed'));
    expect(
      tester
          .widgetList<ColoredBox>(find.byType(ColoredBox))
          .map((ColoredBox b) => b.color)
          .contains(Theme.of(ctx).colorScheme.surface),
      isTrue,
    );
  });
}
