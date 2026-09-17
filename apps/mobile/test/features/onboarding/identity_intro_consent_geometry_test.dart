import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/security_notice/security_notice_barrel.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_intro_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

Widget _screen({required ValueChanged<String> onConsent}) {
  final AnalyticsService analytics = AnalyticsService(
    sink: RecordingAnalyticsSink(),
    consent: AnalyticsConsent.unknown,
    releaseTag: const ReleaseTag(
      version: '1.0.0',
      build: '1',
      environment: 'test',
    ),
  );
  return AnalyticsScope(
    service: analytics,
    child: IdentityIntroScreen(
      onConsent: onConsent,
      onBack: () {},
      onLearnMoreAboutSecurity: () {},
      noticeVersion: '2026.1',
    ),
  );
}

Future<void> _pump(
  WidgetTester tester, {
  required double scale,
  required Size size,
  required ValueChanged<String> onConsent,
}) => SnapshotHarness.verify(
  tester,
  name: 'identity-intro-legal-block-$scale',
  builder: (_) => _screen(onConsent: onConsent),
  scales: <double>[scale],
  surfaceSize: size,
  chrome: PumpChrome.page,
  capture: false,
  checkGuardRail: false,
  checkAccessibility: false,
);

void main() {
  testWidgets('consent is visible above the notice and disabled action', (
    WidgetTester tester,
  ) async {
    final List<String> calls = <String>[];
    await _pump(
      tester,
      scale: 1,
      size: const Size(390, 844),
      onConsent: calls.add,
    );

    const Key consentKey = Key('identity-intro-consent');
    final Finder consent = find.byKey(consentKey);
    final Finder notice = find.byType(QSecurityNotice);
    final Finder action = find.byKey(const Key('identity-intro-primary'));

    // **The screen is long and nothing is pinned.** It sets out what will be collected,
    // what protects it and what happens next before asking for consent, so the consent
    // control and the action it unlocks are reached rather than always on screen. What
    // must hold is the order — explainer, then the choice, then the act — and that
    // consent cannot be skipped.
    await tester.scrollUntilVisible(
      action,
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();

    expect(consent.hitTestable(), findsOneWidget);
    expect(
      tester.getRect(notice).bottom,
      lessThanOrEqualTo(tester.getRect(consent).top),
      reason: 'the explainer is read before the choice is offered',
    );
    expect(
      tester.getRect(consent).bottom,
      lessThanOrEqualTo(tester.getRect(action).top),
      reason: 'the choice is made before the act it unlocks',
    );
    expect(tester.widget<Checkbox>(find.byType(Checkbox)).value, isFalse);

    await tester.tap(action, warnIfMissed: false);
    expect(calls, isEmpty);
    await tester.tap(consent);
    await tester.pump();
    await tester.tap(action);
    await tester.pump();
    expect(calls, <String>['2026.1']);
    expect(tester.takeException(), isNull);
  });

  testWidgets('consent, security explainer, and action remain reachable', (
    WidgetTester tester,
  ) async {
    for (final double scale in <double>[1, 1.5, 2, 3.1]) {
      await _pump(
        tester,
        scale: scale,
        size: const Size(375, 667),
        onConsent: (_) {},
      );
      for (final Finder target in <Finder>[
        find.byType(Checkbox),
        find.text('Learn more about security'),
      ]) {
        await tester.ensureVisible(target);
        await tester.pumpAndSettle();
        expect(target.hitTestable(), findsOneWidget, reason: '$scale: $target');
      }
      final Finder consent = find.byType(Checkbox);
      await tester.ensureVisible(consent);
      await tester.pumpAndSettle();
      await tester.tap(consent);
      await tester.pump();
      final Finder action = find.byKey(const Key('identity-intro-primary'));
      await tester.ensureVisible(action);
      await tester.pumpAndSettle();
      expect(action.hitTestable(), findsOneWidget, reason: 'text scale $scale');
      expect(tester.takeException(), isNull, reason: 'text scale $scale');
    }
  });
}
