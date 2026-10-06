import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// NAV-1 — FR-NAV-02, FR-NAV-03; the Annex A-2 navigation pattern.
void main() {
  Future<List<String>> pumpShell(WidgetTester tester, {String at = '/'}) async {
    final List<String> visited = <String>[];
    final GoRouter router = GoRouter(
      initialLocation: at,
      routes: <RouteBase>[
        ShellRoute(
          builder: (BuildContext context, GoRouterState state, Widget child) =>
              QAppShell(location: state.matchedLocation, child: child),
          routes: <RouteBase>[
            for (final NavDestination destination in NavDestination.values)
              GoRoute(
                path: destination.route,
                builder: (BuildContext context, GoRouterState state) {
                  visited.add(destination.route);
                  return Center(child: Text(destination.name));
                },
              ),
          ],
        ),
        GoRoute(
          path: '/onboarding/welcome',
          builder: (BuildContext context, GoRouterState state) => QAppShell(
            location: state.matchedLocation,
            child: const Text('welcome'),
          ),
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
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
    return visited;
  }

  group('NAV1-T06 — the approved navigation pattern (AC 3, FR-NAV-02)', () {
    testWidgets("four destinations, in Annex A-2's order, each with a label", (
      WidgetTester tester,
    ) async {
      await pumpShell(tester);

      expect(find.byType(QNavBar), findsOneWidget);
      final QNavBar bar = tester.widget<QNavBar>(find.byType(QNavBar));
      expect(
        bar.destinations.map((QNavDestination d) => d.label),
        <String>['Home', 'Requests', 'Notifications', 'Help'],
        reason:
            'the proposed placeholder shows Home/Documents/Notarize/Alerts/Profile; '
            'Annex A-2 governs under DES-01 (WN-040) — except the second label, which '
            'the annex names "Documents" and which now leads to consultations as well '
            '(DES-36, `WN-287`)',
      );
      for (final QNavDestination destination in bar.destinations) {
        expect(
          find.text(destination.label),
          findsWidgets,
          reason:
              'SF-07: text labels, never icons alone — ${destination.label}',
        );
      }
    });

    testWidgets('the selected destination differs by shape, not only colour', (
      WidgetTester tester,
    ) async {
      await pumpShell(tester);
      final QNavBar bar = tester.widget<QNavBar>(find.byType(QNavBar));

      for (final QNavDestination destination in bar.destinations) {
        expect(
          destination.selectedIcon,
          isNot(destination.icon),
          reason:
              '${destination.label}: the active destination must survive a greyscale '
              'render (SF-07, FR-NAV-02)',
        );
      }
      expect(bar.selectedIndex, 0);
    });

    testWidgets('the selected destination is announced as selected', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpShell(tester);
      try {
        // The selected destination must carry the flag, not merely a colour. Matched on
        // the widget the bar builds rather than by walking the semantics tree, so the
        // assertion still means something if the tree gains a layer.
        expect(
          find.byWidgetPredicate(
            (Widget widget) =>
                widget is Semantics && widget.properties.selected == true,
          ),
          findsOneWidget,
          reason: 'colour alone tells a screen-reader user nothing (FR-NAV-02)',
        );
      } finally {
        handle.dispose();
      }
    });

    testWidgets('every destination navigates, and re-tapping does not', (
      WidgetTester tester,
    ) async {
      final List<String> visited = await pumpShell(tester);
      visited.clear();

      for (final String label in <String>[
        'Requests',
        'Notifications',
        'Help',
      ]) {
        await tester.tap(find.text(label).last);
        await tester.pumpAndSettle();
      }
      expect(visited, <String>['/documents', '/notifications', '/help']);

      visited.clear();
      await tester.tap(find.text('Help').last);
      await tester.pumpAndSettle();
      expect(
        visited,
        isEmpty,
        reason:
            'tapping the tab you are already on should do nothing, not rebuild it — and '
            'certainly not stack a second copy',
      );
    });

    testWidgets('the bar follows the route rather than local state', (
      WidgetTester tester,
    ) async {
      await pumpShell(tester, at: '/notifications');
      expect(
        tester.widget<QNavBar>(find.byType(QNavBar)).selectedIndex,
        2,
        reason:
            'a deep link or a resume lands without any tap, and the bar must still be '
            'right',
      );
    });
  });

  group('NAV1-T07 — the shell is inherited, and knows when not to be (AC 4)', () {
    testWidgets('a route outside the shell gets no bar and no false selection', (
      WidgetTester tester,
    ) async {
      await pumpShell(tester, at: '/onboarding/welcome');

      expect(find.text('welcome'), findsOneWidget);
      expect(
        find.byType(QNavBar),
        findsNothing,
        reason:
            'a bottom bar during onboarding invites the user to walk out of the thing '
            'they are halfway through',
      );
    });

    test('every tabbed route declares its destination', () {
      for (final AppRoute route in RouteRegistry.routes) {
        if (!route.inheritsShell) continue;
        expect(
          route.destination,
          isNotNull,
          reason:
              '${route.name}: a route inside the shell with no destination leaves the '
              'bar showing whichever tab was last selected',
        );
      }
    });
  });

  group('NAV1-T08 — shell chrome remains clear under reflow', () {
    testWidgets(
      'narrow height, keyboard, and 200% text keep the final action above navigation',
      (WidgetTester tester) async {
        await tester.binding.setSurfaceSize(
          Size(kSmallestSupportedScreen.width, AppSpacing.huge * 10),
        );
        addTearDown(() => tester.binding.setSurfaceSize(null));

        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              theme: AppTheme.light(),
              locale: AppLocale.english,
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppLocale.supported,
              builder: (BuildContext context, Widget? child) => SupportScope(
                child: MediaQuery(
                  data: MediaQuery.of(context).copyWith(
                    textScaler: const TextScaler.linear(2),
                    viewInsets: const EdgeInsets.only(
                      bottom: AppSpacing.huge * 3,
                    ),
                  ),
                  child: child!,
                ),
              ),
              home: QAppShell(
                location: '/',
                child: SafeArea(
                  bottom: false,
                  child: SingleChildScrollView(
                    padding: AppLayout.pagePadding,
                    child: Column(
                      children: <Widget>[
                        for (int index = 0; index < 4; index++) ...<Widget>[
                          const Text(
                            'Review the document details before continuing.',
                          ),
                          const SizedBox(height: AppSpacing.xl),
                        ],
                        QButton.primary(
                          key: const Key('final-action'),
                          label: 'Continue',
                          onPressed: () {},
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        await tester.ensureVisible(find.byKey(const Key('final-action')));
        await tester.pumpAndSettle();

        final Rect action = tester.getRect(
          find.byKey(const Key('final-action')),
        );
        final Rect navigation = tester.getRect(find.byType(QNavBar));
        expect(action.bottom, lessThanOrEqualTo(navigation.top));
        expect(find.byIcon(Icons.support_agent), findsNothing);
        expect(tester.takeException(), isNull);
      },
    );
  });
}
