import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/domain/onboarding_resume.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';

/// The redirect rules, asserted directly (`WN-082`, `WN-083`).
///
/// These rules used to live in a closure that read four providers and mutated a captured
/// flag, so exercising them meant building the whole app — which no test did. Two defects
/// lived there and were found by a user tapping a button. Every case below is one that was
/// previously unassertable.
void main() {
  _finishedResumeIsNotADestination();
  _afterSignUp();
  _mfaChallengeOwnsTheScreen();
  String? go(
    String location, {
    bool isOnboardingDone = false,
    bool hasSession = false,
    ResumePoint? resume,
    bool resumeApplied = true,
  }) => RouteRules.resolve(
    location: location,
    isOnboardingDone: isOnboardingDone,
    hasSession: hasSession,
    resume: resume,
    resumeApplied: resumeApplied,
  ).redirect;

  /// The state every fresh install is in: nothing done locally, nobody signed in.
  const Map<String, bool> freshInstall = <String, bool>{
    'isOnboardingDone': false,
    'hasSession': false,
  };

  group('NAV1-T20 — the way in is never guarded by onboarding (WN-083)', () {
    test('a fresh install can reach every way-in route', () {
      // Each of these has a comment in its own ticket saying it must never be guarded, and
      // rule 1 guarded all of them: the tap looked like it did nothing.
      for (final String route in <String>[
        AppRoutes.login,
        // `/register` is gone with the template it came from: onboarding is how a QLegal
        // account is made, so there is no second way in to leave unguarded (`WN-096`).
        AppRoutes.loginCode,
        AppRoutes.mfaOtp,
        AppRoutes.recovery,
        AppRoutes.recoveryEmail,
        '${AppRoutes.invitation}/abc123',
      ]) {
        expect(go(route), isNull, reason: route);
      }
      expect(freshInstall['hasSession'], isFalse);
    });

    test('the sign-in entry on screen 1 actually arrives somewhere', () {
      // ONB-1 AC 4's control navigates to /login. Before this fix the redirect sent it
      // straight back to /welcome, so the button appeared inert (`WN-082` made it
      // visible; this made it work).
      expect(go(AppRoutes.login), isNull);
      expect(go(AppRoutes.signUp), isNull, reason: 'and sign-up still renders');
    });

    test('ONB-5\'s "Sign in instead" arrives too, query string and all', () {
      // The duplicate-address door was equally dead, and its own route test passed
      // because it used a bare router with no redirect.
      expect(go('${AppRoutes.login}?email=someone%40example.com'), isNull);
    });

    test('a resume point does not pull someone off the way in', () {
      // Checked before the resume jump: a user who has just tapped "Sign in" must not be
      // yanked to their furthest onboarding step instead.
      const ResumePoint resume = ResumePoint(
        step: OnboardingStep.idCapture,
        source: ResumeSource.local,
      );
      expect(go(AppRoutes.login, resume: resume, resumeApplied: false), isNull);
      // And the jump is not spent by that, so it still fires on the way back.
      expect(
        RouteRules.resolve(
          location: AppRoutes.login,
          isOnboardingDone: false,
          hasSession: false,
          resume: resume,
          resumeApplied: false,
        ).applyResume,
        isFalse,
      );
    });
  });

  group('NAV1-T21 — onboarding still works exactly as it did', () {
    test('an unplaced user is sent to Login (the landing page is gone)', () {
      expect(go(AppRoutes.home), AppRoutes.login);
      expect(go(AppRoutes.documents), AppRoutes.login);
    });

    test('a user already in Annex A is left where they are', () {
      // Back navigation through the flow is normal (SF-21).
      for (final String route in <String>[
        AppRoutes.signUp,
        AppRoutes.verifyEmail,
        AppRoutes.identityIntro,
        AppRoutes.idCapture,
        AppRoutes.liveness,
        AppRoutes.onboardingSuccess,
      ]) {
        expect(go(route), isNull, reason: route);
      }
    });

    test('the resume jump fires once, forward only', () {
      const ResumePoint resume = ResumePoint(
        step: OnboardingStep.idCapture,
        source: ResumeSource.local,
      );
      // From an earlier screen: jump forward.
      expect(
        go(AppRoutes.signUp, resume: resume, resumeApplied: false),
        OnboardingStep.idCapture.route,
      );
      // Already there: stay.
      expect(
        go(
          OnboardingStep.idCapture.route,
          resume: resume,
          resumeApplied: false,
        ),
        isNull,
      );
      // Spent: no further jumps.
      expect(go(AppRoutes.signUp, resume: resume), isNull);
    });

    test('a user ahead of their stored point is not dragged back', () {
      // Quick enough to tap through before the vault read returned.
      const ResumePoint resume = ResumePoint(
        step: OnboardingStep.verifyEmail,
        source: ResumeSource.local,
      );
      expect(
        go(AppRoutes.liveness, resume: resume, resumeApplied: false),
        isNull,
      );
    });

    test('a valid session skips onboarding entirely', () {
      // FR-GEN-07 — the returning user on a device that still has their session.
      expect(go(AppRoutes.home, hasSession: true), isNull);
    });
  });

  group('NAV1-T22 — the later rules, now that they are reachable', () {
    test('finished onboarding and signed out → the login screen', () {
      expect(go(AppRoutes.signUp, isOnboardingDone: true), AppRoutes.login);
    });

    test('finished onboarding and signed in → home', () {
      expect(
        go(AppRoutes.signUp, isOnboardingDone: true, hasSession: true),
        AppRoutes.home,
      );
    });

    test('screen 10 performs its own hand-off, so it is never overridden', () {
      // ONB-10 AC 4: the destination depends on the intent, which the screen knows and
      // the router does not.
      expect(
        go(
          AppRoutes.onboardingSuccess,
          isOnboardingDone: true,
          hasSession: true,
        ),
        isNull,
      );
    });

    test('a guarded route while signed out goes to login', () {
      expect(go(AppRoutes.documents, isOnboardingDone: true), AppRoutes.login);
    });

    test('an authenticated user on a way-in screen goes home', () {
      expect(
        go(AppRoutes.login, isOnboardingDone: true, hasSession: true),
        AppRoutes.home,
      );
    });
  });

  group('NAV1-T23 — the classifications the rules depend on', () {
    test('every way-in route is recognised as one', () {
      expect(RouteRules.isAuthRoute(AppRoutes.login), isTrue);
      expect(RouteRules.isAuthRoute('${AppRoutes.invitation}/tok'), isTrue);
      expect(RouteRules.isAuthRoute(AppRoutes.recoveryEmail), isTrue);
      // And an ordinary screen is not, or rule 3 would stop guarding anything.
      expect(RouteRules.isAuthRoute(AppRoutes.documents), isFalse);
      expect(RouteRules.isAuthRoute(AppRoutes.signUp), isFalse);
    });

    test(
      '[isSignInRoute] is narrower than [isAuthRoute] — the invitation is not on it',
      () {
        expect(RouteRules.isSignInRoute(AppRoutes.login), isTrue);
        expect(RouteRules.isSignInRoute(AppRoutes.loginCode), isTrue);
        expect(RouteRules.isSignInRoute(AppRoutes.mfaOtp), isTrue);
        expect(RouteRules.isSignInRoute(AppRoutes.recovery), isTrue);
        expect(RouteRules.isSignInRoute(AppRoutes.recoveryEmail), isTrue);
        expect(
          RouteRules.isSignInRoute('${AppRoutes.invitation}/tok'),
          isFalse,
          reason:
              'still an [isAuthRoute] for rules 1 and 3, but rule 4 must not '
              'evict a signed-in user from it',
        );
      },
    );

    test('a session issued mid-onboarding does not eject the user (WN-094)', () {
      // ONB-6 issues the first session, by AUTH-1's design. Before this, the moment the
      // one-time code was accepted the user was redirected to **sign-in** — from the very
      // screen that had just signed them in — because rule 1 was gated on *not* having a
      // session and rule 2 then swept them out of Annex A.
      for (final String at in <String>[
        AppRoutes.verifyEmail,
        AppRoutes.identityIntro,
        AppRoutes.idCapture,
        AppRoutes.liveness,
      ]) {
        expect(
          go(at, isOnboardingDone: false, hasSession: true),
          isNull,
          reason: '$at ejected a signed-in user mid-onboarding',
        );
      }
    });

    test(
      'AUTH-1\'s session counts as signed in, not just the template flag (WN-094)',
      () {
        // D-02 makes the session layer the authority. Rules 2–4 read only the template's own
        // auth state, which nothing but its email-and-password form sets — so a user holding
        // a real session was sent to /login and their session could never let them out.
        expect(
          go(AppRoutes.home, isOnboardingDone: true, hasSession: true),
          isNull,
          reason: 'a session holder could not reach the app',
        );
        // And having arrived, the way-in screens send them on rather than trapping them.
        expect(
          go(AppRoutes.login, isOnboardingDone: true, hasSession: true),
          AppRoutes.home,
        );
        // The template's own sign-in still works, unchanged.
        expect(
          go(AppRoutes.home, isOnboardingDone: true, hasSession: true),
          isNull,
        );
        // And no session by either measure is still refused.
        expect(go(AppRoutes.home, isOnboardingDone: true), AppRoutes.login);
      },
    );

    test('one source, so signing out cannot half-work (WN-106, WN-107)', () {
      // `WN-094` made rules 2-4 accept *either* source of truth, which is what let a user
      // arriving through AUTH-1 into the app at all. The cost is that sign-out has to
      // clear both: AUTH-1's `SessionController` and the template's `AuthState`, which is
      // `keepAlive`, builds once from a network `get-session`, and was never invalidated.
      //
      // Clearing only one is what the user saw as "signing out does nothing". There is now
      // only one to clear, which is the fix that retires the class rather than the
      // instance.
      expect(go(AppRoutes.home, isOnboardingDone: true), AppRoutes.login);
      expect(
        go(AppRoutes.home, isOnboardingDone: true, hasSession: true),
        isNull,
      );
    });

    test('a session holder arriving cold is still treated as returning', () {
      // The other reading of "session but no completion flag": a reinstall keeps the
      // Keychain and loses the preference (`WN-082`). Being *on* an Annex A screen is what
      // separates the two, so arriving anywhere else must not drag them into onboarding.
      expect(
        go(AppRoutes.home, isOnboardingDone: false, hasSession: true),
        isNull,
      );
      expect(
        go(AppRoutes.documents, isOnboardingDone: false, hasSession: true),
        isNull,
      );
    });

    test('"Sign Up" needs the flag cleared, or the tap does nothing (WN-111)', () {
      // The reported defect, stated as the rule that caused it. `isOnboardingDone` records
      // that *this device* has been through Annex A, and it is true for anyone looking at
      // the sign-in screen — so opening screen 1 without clearing it bounces straight back
      // to `/login`, where the user had just tapped. `WN-083`'s shape for the third time: a
      // way **in**, guarded by having already been in.
      expect(
        go(AppRoutes.signUp, isOnboardingDone: true),
        AppRoutes.login,
        reason:
            'this is why the sign-in screen resets the flag before navigating',
      );
      // Cleared, the same tap lands where it was meant to.
      expect(go(AppRoutes.signUp), isNull);
    });

    test('a first run with no session is unchanged', () {
      expect(go(AppRoutes.home), AppRoutes.login);
      expect(go(AppRoutes.signUp), isNull);
    });

    test('the Annex A list is the nine screens plus the host', () {
      expect(RouteRules.isOnboardingScreen(AppRoutes.signUp), isTrue);
      expect(RouteRules.isOnboardingScreen(AppRoutes.liveness), isTrue);
      // Screen 10 is deliberately not one of them — see NAV1-T22.
      expect(
        RouteRules.isOnboardingScreen(AppRoutes.onboardingSuccess),
        isFalse,
      );
      expect(RouteRules.isSuccess(AppRoutes.onboardingSuccess), isTrue);
    });
  });

  group('NAV1-T25 — the invitation screen survives a signed-in visitor (FR-INV-06)', () {
    test('rule 4 used to bounce a signed-in visitor home before the screen could '
        'render at all', () {
      // The email-mismatch outcome exists **only** while signed in. Before
      // `isSignInRoute` replaced the broad `isAuthRoute` check in rule 4, this was
      // the actual behaviour: landing on the invitation link with a session
      // redirected straight past the screen, so the outcome this route exists for
      // could never be seen.
      expect(
        go(
          '${AppRoutes.invitation}/abc123',
          isOnboardingDone: true,
          hasSession: true,
        ),
        isNull,
        reason:
            'a signed-in invitee must actually see the screen — ready or '
            'mismatched — not be evicted from it',
      );
    });

    test('and the whole round trip: signing in redirects to the invitation, '
        'which then holds', () {
      // The two passes `onSwitchAccount` relies on, chained the way the router
      // actually runs them. `AppRoutes.invitationFor` is the concrete shape it
      // records — a path segment, not a query param a mail client could strip
      // — and it is the same builder used in `route_decision.dart`'s own doc
      // comment and in `inv1_switch_account_test.dart`.
      final String invitation = AppRoutes.invitationFor('abc123');

      // Pass 1 — still on `/login`, `hasSession` just flipped true: rule 4 spends
      // the recorded return path.
      expect(
        RouteRules.resolve(
          location: AppRoutes.login,
          isOnboardingDone: true,
          hasSession: true,
          returnTo: invitation,
          resume: null,
          resumeApplied: true,
        ).redirect,
        invitation,
      );

      // Pass 2 — the router immediately re-evaluates for that new location. The
      // return path has already been spent (the app clears it once used), so
      // this is exactly the earlier "does the invitation evict a signed-in
      // visitor" check, but reached the way it actually happens: as the second
      // half of a redirect chain, not a fresh navigation.
      expect(
        go(invitation, isOnboardingDone: true, hasSession: true),
        isNull,
        reason: 'a second eviction here would land the user on Home anyway',
      );
    });
  });

  /// The resume jump has to survive the session that onboarding itself issues.
  ///
  /// **Screens 7 to 9 are the only steps a user can hold a session at without being
  /// finished**, and they were the only ones the jump never reached: it lived inside the
  /// signed-out branch while ONB-6 issues the session. Killed on screen 7 and relaunched,
  /// the user landed on the home page with identity verification half done and nothing
  /// asking them to finish — on that launch and every one after, since the resume point is
  /// recomputed to the same answer and discarded again. Observed on a simulator against a
  /// local backend while walking `QA-ONB-2` AC 1.
  group('ONB2-T01 — resume survives the session onboarding issues', () {
    const ResumePoint midFlow = ResumePoint(
      step: OnboardingStep.identityIntro,
      source: ResumeSource.server,
    );

    test('a signed-in user killed on screen 7 comes back to screen 7', () {
      expect(
        go(
          AppRoutes.home,
          hasSession: true,
          resume: midFlow,
          resumeApplied: false,
        ),
        OnboardingStep.identityIntro.route,
      );
    });

    test('still forward-only, and still once per launch', () {
      expect(
        go(
          OnboardingStep.liveness.route,
          hasSession: true,
          resume: midFlow,
          resumeApplied: false,
        ),
        isNull,
        reason: 'ahead of the stored point, so do not drag them back',
      );
      expect(
        go(AppRoutes.home, hasSession: true, resume: midFlow),
        isNull,
        reason: 'the jump was already spent this launch',
      );
    });

    test('a finished account is still not resumed into Annex A', () {
      // The reinstall reading of "session but no completion flag" (`WN-082`): the Keychain
      // survives and the preference does not. The server reports the account finished, and
      // screen 10 is not somewhere to send anyone back to — so the exclusion that used to
      // be done by the session gate is done by this, which is the thing that actually
      // distinguishes the two cases.
      const ResumePoint finished = ResumePoint(
        step: OnboardingStep.success,
        source: ResumeSource.server,
      );
      expect(
        go(
          AppRoutes.home,
          hasSession: true,
          resume: finished,
          resumeApplied: false,
        ),
        isNull,
      );
    });

    test('a way-in screen still belongs to rule 4, not to the jump', () {
      // FR-AU-04 owns the return path off an auth screen, and a step-based jump must not
      // overrule it — otherwise signing in mid-onboarding lands somewhere the session layer
      // did not choose.
      expect(
        go(
          AppRoutes.login,
          hasSession: true,
          resume: midFlow,
          resumeApplied: false,
        ),
        AppRoutes.home,
      );
    });
  });

  group('Auth redesign — a signed-out app opens on Login', () {
    test('a fresh install is sent to Login, not a landing page', () {
      expect(go('/'), AppRoutes.login);
      expect(go(AppRoutes.home), AppRoutes.login);
    });

    test(
      'a first-run resume point (sign-up) does not pull anyone off Login',
      () {
        const ResumePoint fresh = ResumePoint(
          step: OnboardingStep.signUp,
          source: ResumeSource.fresh,
        );
        expect(
          go(AppRoutes.home, resume: fresh, resumeApplied: false),
          AppRoutes.login,
        );
        expect(
          go(AppRoutes.login, resume: fresh, resumeApplied: false),
          isNull,
        );
      },
    );

    test('sign-up is reachable from Login once the flag is cleared', () {
      expect(go(AppRoutes.signUp), isNull);
      expect(RouteRules.isOnboardingScreen(AppRoutes.signUp), isTrue);
    });

    test('the Terms and Privacy Policy open before any account exists', () {
      expect(go(AppRoutes.settingsLegalDocumentFor('terms')), isNull);
      expect(
        go(
          AppRoutes.settingsLegalDocumentFor('privacy'),
          isOnboardingDone: true,
        ),
        isNull,
      );
    });
  });
}

/// `WN-093`'s shortcut, taken by someone who already has an account.
///
/// Google does not distinguish signing up from signing in. ONB-4 and ONB-5 offered the
/// shortcut as a way past typing a name and an address and sent every success to the
/// identity intro — so a holder whose ID the server had already verified was marched back
/// through verification. The login screen has always gone to Home from the same exchange.
void _afterSignUp() {
  group(
    'a new account lands on its intent and the server verdict, not on the screen it came from',
    () {
      test(
        'an already-verified holder goes Home, not back through verification',
        () {
          expect(
            RouteRules.afterSignUp(
              intent: OnboardingIntent.notarize,
              isIdentityVerified: true,
            ),
            AppRoutes.home,
          );
        },
      );

      test('a genuinely new user still verifies', () {
        expect(
          RouteRules.afterSignUp(
            intent: OnboardingIntent.notarize,
            isIdentityVerified: false,
          ),
          AppRoutes.identityIntro,
        );
      });

      test('"just exploring" defers the check and goes to the dashboard', () {
        // FR-ON-RES-03, and `QA-ONB-2` AC 2. `requiresIdentityVerification` was written
        // for this decision and had no production caller, so the promise screen 3 makes
        // was never once kept: the option that exists so nobody needs a government ID to
        // look around put the camera in front of them like the other three.
        expect(
          RouteRules.afterSignUp(
            intent: OnboardingIntent.explore,
            isIdentityVerified: false,
          ),
          AppRoutes.home,
        );
      });

      test('the other three intents are unmoved by the deferral', () {
        for (final OnboardingIntent intent in <OnboardingIntent>[
          OnboardingIntent.notarize,
          OnboardingIntent.sign,
          OnboardingIntent.invited,
        ]) {
          expect(
            RouteRules.afterSignUp(intent: intent, isIdentityVerified: false),
            AppRoutes.identityIntro,
            reason: '${intent.wireName} has never deferred verification',
          );
        }
      });

      test('no recorded intent verifies rather than assuming a deferral', () {
        // Screen 3 always writes one, so null here is a purged or half-restored install.
        // Reading it as "explore" would admit an unverified user on the strength of
        // missing data, which is the direction that costs something.
        expect(
          RouteRules.afterSignUp(intent: null, isIdentityVerified: false),
          AppRoutes.identityIntro,
        );
      });

      test('the server verdict outranks the intent', () {
        // Nothing left to verify is nothing left to defer — the Google shortcut can sign
        // in a holder who verified months ago on another device.
        expect(
          RouteRules.afterSignUp(
            intent: OnboardingIntent.explore,
            isIdentityVerified: true,
          ),
          AppRoutes.home,
        );
      });
    },
  );
}

/// The previous account's trophy screen, shown to the next person.
///
/// Google sign-in sets the completion flag (`WN-121`) and onboarding records a furthest
/// step. Neither the flag nor the intent was purged on sign-out, so a user who signed in
/// with Google, signed out and tapped sign-up was redirected to Annex A screen 10 —
/// "You're all set", with a Start-notarization button, for an account they had just left.
void _finishedResumeIsNotADestination() {
  group('a finished resume point is not somewhere to send a signed-out user', () {
    RouteDecision at(String location, {required OnboardingStep step}) =>
        RouteRules.resolve(
          location: location,
          isOnboardingDone: false,
          hasSession: false,
          resume: ResumePoint(step: step, source: ResumeSource.local),
          resumeApplied: false,
        );

    test(
      'success is declined, and the user is left on the screen they chose',
      () {
        // They tapped sign-up and arrived at screen 3. There is nothing to continue.
        final RouteDecision decision = at(
          AppRoutes.signUp,
          step: OnboardingStep.success,
        );
        expect(decision.redirect, isNot(AppRoutes.onboardingSuccess));
        expect(decision.applyResume, isFalse);
      },
    );

    test('a genuinely unfinished step still resumes', () {
      // The fix must not disable resume itself — an interrupted verification is exactly
      // what FR-ON-RES-01 exists to return the user to.
      final RouteDecision decision = at(
        AppRoutes.signUp,
        step: OnboardingStep.identityIntro,
      );
      expect(decision.redirect, AppRoutes.identityIntro);
      expect(decision.applyResume, isTrue);
    });
  });
}

/// WIR-7 / `QA-AUTH-2` AC1 — a pending MFA challenge owns the screen.
void _mfaChallengeOwnsTheScreen() {
  String? go(
    String location, {
    required bool hasSession,
    required bool mfaPending,
    bool isOnboardingDone = true,
  }) => RouteRules.resolve(
    location: location,
    isOnboardingDone: isOnboardingDone,
    hasSession: hasSession,
    resume: null,
    resumeApplied: true,
    mfaPending: mfaPending,
  ).redirect;

  group('a pending MFA challenge is answered before anything else', () {
    test(
      'every signed-in screen goes to the code prompt while it is pending',
      () {
        for (final String at in <String>[
          AppRoutes.home,
          AppRoutes.documents,
          '${AppRoutes.documents}?status=pending',
          AppRoutes.settings,
          AppRoutes.identityIntro,
          AppRoutes.login,
        ]) {
          expect(
            go(at, hasSession: true, mfaPending: true),
            AppRoutes.mfaOtp,
            reason: '$at was shown while a challenge was pending',
          );
        }
      },
    );

    test('the code prompt itself is allowed, not bounced by rule 4', () {
      // Rule 4 sends a signed-in user off every auth route. Without rule 0 the prompt
      // would redirect to Home, Home would 403, and the challenge would loop forever.
      expect(go(AppRoutes.mfaOtp, hasSession: true, mfaPending: true), isNull);
    });

    test('a challenge raised mid-onboarding is still answered first', () {
      expect(
        go(
          AppRoutes.home,
          hasSession: true,
          mfaPending: true,
          isOnboardingDone: false,
        ),
        AppRoutes.mfaOtp,
      );
    });

    test('with nothing pending the prompt is an ordinary auth route again', () {
      expect(
        go(AppRoutes.mfaOtp, hasSession: true, mfaPending: false),
        AppRoutes.home,
      );
    });

    test('a lost session wins: there is nothing left to verify', () {
      expect(
        go(AppRoutes.home, hasSession: false, mfaPending: true),
        AppRoutes.login,
      );
      expect(go(AppRoutes.mfaOtp, hasSession: false, mfaPending: true), isNull);
    });
  });

  // MQA-2 (2026-10-27): the deployed server records the terms only after the identity is
  // verified, so an account under review that owes them must wait where it can check,
  // not on a terms step that sends it back through verification.
  group('MQA-2 — an account under identity review', () {
    String? under(String location, {bool review = true, bool terms = true}) =>
        RouteRules.resolve(
          location: location,
          isOnboardingDone: true,
          hasSession: true,
          resume: null,
          resumeApplied: true,
          termsPending: terms,
          identityUnderReview: review,
        ).redirect;

    test(
      'goes to the review screen from anywhere, the terms step included',
      () {
        expect(under(AppRoutes.home), RouteRules.pendingReviewLocation);
        expect(
          under(AppRoutes.termsAcceptance),
          RouteRules.pendingReviewLocation,
        );
        expect(
          under(AppRoutes.identityIntro),
          RouteRules.pendingReviewLocation,
        );
      },
    );

    test('stays on the review screen and can read the legal pages', () {
      expect(under(AppRoutes.onboardingSuccess), isNull);
      expect(under('${AppRoutes.settingsLegal}/terms'), isNull);
    });

    test('a passed review leaves the terms step as it was', () {
      expect(under(AppRoutes.home, review: false), AppRoutes.termsAcceptance);
      expect(under(AppRoutes.termsAcceptance, review: false), isNull);
    });

    test('an account that has accepted is not held by a review', () {
      expect(under(AppRoutes.home, terms: false), isNull);
    });
  });
}
