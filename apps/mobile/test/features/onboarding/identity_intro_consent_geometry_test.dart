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
    final Finder actionSurface = find.descendant(
      of: action,
      matching: find.byType(FilledButton),
    );
    final Rect actionRect = tester.getRect(actionSurface);
    expect(consent.hitTestable(), findsOneWidget);
    expect(
      tester.getRect(consent).bottom,
      lessThanOrEqualTo(tester.getRect(notice).top),
    );
    expect(
      tester.getRect(consent).bottom,
      lessThanOrEqualTo(tester.getRect(action).top),
    );
    expect(tester.getRect(notice).bottom, lessThanOrEqualTo(actionRect.top));
    for (final Icon check in tester.widgetList<Icon>(
      find.byIcon(Icons.check_circle),
    )) {
      final Rect checkRect = tester.getRect(find.byWidget(check));
      expect(
        checkRect.overlaps(actionRect),
        isFalse,
        reason: 'an assurance check must not intersect the pinned action',
      );
      expect(
        checkRect.top < 844 && checkRect.bottom > 844,
        isFalse,
        reason: 'an assurance check must not be clipped by the viewport edge',
      );
    }
    final Finder heading = find.byKey(
      const Key('identity-intro-assurance-heading'),
    );
    expect(heading, findsOneWidget);
    expect(find.text('What this means for you'), findsOneWidget);
    expect(tester.getRect(heading).bottom, lessThanOrEqualTo(actionRect.top));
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
