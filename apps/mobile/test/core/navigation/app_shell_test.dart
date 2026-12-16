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
    testWidgets('VD-26: Home, Requests, QChat and Others, each with a label', (
      WidgetTester tester,
    ) async {
      await pumpShell(tester);

      expect(find.byType(QClientNavBar), findsOneWidget);
      expect(find.byType(QNavBar), findsNothing);
      final QClientNavBar bar = tester.widget<QClientNavBar>(
        find.byType(QClientNavBar),
      );
      expect(bar.destinations.map((QNavDestination d) => d.label), <String>[
        'Home',
        'Requests',
        'QChat',
        'Others',
      ]);
      for (final QNavDestination destination in bar.destinations) {
        expect(find.text(destination.label), findsWidgets);
      }
      expect(find.text('Notifications'), findsNothing);
      expect(find.text('Help'), findsNothing);
    });

    testWidgets('the centre + carries no label and is announced', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpShell(tester);
      try {
        expect(find.byKey(QClientNavBar.createKey), findsOneWidget);
        expect(
          find.descendant(
            of: find.byKey(QClientNavBar.createKey),
            matching: find.byType(Text),
          ),
          findsNothing,
        );
        expect(find.bySemanticsLabel('New request'), findsOneWidget);
      } finally {
        handle.dispose();
      }
    });

    testWidgets('the active tab is marked by the indicator, at its slot', (
      WidgetTester tester,
    ) async {
      await pumpShell(tester, at: '/messages');
      final QClientNavBar bar = tester.widget<QClientNavBar>(
        find.byType(QClientNavBar),
      );
      expect(bar.selectedIndex, 2);
      final Rect indicator = tester.getRect(
        find.byKey(QClientNavBar.indicatorKey),
      );
      final Rect qchat = tester.getRect(find.text('QChat'));
      expect(indicator.center.dx, closeTo(qchat.center.dx, 1));
      // The floating pill: the indicator is the pill behind the active item.
      expect(indicator.top, lessThan(qchat.top));
      expect(indicator.bottom, greaterThan(qchat.bottom));
    });

    testWidgets('Notifications and Help, reached from Others, mark Others', (
      WidgetTester tester,
    ) async {
      for (final String at in <String>['/notifications', '/help', '/others']) {
        await pumpShell(tester, at: at);
        expect(
          tester
              .widget<QClientNavBar>(find.byType(QClientNavBar))
              .selectedIndex,
          3,
          reason: at,
        );
      }
    });

    testWidgets('the selected destination is announced as selected', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpShell(tester);
      try {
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

    testWidgets('every destination navigates', (WidgetTester tester) async {
      final List<String> visited = await pumpShell(tester);
      visited.clear();

      for (final String label in <String>['Requests', 'QChat', 'Others']) {
        await tester.tap(find.text(label).last);
        await tester.pumpAndSettle();
      }
      expect(visited, <String>['/documents', '/messages', '/others']);
    });

    testWidgets('the bar follows the route rather than local state', (
      WidgetTester tester,
    ) async {
      await pumpShell(tester, at: '/others');
      expect(
        tester.widget<QClientNavBar>(find.byType(QClientNavBar)).selectedIndex,
        3,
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
        final Rect navigation = tester.getRect(find.byType(QClientNavBar));
        expect(action.bottom, lessThanOrEqualTo(navigation.top));
        expect(find.byIcon(Icons.support_agent), findsNothing);
        expect(tester.takeException(), isNull);
      },
    );
  });
}
