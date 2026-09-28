import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/presentation/screens/how_it_works_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// SUP1-T22 — "How NotarioPH works" opens, instead of bouncing to Home.
///
/// Reported from a device: *"when i click the 'how notarioph works' button it just
/// redirects me back on the home screen"*. The row navigated to
/// `/onboarding/how-it-works`, which is an Annex A screen — and rule 2 of [RouteRules]
/// sends a signed-in user who lands on one straight to Home. The redirect fired on arrival,
/// so the screen was never seen and the tap read as doing nothing.
///
/// Help now renders ONB-2's screen where it stands, the way it already renders topics,
/// answers and the ticket form. The first test is the diagnosis, kept so the reason the
/// route cannot be used does not have to be rediscovered.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('the diagnosis', () {
    test('a signed-in user on the onboarding screen is sent Home', () {
      expect(RouteRules.isOnboardingScreen(AppRoutes.howItWorks), isTrue);

      final RouteDecision decision = RouteRules.resolve(
        location: AppRoutes.howItWorks,
        hasSession: true,
        isOnboardingDone: true,
        resume: null,
        resumeApplied: true,
      );

      expect(
        decision.redirect,
        AppRoutes.home,
        reason:
            'this is what made the row look dead — navigating there bounces',
      );
    });
  });

  group('the refresher', () {
    testWidgets('shows the same screen, without the onboarding way forward', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        HowItWorksScreen(isRefresher: true, onBack: () {}),
        chrome: PumpChrome.bare,
        theme: AppTheme.light(),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(HowItWorksScreen)),
      );

      // ONB-2's copy, unchanged — SUP-1's row opens the approved screen, not a second one.
      expect(find.byKey(const Key('how-it-works-title')), findsOneWidget);
      expect(find.text(l10n.onbHowItWorksHeadline), findsOneWidget);

      // …but not its call to action, which would walk a signed-in reader into the intent
      // chooser, nor the sign-in line, which they have no use for.
      expect(find.byKey(const Key('how-it-works-primary')), findsNothing);
      expect(find.byKey(const Key('how-it-works-sign-in')), findsNothing);
    });

    testWidgets('the view is counted against help, not as onboarding step 2', (
      WidgetTester tester,
    ) async {
      final RecordingAnalyticsSink sink = RecordingAnalyticsSink();
      await pumpComponent(
        tester,
        AnalyticsScope(
          service: _service(sink),
          child: HowItWorksScreen(isRefresher: true, onBack: () {}),
        ),
        chrome: PumpChrome.bare,
        theme: AppTheme.light(),
      );

      expect(sink.names, contains('step_viewed'));
      expect(sink.payloads.first, containsPair('flow', 'help'));
      expect(sink.payloads.first, containsPair('step', 'how_it_works'));
    });

    testWidgets('and still has its way out (SF-26)', (
      WidgetTester tester,
    ) async {
      int left = 0;
      await pumpComponent(
        tester,
        HowItWorksScreen(isRefresher: true, onBack: () => left++),
        chrome: PumpChrome.bare,
        theme: AppTheme.light(),
      );

      await tester.tap(find.byType(QBackControl));
      await tester.pump();
      expect(left, 1);
    });
  });

  group('onboarding is untouched', () {
    testWidgets('screen 2 keeps its continue and its step in the funnel', (
      WidgetTester tester,
    ) async {
      final RecordingAnalyticsSink sink = RecordingAnalyticsSink();
      int continued = 0;
      await pumpComponent(
        tester,
        AnalyticsScope(
          service: _service(sink),
          child: HowItWorksScreen(
            onContinue: () => continued++,
            onSignIn: () {},
            onBack: () {},
          ),
        ),
        chrome: PumpChrome.bare,
        theme: AppTheme.light(),
      );

      final Finder primary = find.byKey(const Key('how-it-works-primary'));
      expect(primary, findsOneWidget);
      expect(find.byKey(const Key('how-it-works-sign-in')), findsOneWidget);
      await tester.ensureVisible(primary);
      await tester.pumpAndSettle();
      await tester.tap(primary);
      await tester.pump();
      expect(continued, 1);

      expect(sink.payloads.first, containsPair('flow', 'onboarding'));
      expect(sink.payloads.first, containsPair('step_index', 2));
    });
  });
}

/// The real service over a recording sink — the funnel is what is being asserted, and a
/// stub service would assert this file's own idea of it instead.
AnalyticsService _service(RecordingAnalyticsSink sink) => AnalyticsService(
  sink: sink,
  consent: AnalyticsConsent.granted,
  releaseTag: const ReleaseTag(
    version: '1.0.0',
    build: '1',
    environment: 'test',
  ),
);
