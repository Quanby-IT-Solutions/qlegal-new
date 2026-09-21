import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/features/onboarding/domain/deferred_verification.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';

/// `WN-126` — "Verify my identity" went to the home page.
///
/// Annex A screens 7–9 are onboarding screens, and rule 2 sweeps a signed-in user off any
/// onboarding screen once the completion flag is set. Identity verification is the one part
/// of onboarding a user is *meant* to come back to afterwards, so every documented return
/// path to it redirected home: the tap appeared to do nothing.
void main() {
  RouteDecision at(
    String location, {
    bool isOnboardingDone = true,
    bool hasSession = true,
  }) => RouteRules.resolve(
    location: location,
    isOnboardingDone: isOnboardingDone,
    hasSession: hasSession,
    resume: null,
    resumeApplied: true,
  );

  group('NAV1-T29 — identity verification outlives onboarding', () {
    test('a signed-in user who finished onboarding may still verify', () {
      // Settings offers this (`setProfileVerify`), and it went home instead.
      for (final String route in <String>[
        AppRoutes.identityIntro,
        AppRoutes.idCapture,
        AppRoutes.liveness,
      ]) {
        expect(at(route).redirect, isNull, reason: route);
      }
    });

    test("FR-ON-RES-03's deferred-verification entry actually arrives", () {
      // The contract is explicit: a user who chose "just exploring" comes back to screen 7,
      // *not* screen 1 — the ticket's problem statement is written against that restart.
      // The entry step redirected home, so the contract was dead on arrival.
      final String entry = DeferredVerification.entryStep.route;
      expect(entry, AppRoutes.identityIntro);
      expect(
        at(entry).redirect,
        isNull,
        reason: 'the one screen the deferral contract names must be reachable',
      );
      expect(
        DeferredVerification.isOutstanding(OnboardingStep.identityIntro),
        isTrue,
        reason: 'deferred means verification is still outstanding at screen 7',
      );
    });

    test('the other onboarding screens are still swept, as rule 2 intends', () {
      // The fix is narrow on purpose. A finished user landing back on "Your name" or
      // "Welcome" is a stale page, not a deliberate return.
      for (final String route in <String>[
        AppRoutes.welcome,
        AppRoutes.howItWorks,
        AppRoutes.chooseOption,
        AppRoutes.yourName,
        AppRoutes.yourEmail,
        AppRoutes.verifyEmail,
      ]) {
        expect(at(route).redirect, AppRoutes.home, reason: route);
      }
    });

    test('without a session it is still the way in, not the camera', () {
      // Identity verification is an authenticated act. Reaching it signed-out sends the
      // user to sign in, exactly as every other guarded route does.
      for (final String route in <String>[
        AppRoutes.identityIntro,
        AppRoutes.idCapture,
        AppRoutes.liveness,
      ]) {
        expect(
          at(route, hasSession: false).redirect,
          AppRoutes.login,
          reason: route,
        );
      }
    });

    test('mid-onboarding behaviour is unchanged', () {
      // Rule 1 still owns the unfinished case: the user is left where they are rather than
      // dragged forward (SF-21).
      expect(
        at(AppRoutes.identityIntro, isOnboardingDone: false).redirect,
        isNull,
      );
      expect(
        at(
          AppRoutes.identityIntro,
          isOnboardingDone: false,
          hasSession: false,
        ).redirect,
        isNull,
      );
    });
  });
}
