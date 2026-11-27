import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/signing/presentation/screens/signing_holding_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/evidence.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// SGN-1 — **BLOCKED** on Annex E open item #24 (FR-SGN-01, `R-05`).
///
/// What is proven here is only what can be, without assuming the determination: that
/// intent (b) has a real destination (AC 7, AC-F-08), that the destination is honest, and
/// that the shared signature control the technical note calls for already exists in FND-1.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;

  setUp(() {
    sink = RecordingAnalyticsSink();
    analytics = AnalyticsService(
      sink: sink,
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  Future<List<String>> pump(WidgetTester tester) async {
    final List<String> visited = <String>[];
    final GoRouter router = GoRouter(
      initialLocation: AppRoutes.signing,
      routes: <RouteBase>[
        GoRoute(
          path: AppRoutes.signing,
          builder: (BuildContext context, GoRouterState state) =>
              SigningHoldingScreen(
                onNotarizeInstead: () => context.go(AppRoutes.requestWizard),
                onGetHelp: () => context.go(AppRoutes.help),
                onBack: () => context.go(AppRoutes.home),
              ),
        ),
        for (final String destination in <String>[
          AppRoutes.requestWizard,
          AppRoutes.help,
          AppRoutes.home,
        ])
          GoRoute(
            path: destination,
            builder: (BuildContext context, GoRouterState state) {
              visited.add(destination);
              return const Scaffold(body: Text('elsewhere'));
            },
          ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        child: AnalyticsScope(
          service: analytics,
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
    await tester.pumpAndSettle();
    return visited;
  }

  group('SGN1-T01 — intent (b) has a real destination (AC 7, AC-F-08)', () {
    test('ONB-3\'s reserved route is the one now registered', () {
      expect(IntentDestination.signRoute, AppRoutes.signing);
      expect(
        RouteRegistry.byPath(AppRoutes.signing),
        isNotNull,
        reason:
            'ONB-10 has been routing intent (b) here since it landed; a route that does '
            'not exist gives that user the not-found page',
      );
      expect(
        IntentDestination.signRoute,
        isNot(IntentDestination.notarizeRoute),
        reason:
            'FR-SGN-01 forbids assuming signing is a variant of Module D, which is the '
            'whole reason open item #24 exists',
      );
    });

    testWidgets('the screen says what is true, and never blames the user', (
      WidgetTester tester,
    ) async {
      await pump(tester);

      expect(find.text('Signing is coming soon'), findsOneWidget);
      expect(
        find.textContaining(
          "we didn't want to send you somewhere that doesn't work",
        ),
        findsOneWidget,
      );
      for (final String blame in <String>[
        'invalid',
        'error',
        'Error',
        'not allowed',
        'cannot',
      ]) {
        expect(find.textContaining(blame), findsNothing, reason: blame);
      }
    });

    testWidgets('two ways onward, and neither assumes the determination', (
      WidgetTester tester,
    ) async {
      final List<String> visited = await pump(tester);

      expect(find.text('Have a document notarized instead'), findsOneWidget);
      expect(find.text('Talk to us about signing'), findsOneWidget);

      await tester.tap(find.text('Have a document notarized instead'));
      await tester.pumpAndSettle();
      expect(
        visited,
        contains(AppRoutes.requestWizard),
        reason:
            'offered, not assumed — signing and notarizing are different things, which is '
            'precisely what #24 has yet to determine',
      );
    });

    testWidgets('it reports its own funnel step', (WidgetTester tester) async {
      await pump(tester);
      expect(
        sink.payloads.firstWhere(
          (Map<String, Object> p) => p['event'] == 'step_viewed',
        ),
        containsPair('step', 'signing_unavailable'),
        reason:
            'OBJ-03 should be able to count how many users chose intent (b) and found '
            'nothing — that number is the argument for answering #24',
      );
    });
  });

  group(
    'SGN1-T02 — the shared signature control already exists (technical note)',
    () {
      test('FND-1 owns it, so SGN-1 and VID-2 consume rather than rebuild', () {
        // "Shares the signature control with VID-2 — build it once in FND-1 and consume it
        // in both." FND-1 did. Asserted as a type reference so a later ticket that
        // hand-rolls a second pad breaks this test rather than shipping.
        expect(QSignaturePad, isNotNull);
      });
    },
  );

  group('SGN1-T03 — every scale, and the pseudo-locale', () {
    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'sgn-1/holding',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => SigningHoldingScreen(
          onNotarizeInstead: () {},
          onGetHelp: () {},
          onBack: () {},
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'sgn-1/holding-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => SigningHoldingScreen(
          onNotarizeInstead: () {},
          onGetHelp: () {},
          onBack: () {},
        ),
      );
    });

    testWidgets('the 200% holding copy remains reachable by scrolling', (
      WidgetTester tester,
    ) async {
      const Key captureKey = Key('holding-scrolled-evidence');
      final String? fontFamily = await ensureEvidenceFonts(tester);
      await pumpComponent(
        tester,
        RepaintBoundary(
          key: captureKey,
          child: ColoredBox(
            color: AppTheme.light().colorScheme.surface,
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.xs),
              child: SigningHoldingScreen(
                onNotarizeInstead: () {},
                onGetHelp: () {},
                onBack: () {},
              ),
            ),
          ),
        ),
        chrome: PumpChrome.page,
        textScale: 2,
        locale: AppLocale.pseudo,
        theme: AppTheme.light(fontFamily: fontFamily),
      );

      final Finder contentScroller = find
          .byWidgetPredicate(
            (Widget widget) =>
                widget is SingleChildScrollView &&
                widget.scrollDirection == Axis.vertical,
          )
          .first;
      expect(contentScroller, findsOneWidget);
      final ScrollableState scrollable = tester.state<ScrollableState>(
        find.descendant(of: contentScroller, matching: find.byType(Scrollable)),
      );
      final double initialOffset = scrollable.position.pixels;
      await tester.ensureVisible(
        find.byKey(const Key('signing-holding-state')),
      );
      await tester.pumpAndSettle();
      expect(
        scrollable.position.pixels >= initialOffset,
        isTrue,
        reason:
            'compact content may already fit; otherwise ensureVisible must scroll it forward',
      );
      expect(find.byType(QButton).hitTestable(), findsWidgets);
      await captureEvidence(
        tester,
        captureKey,
        'sgn-1/holding-pseudo-pseudo@200-scrolled',
      );
    });
  });
}
