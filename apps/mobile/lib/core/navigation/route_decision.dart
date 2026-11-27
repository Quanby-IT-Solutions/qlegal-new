import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/domain/onboarding_resume.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';

/// What the router should do about one navigation.
///
/// [redirect] is `null` to allow the navigation. [applyResume] reports that the one-shot
/// resume jump has been spent, which the router latches — it is returned rather than
/// mutated so this decision stays a function of its inputs.
typedef RouteDecision = ({String? redirect, bool applyResume});

/// The redirect rules, as a pure function (`WN-083`).
///
/// **Extracted because the closure form was untestable, and two defects lived in it.**
/// `createRouter`'s `redirect` reads four providers and mutates a captured flag, so the
/// only way to exercise it was to build the whole app — which no test did. Both ONB-1's
/// unreachable sign-in entry (`WN-082`) and the auth-route bounce this note records were
/// found by a user tapping the screen, not by the 1,700 tests around them.
///
/// Everything the rules depend on is now an argument, so every combination can be asserted
/// directly. The router keeps the provider reads and the latch; the *decision* lives here.
abstract final class RouteRules {
  /// The path part of a location, without a query string or fragment.
  ///
  /// `GoRouterState.matchedLocation` already excludes both, so in production this changes
  /// nothing. It is here because the rules must not *depend* on that: ONB-5 hands the
  /// address across as `/login?email=…`, and a classification that silently stopped
  /// matching if a caller ever passed `state.uri` instead would fail exactly the way
  /// `WN-083` did — quietly, on the screen someone is stuck on.
  static String path(String location) {
    final int cut = location.indexOf(RegExp(r'[?#]'));
    return cut == -1 ? location : location.substring(0, cut);
  }

  /// The Annex A screens. Reaching one of these while onboarding is unfinished is normal —
  /// including by going **back**, which is why the rule leaves the user where they are
  /// rather than dragging them to their furthest point (SF-21).
  static bool isOnboardingScreen(String location) {
    final String at = path(location);
    return at == AppRoutes.welcome ||
        at == AppRoutes.howItWorks ||
        at == AppRoutes.chooseOption ||
        at == AppRoutes.yourName ||
        at == AppRoutes.yourEmail ||
        at == AppRoutes.verifyEmail ||
        at == AppRoutes.identityIntro ||
        at == AppRoutes.idCapture ||
        at == AppRoutes.liveness;
  }

  /// The routes that exist to get somebody **in**.
  ///
  /// Each one's ticket says in so many words that it must never be guarded: AUTH-2's OTP
  /// is part of signing in; AUTH-3's recovery is reached *because* the user cannot sign in;
  /// INV-1's invitee may have no account at all. Rule 1 used to guard all of them anyway.
  static bool isAuthRoute(String location) {
    final String at = path(location);
    return at == AppRoutes.login ||
        // **Matched explicitly, because this list is exact-equality.** `/login/code` is a
        // child path, and a `startsWith(login)` shortcut here would also swallow any future
        // route under `/login` that is *not* an auth screen. Listing it is the third time
        // this list has been the reason a tap appeared to do nothing (`WN-083`, `WN-089`).
        at == AppRoutes.loginCode ||
        at == AppRoutes.mfaOtp ||
        at == AppRoutes.recovery ||
        at == AppRoutes.recoveryEmail ||
        // MQA-13 V: the support message form, reached *because* sign-in keeps failing
        // (SF-29's banner, the signed-out help sheet). Guarding it sent that user to
        // Welcome. Not in [isSignInRoute]: a signed-in user may use it too.
        at == AppRoutes.supportMessage ||
        at.startsWith(AppRoutes.invitation);
  }

  /// The ways in that a signed-in user has no reason to be on — rule 4's set.
  ///
  /// **Narrower than [isAuthRoute] on purpose.** Rules 1 and 3 need the invitation route in
  /// [isAuthRoute] so a signed-out invitee can still open it — but rule 4 used to read the
  /// same broad set to decide who gets evicted, and that folded the invitation in too: a
  /// **signed-in** invitee landing on `/invitation/:token` was redirected to `returnTo ??
  /// home` before the screen could render, so FR-INV-06's `emailMismatch` outcome — which
  /// exists *only* while signed in — could never actually be seen. A user sent to sign in
  /// as the invited account and returned here afterward would hit the identical wall a
  /// second time, which is what this rule change was written to fix. Sign-in and its
  /// dependents are still evicted; the invitation is content, not a way in, and stays.
  static bool isSignInRoute(String location) {
    final String at = path(location);
    return at == AppRoutes.login ||
        at == AppRoutes.loginCode ||
        at == AppRoutes.mfaOtp ||
        at == AppRoutes.recovery ||
        at == AppRoutes.recoveryEmail;
  }

  /// The identity screens — and the ones that **outlive onboarding** (`WN-126`).
  ///
  /// They are Annex A screens 7–9, so rule 1 must treat them as onboarding. They are also
  /// the only Annex A screens a user is *meant* to return to long after onboarding is done,
  /// and rule 2 sent every such return straight to the home page.
  ///
  /// Two documented paths need this and neither worked:
  ///
  /// - **FR-ON-RES-03's deferred verification.** "Just exploring" defers identity checks;
  ///   `DeferredVerification.entryStep` is `identityIntro` precisely so a user comes back to
  ///   screen 7 rather than restarting from screen 1 — the "restart from zero" that
  ///   ticket's problem statement is written against. Once they finished onboarding the
  ///   completion flag was set, so that entry step redirected home and the contract was
  ///   dead on arrival.
  /// - **Settings' "Verify my identity"** (`setProfileVerify`), and the re-verification a
  ///   legal-name change warns about (`setLegalNameWarning`).
  ///
  /// The symptom is the one this file has now produced four times: a tap that appears to do
  /// nothing (`WN-082`, `WN-083`, `WN-089`). A control that cannot reach its destination is
  /// indistinguishable from a broken one.
  static bool isIdentityScreen(String location) {
    final String at = path(location);
    return at == AppRoutes.identityIntro ||
        at == AppRoutes.idCapture ||
        at == AppRoutes.liveness;
  }

  /// Where onboarding hands a new account off, once it has an address and a session.
  ///
  /// **Three doors, one rule.** Screen 6 arrives here after an emailed code; screens 4 and
  /// 5 arrive after the Google shortcut. Each used to answer for itself, and they answered
  /// differently — which is how the two defects below came to live side by side.
  ///
  /// **"Just exploring" defers identity verification, and nothing read that** (`QA-ONB-2`
  /// AC 2). FR-ON-RES-03 is explicit, and [OnboardingIntent.requiresIdentityVerification]
  /// was written, tested and never called from production code: screen 6 pushed *every*
  /// user to screen 7, so the one option promising a look around without a government ID
  /// demanded one exactly like the other three. [DeferredVerification] and NAV-1's
  /// verification-required sheet were both built against a state no user could reach.
  ///
  /// **Google does not distinguish signing up from signing in, and this code did**
  /// (`WN-093`). ONB-4 and ONB-5 offer the shortcut as a way to skip typing a name and an
  /// address, so both sent every success straight to ONB-7. But the same Google account
  /// signs an *existing* holder in just as well, and a user whose ID the server had already
  /// verified was marched back through verification with no way past it. The login screen
  /// has always got this right and goes to Home; the two signup screens did not.
  ///
  /// [isIdentityVerified] is the server's verdict and it outranks the intent: a holder with
  /// nothing left to verify has nothing left to defer. It is never an inference from having
  /// finished onboarding — that inference is `WN-130`, and it let unverified users into the
  /// notarisation flow. Unknown counts as unverified, because sending a verified user
  /// through one extra screen is a nuisance and admitting an unverified one is the failure
  /// this whole step exists to prevent.
  ///
  /// **[intent] is required rather than defaulted on purpose.** A default would let a
  /// fourth caller inherit the old behaviour silently, which is exactly how screens 4 and 5
  /// came to disagree with screen 6 in the first place.
  static String afterSignUp({
    required OnboardingIntent? intent,
    required bool isIdentityVerified,
  }) {
    if (isIdentityVerified) return AppRoutes.home;
    // No recorded intent is not a deferral. Screen 3 always writes one, so null here is a
    // purged or half-restored install — and the safe direction is the one that asks.
    if (intent != null && !intent.requiresIdentityVerification) {
      return IntentDestination.forIntent(intent);
    }
    return AppRoutes.identityIntro;
  }

  /// Where an account that owes the Terms and Privacy acceptance may be (SHIP-13).
  ///
  /// The step itself, and what the server's `PlatformEntryGuard` leaves open for it to
  /// work: Annex A and identity verification (the step sends a user to verification when the
  /// server will not record the acceptance until it is done), the email code step, and the
  /// legal documents the step links to. Everything else waits.
  static bool isTermsStepOrDependency(String location) {
    final String at = path(location);
    return at == AppRoutes.termsAcceptance ||
        at == AppRoutes.confirmEmail ||
        at.startsWith(AppRoutes.settingsLegal) ||
        isOnboardingScreen(location) ||
        isSuccess(location);
  }

  /// ONB-10, which is an onboarding route for rule 1 — a user who has just finished must
  /// not be bounced back to screen 1 — but deliberately not for rule 2, whose single
  /// destination would override screen 10's intent-dependent hand-off (AC 4).
  /// The review screen: screen 10 with the pending outcome (MQA-2).
  static const String pendingReviewLocation =
      '${AppRoutes.onboardingSuccess}?outcome=${AppRoutes.pendingReviewOutcome}';

  static bool isSuccess(String location) =>
      path(location) == AppRoutes.onboardingSuccess;

  static RouteDecision resolve({
    required String location,
    required bool isOnboardingDone,
    required bool hasSession,

    /// Where expiry interrupted the user, if it did (FR-AU-04, `WN-120`). Null when there
    /// is nothing to return to, which is the ordinary case.
    String? returnTo,
    required ResumePoint? resume,
    required bool resumeApplied,
    bool mfaPending = false,

    /// The profile says this account still owes the Terms and Privacy acceptance
    /// (SHIP-13). False while the profile is unknown.
    bool termsPending = false,

    /// A person is reviewing this account's identity (MQA-2).
    bool identityUnderReview = false,
  }) {
    const RouteDecision allow = (redirect: null, applyResume: false);
    // 0. WIR-7 — a pending MFA challenge owns the screen. The interceptor raised it from
    // wherever the user was; until the code is entered every protected request answers
    // 403, so any other screen is a spinner or a false "offline" (`QA-AUTH-2` F3). Above
    // every other rule on purpose: rule 4 would bounce a signed-in user off
    // `/login/verify`, and rule 1 does not know what a challenge is. A lost session wins
    // over a pending challenge, because there is nothing left to verify.
    if (hasSession && mfaPending) {
      return path(location) == AppRoutes.mfaOtp
          ? allow
          : (redirect: AppRoutes.mfaOtp, applyResume: false);
    }
    // 0b. SHIP-13 — an account that has not accepted the Terms and Privacy Policy sees that
    // step before anything else. The server refuses every other call anyway (`403 Terms
    // acceptance required`), so a screen behind this would only be a spinner and an error.
    // Below the MFA rule, which owns the screen while a challenge is open, and above the
    // onboarding rules, which would otherwise send the user home.
    // **Under review, the account waits on the review screen** (MQA-2). The deployed
    // server records the terms only once the identity is verified and refuses everything
    // else until then, so the terms step could only send the user back through
    // verification; the review screen offers "Check again", and its legal pages stay
    // readable.
    if (hasSession && termsPending && identityUnderReview) {
      return isSuccess(location) ||
              path(location).startsWith(AppRoutes.settingsLegal)
          ? allow
          : (redirect: pendingReviewLocation, applyResume: false);
    }
    if (hasSession && termsPending && !isTermsStepOrDependency(location)) {
      return (redirect: AppRoutes.termsAcceptance, applyResume: false);
    }
    final bool onOnboardingScreen = isOnboardingScreen(location);
    final bool onSuccess = isSuccess(location);
    final bool onAuthRoute = isAuthRoute(location);

    // 1. ONB-1 / FR-GEN-07 — a returning user with a valid session never sees onboarding
    // again. Read from AUTH-1's session layer rather than the template auth state: two
    // sources of truth about whether someone is signed in is how a user ends up
    // half-authenticated.
    if (!isOnboardingDone) {
      // **The way out of onboarding is not guarded by onboarding** (`WN-083`).
      //
      // Checked first, and before the resume jump: a user who has just tapped "Sign in"
      // must not be pulled back to their furthest onboarding step either. Without this the
      // sign-in entry on screen 1, ONB-5's "Sign in instead", AUTH-3's recovery and INV-1's
      // invitation link all bounce silently to Welcome — the tap appearing to do nothing.
      // **Only while they still need one** (`WN-117`).
      //
      // `hasSession` is the difference between "on the way in" and "already in". Without
      // it this allowance, which exists so a way-in screen is reachable, also pinned the
      // user to it the moment they succeeded: signing in on `/login` left them on `/login`,
      // because rule 4 — the rule that sends a signed-in user off a way-in screen — was
      // never reached.
      //
      // Reachable via any path that clears the completion flag, which "Sign Up" now does
      // (`WN-111`), and on a fresh install signing in from Annex A screen 1.
      if (onAuthRoute && !hasSession) return allow;

      // FR-ON-RES-01 / AC-F-04 — the one resume jump of this launch.
      //
      // **Not only while signed out** (`QA-ONB-2`). ONB-6 issues the first session, so
      // screens 7 to 9 are the only steps a user can be at while holding one and not being
      // finished — and while this jump sat inside the signed-out branch below, those were
      // exactly the steps it never reached. Killed on screen 7 and relaunched, the user
      // landed on the home page with identity verification half done and nothing asking
      // them to finish it, on that launch and every one after: the resume point is resolved
      // correctly each time and discarded each time.
      //
      // **Finished is not somewhere to resume to** (`WN-121`-adjacent).
      //
      // `OnboardingResume` reports `success` whenever the server says the account is done,
      // which is right for the user who owns it. Annex A screen 10 shows "You're all set"
      // and a Start-notarization button: for a signed-out user that is a congratulations
      // screen belonging to whoever used the handset last, and for a signed-in one it is a
      // screen they have already been handed off from. The end is declined for both — and
      // it is this exclusion, not the session, that separates a reinstall which still has
      // progress from one that is finished (`WN-082`).
      //
      // A signed-in user on a way-in screen is left to rule 4, which owns FR-AU-04's return
      // path. A step-based jump must not overrule what the session layer chose.
      if (!resumeApplied &&
          resume != null &&
          resume.step != OnboardingStep.success &&
          !(hasSession && onAuthRoute)) {
        final OnboardingStep? here = OnboardingStep.forRoute(path(location));
        // Only ever forward. A user quick enough to tap through before the vault read
        // returns is *ahead* of their stored point, and pulling them back would undo a
        // step they just took.
        if (here == null || resume.step.isAtOrAfter(here)) {
          return (
            redirect: path(location) == resume.route ? null : resume.route,
            applyResume: true,
          );
        }
        return (redirect: null, applyResume: true);
      }

      if (!hasSession) {
        // Already somewhere in Annex A — leave them there.
        if (onOnboardingScreen || onSuccess) return allow;

        // Still resolving: screen 1 is where an unplaced user waits, and where a first run
        // genuinely belongs — so the wait costs nothing when the answer is "start at the
        // beginning".
        return (redirect: AppRoutes.welcome, applyResume: false);
      }

      // **A session issued *during* onboarding must not eject the user from the flow that
      // issued it** (`WN-094`).
      //
      // This branch did not exist while onboarding could not create an account. It can
      // now: AUTH-1 specifies that "email verification issues a session", so from ONB-6
      // onwards a user is mid-flow *and* signed in. Under the old condition that combination
      // fell straight through to rule 2, which sent them to sign-in from the very screen
      // that had just signed them in — and, with the template flag set instead, to the home
      // page with identity verification skipped.
      //
      // Being **on an Annex A screen** is what distinguishes the two readings of "session
      // but no local flag". Here the user is in the flow, so they continue.
      if (onOnboardingScreen || onSuccess) return allow;

      // Not in the flow, holding a session, with no completion flag: a returning user whose
      // local preference was lost — a reinstall keeps the Keychain but not the flag
      // (`WN-082`). Rules 2–4 place them, which is the behaviour that has always applied to
      // a session-holder arriving cold.
    }

    // **One source of truth** (`WN-107`).
    //
    // D-02 makes AUTH-1's session layer the authority, and `hasSession` is that layer.
    // There used to be a second — the template's own cookie-backed auth state — and the two
    // had to be kept in step by every operation that touched either. Each place they could
    // disagree became its own defect: `WN-094` read only the template's and locked out
    // everyone who arrived through AUTH-1; `WN-106` cleared only AUTH-1's and could not
    // sign anybody out. Sign-in now goes through AUTH-1, so there is nothing left to
    // reconcile.
    final bool signedIn = hasSession;

    // 2. Done with onboarding but still on an onboarding page → move on.
    if (onSuccess) return allow;
    if (onOnboardingScreen) {
      // **Identity verification outlives onboarding** — see [isIdentityScreen]. A
      // signed-in user arriving here has been sent by Settings, by a legal-name change, or
      // by FR-ON-RES-03's deferred-verification hand-off, and each of those is a
      // deliberate return rather than a stale onboarding page to be swept off.
      if (signedIn && isIdentityScreen(location)) return allow;

      return (
        redirect: signedIn ? AppRoutes.home : AppRoutes.login,
        applyResume: false,
      );
    }

    // 3. Not authenticated → the way in, unless already on one of its screens.
    if (!signedIn) {
      return (
        redirect: onAuthRoute ? null : AppRoutes.login,
        applyResume: false,
      );
    }

    // 4. Authenticated but on a way-in screen → back to where they were, or home.
    //
    // **FR-AU-04's second half.** The criterion is "after success, back to the prior context
    // with in-progress data preserved" — and until `WN-120` this always said `home`, so a
    // session that expired mid-task returned the user to the front page having lost their
    // place, which is the outcome the criterion exists to prevent.
    //
    // **[isSignInRoute], not [onAuthRoute]** — see its doc comment. The invitation route
    // needs the broader set for rules 1 and 3; it must not be evicted here.
    if (isSignInRoute(location)) {
      return (redirect: returnTo ?? AppRoutes.home, applyResume: false);
    }

    return allow;
  }
}
