import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/feature_gate.dart';
import 'package:mobile/features/ops/presentation/screens/operational_gate.dart';

/// QA-FND-2 F6 — a degraded screen drew no app bar and no back control, so a low-
/// confidence user's only way out was an invisible edge-swipe. `FeatureGate` now draws a
/// visible one, but only when the stack genuinely has somewhere to return to: the widget
/// can also BE the root of the stack (`requestWizard` is reached only with `context.go`,
/// which replaces the stack), and a control with nowhere to go would be worse than none.
void main() {
  Widget gatedScreen() => FeatureGate(
    flag: FeatureFlag.notarize,
    onGetHelp: () {},
    child: const Text('never shown — the flag is off for every test here'),
  );

  Future<void> pump(
    WidgetTester tester, {
    required String initialLocation,
    required List<RouteBase> routes,
  }) async {
    final GoRouter router = GoRouter(
      initialLocation: initialLocation,
      routes: routes,
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          // The flag is off in every case here — the widget's own "on" branch (return
          // `child` unchanged) is not this file's subject.
          isFeatureEnabledProvider(
            FeatureFlag.notarize,
          ).overrideWithValue(false),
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
  }

  group('FeatureGate — the back affordance (QA-FND-2 F6)', () {
    testWidgets('pushed onto a stack: the control shows and pops back', (
      WidgetTester tester,
    ) async {
      // Mirrors how the app actually reaches a gated route: `requestQuote` and
      // `requestOffers` are both reached with `context.push` from Documents, so
      // something is always underneath them.
      await pump(
        tester,
        initialLocation: '/documents',
        routes: <RouteBase>[
          GoRoute(
            path: '/documents',
            builder: (BuildContext context, GoRouterState _) => Scaffold(
              body: Center(
                child: TextButton(
                  onPressed: () => context.push('/gated'),
                  child: const Text('documents screen'),
                ),
              ),
            ),
          ),
          GoRoute(
            path: '/gated',
            builder: (BuildContext _, GoRouterState _) => gatedScreen(),
          ),
        ],
      );

      await tester.tap(find.text('documents screen'));
      await tester.pumpAndSettle();

      final AppL10n l10n = AppL10n.of(tester.element(find.byType(FeatureGate)));
      final Finder back = find.text(l10n.commonBack);
      expect(
        back,
        findsOneWidget,
        reason: 'a degraded screen replacing a real one still owes a way out',
      );

      await tester.tap(back);
      await tester.pumpAndSettle();

      expect(find.text('documents screen'), findsOneWidget);
      expect(find.byType(FeatureGate), findsNothing);
    });

    testWidgets(
      'as the root of the stack: no control, because there is nothing to pop to',
      (WidgetTester tester) async {
        // Mirrors `requestWizard`, reached only with `context.go`, which replaces the
        // whole stack — the gated screen is the only page there is.
        await pump(
          tester,
          initialLocation: '/gated',
          routes: <RouteBase>[
            GoRoute(
              path: '/gated',
              builder: (BuildContext _, GoRouterState _) => gatedScreen(),
            ),
          ],
        );

        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(FeatureGate)),
        );
        expect(
          find.text(l10n.commonBack),
          findsNothing,
          reason: 'a visible control with nowhere to go is worse than none',
        );
      },
    );
  });
}
