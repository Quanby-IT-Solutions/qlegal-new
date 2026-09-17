import 'package:flutter/material.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/services/storage/theme_storage_service.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_route.dart';

/// ONB-11 — screens 7–9 get addresses so a resume can land on them (FR-ON-RES-01).
///
/// Their behaviour is proven by ONB-7..9's own tests. What is proven here is the thing
/// those tickets could not: that each screen is *reachable*, and that mounting it does not
/// reach for a provider that is not there.
void main() {
  Future<void> pumpAt(WidgetTester tester, String location) async {
    // ONB-9 reads FND-3's feedback service, which reads the accessibility preferences.
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final GoRouter router = GoRouter(
      initialLocation: location,
      routes: <RouteBase>[
        GoRoute(
          path: AppRoutes.identityIntro,
          builder: (BuildContext context, GoRouterState state) =>
              const IdentityIntroRoute(),
        ),
        GoRoute(
          path: AppRoutes.idCapture,
          builder: (BuildContext context, GoRouterState state) =>
              const IdCaptureRoute(),
        ),
        GoRoute(
          path: AppRoutes.liveness,
          builder: (BuildContext context, GoRouterState state) =>
              const LivenessRoute(),
        ),
        GoRoute(
          path: AppRoutes.verifyEmail,
          builder: (BuildContext context, GoRouterState state) =>
              const Scaffold(body: Text('screen 6')),
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          // WIR-10 — the ID-capture seam is an HTTP client now. Not a live one: this test
          // asserts the screen's *unavailable* state, which never reaches the network.
          dioProvider.overrideWithValue(Dio()),
          sharedPreferencesProvider.overrideWithValue(prefs),
        ],
        child: AnalyticsScope(
          service: AnalyticsService(
            sink: const NoOpAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'test',
            ),
          ),
          child: MaterialApp.router(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            routerConfig: router,
          ),
        ),
      ),
    );
    await tester.pump();
    await tester.pump();
  }

  group('ONB11-T06 — screens 7–9 are reachable (FR-ON-RES-01)', () {
    testWidgets('screen 7 mounts at its route', (WidgetTester tester) async {
      await pumpAt(tester, AppRoutes.identityIntro);
      expect(find.text('Verify your identity.'), findsOneWidget);
    });

    testWidgets('screen 7 names the documents the approved board names', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, AppRoutes.identityIntro);

      // The screen names nothing when it is handed nothing, which is what open item #6
      // required while the list was unresolved. The board resolved it, so the *route* is
      // where the answer has to arrive — and a route that quietly stopped supplying it
      // would leave the screen looking correct and saying nothing.
      for (final String document in <String>[
        "Driver's License",
        'Passport',
        'PhilSys ID (National ID)',
      ]) {
        expect(find.text(document), findsOneWidget, reason: document);
      }
      expect(find.textContaining("We'll show the full list"), findsNothing);
    });

    testWidgets('screen 8 mounts, and says the provider is missing', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, AppRoutes.idCapture);

      expect(find.text('Capture your ID'), findsOneWidget);
      expect(
        find.text('Take photo'),
        findsNothing,
        reason:
            'ONB-8: a shutter that does nothing reads as a broken app rather than an '
            'unfinished one, and building one anyway is the substitute R-04 prohibits',
      );
    });

    testWidgets('screen 9 mounts with the assisted alternative on screen', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, AppRoutes.liveness);
      expect(
        find.text('I need human assistance'),
        findsOneWidget,
        reason:
            'SF-35: an accommodation offered from the first frame, not after three '
            'failures',
      );
    });

    testWidgets('back from screen 7 returns to screen 6', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, AppRoutes.identityIntro);

      await tester.ensureVisible(find.bySemanticsLabel('Back'));
      await tester.pumpAndSettle();
      await tester.tap(find.bySemanticsLabel('Back'));
      await tester.pumpAndSettle();

      expect(find.text('screen 6'), findsOneWidget);
    });
  });
}
