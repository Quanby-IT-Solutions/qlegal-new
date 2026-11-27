import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/onboarding/presentation/screens/terms_acceptance_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// SHIP-13 — the terms acceptance step at large text and pseudo-localised.
///
/// Split from `terms_acceptance_route_test.dart` so NFR-REL-04's per-screen widget-test
/// check finds a test named after the screen.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  group('SHIP13-T06 — the step at large text', () {
    Widget screen({String? error, bool submitting = false}) {
      return AnalyticsScope(
        service: AnalyticsService.disabled(),
        child: TermsAcceptanceScreen(
          onReadTerms: () {},
          onReadPrivacy: () {},
          onAccept: () async {},
          onSignOut: () {},
          errorMessage: error,
          isSubmitting: submitting,
        ),
      );
    }

    testWidgets('(e) renders without overflow at 100, 150 and 200 percent', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'ship13-terms-acceptance',
        builder: (_) => screen(),
        chrome: PumpChrome.page,
        capture: false,
        checkGuardRail: false,
      );
    });

    testWidgets('with a long error, and pseudo-localised, still without '
        'overflow', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'ship13-terms-acceptance-error',
        builder: (_) => screen(error: l10n.shellErrorServerBody),
        chrome: PumpChrome.page,
        capture: false,
        checkGuardRail: false,
      );
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'ship13-terms-acceptance',
        builder: (_) => screen(),
        chrome: PumpChrome.page,
        capture: false,
      );
    });
  });
}
