import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';

/// Every control that leaves a screen must actually leave it.
///
/// **Three defects have had this exact shape** — `WN-083` (the sign-in entry on Annex A
/// screen 1, and every auth route behind it), `WN-089` (`/login/code`) and `WN-111`
/// ("Sign Up"). Each was found by a person tapping something and reporting that nothing
/// happened; none was found by a test, because the screen's own tests pass in every case.
/// The screen calls `go`, the router undoes it in the same frame, and no widget test spans
/// both halves.
///
/// This is the table that spans them. Each row is a control someone can actually press, the
/// state they are in when they press it, and where they must end up. A row that fails is a
/// button that looks alive and is not.
void main() {
  /// One press of one control.
  ///
  /// [expected] is `null` when the tap must land where it aimed, or the route the rules are
  /// entitled to send them to instead.
  void press(
    String control, {
    required String to,
    required bool onboardingDone,
    required bool hasSession,
    String? expected,
  }) {
    final RouteDecision decision = RouteRules.resolve(
      location: to,
      isOnboardingDone: onboardingDone,
      hasSession: hasSession,
      resume: null,
      // The resume jump is a launch-time concern; a tap is not a launch.
      resumeApplied: true,
    );

    expect(
      decision.redirect,
      expected,
      reason: expected == null
          ? '"$control" goes to $to and the rules send it to '
                '${decision.redirect} — the tap does nothing'
          : '"$control" should land at $expected',
    );
  }

  group('NAV1-T24 — the ways *in*, from the screens that offer them', () {
    // Every one of these is on a screen reached by somebody who cannot get in. Guarding any
    // of them by onboarding state is what `WN-083` fixed and what keeps coming back.
    test('sign-in screen, on a device that has finished onboarding', () {
      // The state that matters: `hasCompletedOnboarding` is a *device* flag, so it is true
      // for everyone looking at this screen. All three defects lived exactly here.
      press(
        'Email me a sign-in code',
        to: AppRoutes.loginCode,
        onboardingDone: true,
        hasSession: false,
      );
      press(
        "Can't get in?",
        to: AppRoutes.recovery,
        onboardingDone: true,
        hasSession: false,
      );
      // "Sign Up" clears the device flag first (`WN-111`, `WN-112`) — which is the whole
      // reason it works, so the row asserts the state *after* that reset.
      press(
        'Sign Up (after resetting onboarding)',
        to: AppRoutes.signUp,
        onboardingDone: false,
        hasSession: false,
      );
    });

    test('sign-in screen, on a fresh install', () {
      press(
        'Email me a sign-in code',
        to: AppRoutes.loginCode,
        onboardingDone: false,
        hasSession: false,
      );
      press(
        "Can't get in?",
        to: AppRoutes.recovery,
        onboardingDone: false,
        hasSession: false,
      );
    });

    test('sign-up offers Login, mid-onboarding', () {
      // `WN-083`: this bounced to Welcome, so the tap appeared to do nothing.
      press(
        'Sign in',
        to: AppRoutes.login,
        onboardingDone: false,
        hasSession: false,
      );
    });

    test('ONB-5 sends a duplicate address to sign-in', () {
      // AC 3's "routed to sign-in with the address pre-filled" is reached mid-onboarding,
      // which is precisely when rule 1 used to guard it.
      press(
        'Sign in instead',
        to: AppRoutes.login,
        onboardingDone: false,
        hasSession: false,
      );
    });
  });

  group('NAV1-T25 — the flow forward, once a session exists', () {
    test('ONB-6 advances to identity with the session it just issued', () {
      // `WN-094`: the session arrives *during* onboarding, and rule 1 used to read that as
      // "already finished" and eject the user to sign-in from the screen that signed them
      // in.
      for (final String screen in <String>[
        AppRoutes.identityIntro,
        AppRoutes.idCapture,
        AppRoutes.liveness,
        AppRoutes.onboardingSuccess,
      ]) {
        press(
          'continue to $screen',
          to: screen,
          onboardingDone: false,
          hasSession: true,
        );
      }
    });

    test('a signed-in user reaches the app and its tabs', () {
      for (final String tab in <String>[
        AppRoutes.home,
        AppRoutes.documents,
        AppRoutes.notifications,
        AppRoutes.help,
        AppRoutes.settings,
      ]) {
        press(tab, to: tab, onboardingDone: true, hasSession: true);
      }
    });
  });

  group('NAV1-T27 — a way in is somewhere you leave (WN-117)', () {
    test('signing in moves the user off the sign-in screen', () {
      // The reported defect: sign-in succeeded and the screen did not change. Rule 1's
      // allowance exists so a way-in screen is *reachable* (`WN-083`); without a session
      // test it also pinned the user there once they had used it, because rule 4 — which
      // sends a signed-in user home — was never reached.
      //
      // `isOnboardingDone` is false on both paths that reach this: "Sign Up" clears it
      // (`WN-111`), and a fresh install has never set it.
      press(
        'sign in, mid-onboarding',
        to: AppRoutes.login,
        onboardingDone: false,
        hasSession: true,
        expected: AppRoutes.home,
      );
      press(
        'sign in, having finished before',
        to: AppRoutes.login,
        onboardingDone: true,
        hasSession: true,
        expected: AppRoutes.home,
      );
      // The same holds for the code screen, which is the other way in.
      press(
        'code accepted',
        to: AppRoutes.loginCode,
        onboardingDone: false,
        hasSession: true,
        expected: AppRoutes.home,
      );
    });

    test('and the way in is still reachable before that', () {
      // The protection `WN-083` added must survive the fix to it.
      press(
        'Sign in',
        to: AppRoutes.login,
        onboardingDone: false,
        hasSession: false,
      );
    });
  });

  group('NAV1-T26 — and the guards that must still hold', () {
    test('no session means no app', () {
      press(
        'home without a session',
        to: AppRoutes.home,
        onboardingDone: true,
        hasSession: false,
        expected: AppRoutes.login,
      );
    });

    test('a finished, signed-in user is not returned to Annex A', () {
      press(
        'sign-up after finishing',
        to: AppRoutes.signUp,
        onboardingDone: true,
        hasSession: true,
        expected: AppRoutes.home,
      );
    });

    test('a first run starts on Login', () {
      press(
        'cold launch',
        to: AppRoutes.home,
        onboardingDone: false,
        hasSession: false,
        // The landing page was removed in the auth redesign: Login is the start.
        expected: AppRoutes.login,
      );
    });
  });
}
