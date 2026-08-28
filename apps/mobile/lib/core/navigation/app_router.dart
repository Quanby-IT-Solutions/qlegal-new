import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';
import 'package:mobile/features/auth/presentation/screens/register_screen.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/feature_gate.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/onboarding_screen.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/choose_option_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/how_it_works_screen.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/features/auth/presentation/screens/otp_route.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/home/presentation/screens/home_route.dart';
import 'package:mobile/features/auth/presentation/screens/recovery_route.dart';
import 'package:mobile/features/onboarding/domain/onboarding_resume.dart';
import 'package:mobile/features/invitation/presentation/screens/invitation_route.dart';
import 'package:mobile/features/payment/presentation/screens/payment_route.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/signing/presentation/screens/signing_holding_screen.dart';
import 'package:mobile/features/request/presentation/screens/booking_invite_route.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/welcome_screen.dart';

part 'app_router.g.dart';

/// Named route paths used across the app.
class AppRoutes {
  AppRoutes._();

  static const onboarding = '/onboarding';

  /// ONB-1 — Annex A screen 1. The first screen a user without a session sees.
  static const welcome = '/onboarding/welcome';

  /// ONB-2 — Annex A screen 2.
  static const howItWorks = '/onboarding/how-it-works';

  /// ONB-3 — Annex A screen 3.
  static const chooseOption = '/onboarding/choose-option';

  /// ONB-4 — Annex A screen 4.
  static const yourName = '/onboarding/your-name';

  /// ONB-5 — Annex A screen 5.
  static const yourEmail = '/onboarding/your-email';

  /// ONB-6 — Annex A screen 6.
  static const verifyEmail = '/onboarding/verify-email';

  /// ONB-7 — Annex A screen 7. Registered by ONB-11 so a resume can land on it; the
  /// screen and its held provider belong to ONB-7 (`R-04`).
  static const identityIntro = '/onboarding/identity';

  /// ONB-8 — Annex A screen 8.
  static const idCapture = '/onboarding/id-capture';

  /// ONB-9 — Annex A screen 9.
  static const liveness = '/onboarding/liveness';

  /// ONB-10 — Annex A screen 10. Reached with `?outcome=pending` when a human still has
  /// to look; the query carries it so a resumed launch lands in the right state rather
  /// than congratulating someone whose review is still open (ONB-11).
  static const onboardingSuccess = '/onboarding/success';

  /// The value of `outcome` that selects the pending-review state.
  static const pendingReviewOutcome = 'pending';

  /// REQ-1 — the notarisation request wizard. Matches `IntentDestination.notarizeRoute`,
  /// which ONB-3 reserved and ONB-10 has been routing to.
  static const requestWizard = '/request/new';

  /// VID-1 — the pre-join lobby for a notarial session.
  static const sessionLobby = '/session/lobby';

  /// VID-2 — the live notarial session.
  static const sessionLive = '/session/live';

  /// INV-1 — an invitation opened from a link. The token is a path parameter, so a
  /// universal link maps to a route without a query string a mail client might strip.
  static const invitation = '/invitation';

  /// INV-1 — the resolved form, with the token.
  static const invitationWithToken = '/invitation/:token';

  /// SGN-1 — onboarding intent (b). Matches `IntentDestination.signRoute`, which ONB-3
  /// reserved so the mapping could be proven before the flow existed.
  static const signing = '/sign';

  /// REQ-2 — payment for a notarisation request.
  static const requestPayment = '/request/payment';

  /// WIR-14 — the notary's quote for one appointment, and the two ways out of it.
  static const requestQuote = '/request/quote/:id';

  static String requestQuoteFor(String appointmentId) =>
      '/request/quote/$appointmentId';

  /// WIR-5 — a notary's booking link. **Not INV-1's signer invitation**: this is a link a
  /// notary shares so clients can book with them, which is the opposite direction (`WN-048`).
  static const bookingInvite = '/book/:token';

  /// SET-1 — Settings, and the three screens it leads to.
  static const settings = '/settings';
  static const settingsLanguage = '/settings/language';
  static const settingsNotifications = '/settings/notifications';
  static const settingsPrivacy = '/settings/privacy';

  /// DEL-1 — Annex A-2 screen 9, the completion screen.
  static const deliveryCompleted = '/document/completed';

  /// DEL-1 — the notarized document with its notarial details and verification reference.
  /// Also NOT-1's deep-link target for "your document is ready".
  static const notarizedDocument = '/document/notarized';

  /// AUTH-3 — the "Can't get in?" chooser (FR-AU-07).
  static const recovery = '/login/recovery';

  /// AUTH-3 — reset by email.
  static const recoveryEmail = '/login/recovery/email';

  /// AUTH-2 — the OTP challenge. Its own route rather than a dialog over sign-in: AC 1
  /// requires the screen to be single-purpose, and a modal keeps the form behind it in the
  /// semantics tree for a screen reader to wander back into.
  static const mfaOtp = '/login/verify';

  static const login = '/login';
  static const register = '/register';

  /// NAV-1 — Annex A-2 screen 1. Where intent (d) lands, and the shell's first tab.
  static const home = '/';

  /// NAV-1 — the Documents tab. DOC-2 owns the list; NAV-1 owns the destination.
  static const documents = '/documents';

  /// NAV-1 — the Notifications tab. NOT-1 owns the content.
  static const notifications = '/notifications';

  /// NAV-1 — the Help tab. SUP-1 owns the content.
  static const help = '/help';
}

/// Provides the [GoRouter] instance configured with redirect logic
/// based on onboarding and authentication state.
///
/// Uses [refreshListenable] so the **same** GoRouter instance re-evaluates
/// its redirect whenever auth or onboarding state changes, instead of
/// recreating the router (which would not trigger a navigation).
@Riverpod(keepAlive: true)
GoRouter appRouter(Ref ref) {
  // A notifier that fires whenever auth or onboarding state changes,
  // telling GoRouter to re-run its redirect callback.
  final refreshNotifier = ValueNotifier<int>(0);

  ref.listen(authStateProvider, (_, _) {
    refreshNotifier.value++;
  });
  ref.listen(hasCompletedOnboardingProvider, (_, _) {
    refreshNotifier.value++;
  });
  // AUTH-1: expiry, sign-out and session issuance all re-run the redirect, so a session
  // ending mid-task moves the user without a screen having to notice.
  ref.listen(hasValidSessionProvider, (_, _) {
    refreshNotifier.value++;
  });

  // ONB-11: the resume point is resolved asynchronously — the vault read is a platform
  // channel and the server call is a network hop. Re-running the redirect when it lands is
  // what turns "screen 1 for a moment, then screen 6" into landing on screen 6.
  ref.listen(onboardingResumeControllerProvider, (_, _) {
    refreshNotifier.value++;
  });

  // ONB-11 — the resume redirect fires **once**, when the resolved point arrives.
  //
  // Without this the redirect would be self-defeating: the first pass (before the vault
  // read and the server call return) has no resume point, so it parks the user on screen
  // 1 — and screen 1 is an Annex A route, which the "leave them where they are" branch
  // then protects from every later pass. The user would be pinned to the screen they were
  // parked on while the answer sat unused.
  bool resumeApplied = false;

  final router = GoRouter(
    initialLocation: AppRoutes.home,
    debugLogDiagnostics: true,
    refreshListenable: refreshNotifier,
    redirect: (context, state) {
      // ONB-11 / FR-ON-RES-01 — every arrival at an Annex A screen is recorded as the
      // furthest point reached. Done here rather than per screen for the reason FND-4
      // gives for the support context: a screen that forgets is a user who loses their
      // place, and the forgetting is invisible until someone's battery dies.
      _recordOnboardingStep(ref, state.matchedLocation);

      final isOnboardingDone = ref.read(hasCompletedOnboardingProvider);
      final authState = ref.read(authStateProvider);
      final isAuthenticated = !authState.isLoading && authState.value != null;
      final hasSession = ref.read(hasValidSessionProvider);
      final isOnWelcome =
          state.matchedLocation == AppRoutes.welcome ||
          state.matchedLocation == AppRoutes.howItWorks ||
          state.matchedLocation == AppRoutes.chooseOption ||
          state.matchedLocation == AppRoutes.yourName ||
          state.matchedLocation == AppRoutes.yourEmail ||
          state.matchedLocation == AppRoutes.verifyEmail ||
          state.matchedLocation == AppRoutes.identityIntro ||
          state.matchedLocation == AppRoutes.idCapture ||
          state.matchedLocation == AppRoutes.liveness;
      // ONB-10 is an onboarding route for rule 1 — a user who has just finished must not
      // be bounced back to screen 1 — but deliberately not for rule 2. Rule 2 sends every
      // onboarding page to a single destination, and screen 10's whole contract (AC 4) is
      // that the destination depends on the intent. The screen performs its own hand-off.
      final isOnSuccess = state.matchedLocation == AppRoutes.onboardingSuccess;
      final isOnOnboarding = state.matchedLocation == AppRoutes.onboarding;
      final isOnLogin = state.matchedLocation == AppRoutes.login;
      final isOnRegister = state.matchedLocation == AppRoutes.register;
      // AUTH-2: the OTP challenge is part of signing in, so it sits with login and
      // register. Treating it as a guarded route would redirect the user away from the
      // screen that is trying to authenticate them.
      final isOnMfa = state.matchedLocation == AppRoutes.mfaOtp;
      // AUTH-3: recovery is reached *because* the user cannot sign in, so it must never
      // be guarded — a redirect to login from the screen that exists to get them past
      // login is the dead end SF-26 prohibits, at the worst possible moment.
      final isOnRecovery =
          state.matchedLocation == AppRoutes.recovery ||
          state.matchedLocation == AppRoutes.recoveryEmail;
      // INV-1 / FR-INV-03: an invitee may have no account at all — that is the journey.
      // Guarding this route would redirect the very user it exists to serve.
      final isOnInvitation = state.matchedLocation.startsWith(
        AppRoutes.invitation,
      );
      final isOnAuthRoute =
          isOnLogin ||
          isOnRegister ||
          isOnMfa ||
          isOnRecovery ||
          isOnInvitation;

      // 1. ONB-1 / FR-GEN-07 — a returning user with a valid session never sees
      // onboarding again. Read from AUTH-1's session layer rather than from the template
      // auth state: D-02 makes that notifier the one thing guarded routes consult, and
      // two sources of truth about whether someone is signed in is how a user ends up
      // half-authenticated.
      if (!isOnboardingDone && !hasSession) {
        final ResumePoint? resume = ref
            .read(onboardingResumeControllerProvider)
            .value;

        // FR-ON-RES-01 / AC-F-04 — the one resume jump of this launch.
        if (!resumeApplied && resume != null) {
          resumeApplied = true;
          final OnboardingStep? here = OnboardingStep.forRoute(
            state.matchedLocation,
          );
          // Only ever forward. A user quick enough to tap through before the vault read
          // returns is *ahead* of their stored point, and pulling them back to it would
          // undo a step they just took.
          if (here == null || resume.step.isAtOrAfter(here)) {
            return state.matchedLocation == resume.route ? null : resume.route;
          }
          return null;
        }

        // Already somewhere in Annex A — leave them there. Back navigation through the
        // flow is normal, and a redirect that dragged the user forward to their furthest
        // point every time they tapped Back would make the flow one-way (SF-21).
        if (isOnWelcome || isOnOnboarding || isOnSuccess) return null;

        // Still resolving: screen 1 is where an unplaced user waits, and it is also where
        // a first run genuinely belongs — so the wait costs nothing when the answer is
        // "start at the beginning".
        return AppRoutes.welcome;
      }

      // 2. Done with onboarding but still on an onboarding page → move on
      if (isOnSuccess) return null;
      if (isOnOnboarding || isOnWelcome) {
        return isAuthenticated ? AppRoutes.home : AppRoutes.login;
      }

      // 3. Not authenticated → force login (except register)
      if (!isAuthenticated) {
        return isOnAuthRoute ? null : AppRoutes.login;
      }

      // 4. Authenticated but on auth route → go home
      if (isOnAuthRoute) {
        return AppRoutes.home;
      }

      return null;
    },
    routes: [
      GoRoute(
        path: AppRoutes.welcome,
        name: AppRoutes.welcome,
        builder: (context, state) => WelcomeScreen(
          onGetStarted: () => context.go(AppRoutes.howItWorks),
          // AUTH-1 owns the sign-in flow; ONB-1 owns only the entry to it.
          onSignIn: () => context.go(AppRoutes.login),
          // **Always shown, and the condition it replaced was unsatisfiable.**
          //
          // AC 4 scopes this entry to "a returning user without a session", and it was
          // gated on `hasCompletedOnboardingProvider` to express that. But on a fresh
          // install the app **cannot tell** a returning user from a new one — the flag is
          // a local preference, so a reinstall or a new handset reads false for someone
          // who has had an account for a year. Worse, the flag being true is exactly the
          // state in which rule 2 above redirects Welcome to `/login` before this builder
          // runs, so the control appeared only where it could never be seen and was hidden
          // wherever the user was actually stuck (`WN-082`).
          //
          // The costs are not symmetric. A first-time user ignores a subordinate link; a
          // returning user without one walks five screens or — as ONB-1's own AC 4 note
          // warns — "makes a second account".
          showSignIn: true,
        ),
      ),
      GoRoute(
        path: AppRoutes.howItWorks,
        name: AppRoutes.howItWorks,
        builder: (context, state) => HowItWorksScreen(
          onContinue: () => context.go(AppRoutes.chooseOption),
          // SF-21: back returns to screen 1 with nothing lost — this screen collects no
          // input, so "nothing lost" is a property of the screen rather than of a guard.
          onBack: () => context.go(AppRoutes.welcome),
        ),
      ),
      GoRoute(
        path: AppRoutes.chooseOption,
        name: AppRoutes.chooseOption,
        builder: (context, state) => Consumer(
          builder: (context, ref, _) => ChooseOptionScreen(
            selected: ref.watch(onboardingIntentControllerProvider),
            onChoose: (intent) async {
              await ref
                  .read(onboardingIntentControllerProvider.notifier)
                  .choose(intent);
              if (context.mounted) context.go(AppRoutes.yourName);
            },
            onBack: () => context.go(AppRoutes.howItWorks),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.yourName,
        name: AppRoutes.yourName,
        builder: (context, state) => const YourNameRoute(),
      ),
      GoRoute(
        path: AppRoutes.yourEmail,
        name: AppRoutes.yourEmail,
        builder: (context, state) => const YourEmailRoute(),
      ),
      GoRoute(
        path: AppRoutes.verifyEmail,
        name: AppRoutes.verifyEmail,
        builder: (context, state) => const VerifyEmailRoute(),
      ),
      // REQ-1 — the destination ONB-3's `notarize` intent has pointed at since ONB-10.
      // Outside the tabbed shell: the wizard is a task with its own progress indicator,
      // and a bottom bar mid-way through it invites the user to walk out of what they
      // are doing (the same rule the registry applies to onboarding).
      GoRoute(
        path: AppRoutes.requestWizard,
        name: AppRoutes.requestWizard,
        // NFR-REL-05 — `/platform-modules/notarize` pauses new notarizations without a
        // store release. Anything already in progress is untouched, and the copy says so.
        builder: (context, state) => FeatureGate(
          flag: FeatureFlag.notarize,
          onGetHelp: () => context.go(AppRoutes.help),
          child: const RequestWizardRoute(),
        ),
      ),
      GoRoute(
        path: AppRoutes.sessionLive,
        name: AppRoutes.sessionLive,
        builder: (context, state) => FeatureGate(
          flag: FeatureFlag.sessions,
          onGetHelp: () => context.go(AppRoutes.help),
          child: const NotarialSessionRoute(),
        ),
      ),
      GoRoute(
        path: AppRoutes.sessionLobby,
        name: AppRoutes.sessionLobby,
        // The video session's switch is `/platform-modules/appointments` — the nearest
        // honest one, since no LiveKit flag exists and with bookings off there is no
        // session to join (`WN-063`).
        builder: (context, state) => FeatureGate(
          flag: FeatureFlag.sessions,
          onGetHelp: () => context.go(AppRoutes.help),
          child: const SessionLobbyRoute(),
        ),
      ),
      GoRoute(
        path: AppRoutes.invitationWithToken,
        name: AppRoutes.invitationWithToken,
        builder: (context, state) =>
            InvitationRoute(token: state.pathParameters['token'] ?? ''),
      ),
      GoRoute(
        path: AppRoutes.invitation,
        name: AppRoutes.invitation,
        // No token: the user reached the invitation entry without one — usually a
        // truncated link. Resolved as invalid rather than left blank.
        builder: (context, state) => const InvitationRoute(token: ''),
      ),
      GoRoute(
        path: AppRoutes.signing,
        name: AppRoutes.signing,
        builder: (context, state) => SigningHoldingScreen(
          onNotarizeInstead: () => context.go(AppRoutes.requestWizard),
          onGetHelp: () => context.go(AppRoutes.help),
          onBack: () => context.go(AppRoutes.home),
        ),
      ),
      // WIR-14 — behind the same flag as the wizard: a quote whose Accept leads to a
      // paused payment step would be a dead end (NFR-REL-05).
      GoRoute(
        path: AppRoutes.requestQuote,
        name: AppRoutes.requestQuote,
        builder: (context, state) => FeatureGate(
          flag: FeatureFlag.notarize,
          onGetHelp: () => context.go(AppRoutes.help),
          child: BookingQuoteRoute(
            appointmentId: state.pathParameters['id'] ?? '',
            onBack: () => context.go(AppRoutes.documents),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.requestPayment,
        name: AppRoutes.requestPayment,
        // NFR-REL-05 — the payment provider is a risk-bearing feature the platform can
        // switch off without a store release (`/platform-modules/payments`).
        builder: (context, state) => FeatureGate(
          flag: FeatureFlag.payments,
          onGetHelp: () => context.go(AppRoutes.help),
          child: const PaymentRoute(),
        ),
      ),
      GoRoute(
        path: AppRoutes.bookingInvite,
        name: AppRoutes.bookingInvite,
        builder: (context, state) => BookingInviteRoute(
          token: state.pathParameters['token'],
          onFindNotary: () => context.go(AppRoutes.requestWizard),
          onBack: () => context.go(AppRoutes.home),
        ),
      ),
      GoRoute(
        path: AppRoutes.settings,
        name: AppRoutes.settings,
        builder: (context, state) => SettingsRoute(
          onLanguage: () => context.go(AppRoutes.settingsLanguage),
          onNotifications: () => context.go(AppRoutes.settingsNotifications),
          onPrivacy: () => context.go(AppRoutes.settingsPrivacy),
          // FND-4's channel, not a second one: SET-1's "Contact us" and the persistent
          // support affordance must reach the same place, or the hotline changes in one
          // and not the other.
          onContact: () => context.go(AppRoutes.help),
          onVerifyIdentity: () => context.go(AppRoutes.identityIntro),
          onBack: () => context.go(AppRoutes.home),
        ),
      ),
      GoRoute(
        path: AppRoutes.settingsLanguage,
        name: AppRoutes.settingsLanguage,
        builder: (context, state) =>
            LanguageRoute(onBack: () => context.go(AppRoutes.settings)),
      ),
      GoRoute(
        path: AppRoutes.settingsNotifications,
        name: AppRoutes.settingsNotifications,
        builder: (context, state) => NotificationPreferencesRoute(
          onBack: () => context.go(AppRoutes.settings),
        ),
      ),
      GoRoute(
        path: AppRoutes.settingsPrivacy,
        name: AppRoutes.settingsPrivacy,
        builder: (context, state) => PrivacyRoute(
          onContact: () => context.go(AppRoutes.help),
          onBack: () => context.go(AppRoutes.settings),
        ),
      ),
      GoRoute(
        path: AppRoutes.deliveryCompleted,
        name: AppRoutes.deliveryCompleted,
        builder: (context, state) => CompletionRoute(
          onViewDocument: () => context.go(AppRoutes.notarizedDocument),
          onBackToHome: () => context.go(AppRoutes.home),
        ),
      ),
      GoRoute(
        path: AppRoutes.notarizedDocument,
        name: AppRoutes.notarizedDocument,
        // `extra` when the user came from the completion screen; resolved from the
        // delivered list when a notification deep-linked here across a cold start, where
        // no object can travel with the route (FR-NOT-03).
        builder: (context, state) => NotarizedDocumentLanding(
          document: state.extra is NotarizedDocument
              ? state.extra! as NotarizedDocument
              : null,
          onBack: () => context.go(AppRoutes.documents),
        ),
      ),
      GoRoute(
        path: AppRoutes.identityIntro,
        name: AppRoutes.identityIntro,
        builder: (context, state) => const IdentityIntroRoute(),
      ),
      GoRoute(
        path: AppRoutes.idCapture,
        name: AppRoutes.idCapture,
        builder: (context, state) => const IdCaptureRoute(),
      ),
      GoRoute(
        path: AppRoutes.liveness,
        name: AppRoutes.liveness,
        builder: (context, state) => const LivenessRoute(),
      ),
      GoRoute(
        path: AppRoutes.onboardingSuccess,
        name: AppRoutes.onboardingSuccess,
        builder: (context, state) => SuccessRoute(
          outcome:
              state.uri.queryParameters['outcome'] ==
                  AppRoutes.pendingReviewOutcome
              ? OnboardingOutcome.pendingReview
              : OnboardingOutcome.verified,
        ),
      ),
      GoRoute(
        path: AppRoutes.onboarding,
        builder: (context, state) => const OnboardingScreen(),
      ),
      GoRoute(
        path: AppRoutes.recovery,
        name: AppRoutes.recovery,
        builder: (context, state) => const RecoveryRouteScreen(),
      ),
      GoRoute(
        path: AppRoutes.recoveryEmail,
        name: AppRoutes.recoveryEmail,
        builder: (context, state) => const RecoveryEmailRoute(),
      ),
      GoRoute(
        path: AppRoutes.mfaOtp,
        name: AppRoutes.mfaOtp,
        builder: (context, state) =>
            OtpRoute(email: state.uri.queryParameters['email']),
      ),
      GoRoute(
        path: AppRoutes.login,
        builder: (context, state) => const LoginScreen(),
      ),
      GoRoute(
        path: AppRoutes.register,
        builder: (context, state) => const RegisterScreen(),
      ),
      // NAV-1 — the tabbed app. A ShellRoute so the bar and FND-4's support affordance are
      // inherited by construction (FR-NAV-03): a screen added inside this branch cannot
      // forget them, which is the difference between a rule and a convention.
      ShellRoute(
        builder: (context, state, child) =>
            QAppShell(location: state.matchedLocation, child: child),
        routes: <RouteBase>[
          GoRoute(
            path: AppRoutes.home,
            name: AppRoutes.home,
            builder: (context, state) => const HomeRoute(),
          ),
          GoRoute(
            path: AppRoutes.documents,
            name: AppRoutes.documents,
            builder: (context, state) =>
                DocumentListRoute(onGetHelp: () => context.go(AppRoutes.help)),
          ),
          GoRoute(
            path: AppRoutes.notifications,
            name: AppRoutes.notifications,
            builder: (context, state) => NotificationCentreRoute(
              // FR-NOT-03 — a tapped notification's target is a **registry path**, already
              // validated by `PushPayload.destination()`. The router still applies its own
              // redirect, so a deep link into a gated screen while signed out resumes
              // through sign-in rather than bypassing it (FR-NAV-05).
              onFollowDeepLink: (String path) => context.go(path),
            ),
          ),
          GoRoute(
            path: AppRoutes.help,
            name: AppRoutes.help,
            builder: (context, state) => HelpRoute(
              // FR-SUP-04 — the screen the user came from, so its help is offered first.
              // Read from the query rather than from history: a deep link into Help and a
              // tap from a screen must behave the same way.
              fromPath: state.uri.queryParameters['from'],
              // FR-SUP-05's refresher opens ONB-2's approved screen, not a second copy.
              onRefresher: () => context.go(AppRoutes.howItWorks),
            ),
          ),
        ],
      ),
    ],
    // Wording and layout unchanged — LOC-1 only moved the string out of the source
    // (NFR-LOC-01). The shared error surface, its plain-language copy (FR-GEN-05) and
    // its forward path (SF-26) belong to FND-6; the registry belongs to NAV-1.
    // FND-4: every navigation reports the route into the support context, so chat opens
    // knowing where the user is without asking them (FR-SUP-03). Done here rather than
    // per screen — a screen that forgets is a support conversation that starts with
    // "which page are you on?".
    observers: <NavigatorObserver>[
      _SupportContextObserver(
        () => ref.read(supportContextControllerProvider.notifier),
      ),
    ],
    errorBuilder: (context, state) => Scaffold(
      body: Center(
        child: Text(context.l10n.routeNotFound(state.uri.toString())),
      ),
    ),
  );

  ref.onDispose(() {
    refreshNotifier.dispose();
    router.dispose();
  });

  return router;
}

/// Records an Annex A arrival as onboarding progress (ONB-11, FR-ON-RES-01).
///
/// Deferred by a microtask for the reason [_SupportContextObserver] gives: `redirect` runs
/// during the navigator's build, and a provider mutation inside a build lets two watchers
/// see different states in the same frame. Nothing depends on this being synchronous —
/// it is read on the *next* launch.
void _recordOnboardingStep(Ref ref, String location) {
  final OnboardingStep? step = OnboardingStep.forRoute(location);
  if (step == null) return;
  Future<void>.microtask(
    () => ref.read(onboardingResumeControllerProvider.notifier).record(step),
  );
}

/// Reports each route into the FND-4 support context (FR-SUP-03).
///
/// A `NavigatorObserver` rather than a per-screen call: FND-4's rule is that screens
/// inherit support coverage rather than opting into it, and the same applies to the
/// context that makes the coverage useful.
class _SupportContextObserver extends NavigatorObserver {
  _SupportContextObserver(this._controller);

  final SupportContextController Function() _controller;

  void _report(Route<dynamic>? route) {
    final String? name = route?.settings.name;
    if (name == null || name.isEmpty) return;
    // Deferred by one microtask. `didPush` fires *during* the navigator's build, and
    // Riverpod refuses a provider mutation inside a build for good reason — two widgets
    // watching the same provider could otherwise see different states in one frame.
    // The support context has no reason to be set synchronously with the frame.
    Future<void>.microtask(() => _controller().enterRoute(name));
  }

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) =>
      _report(route);

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) =>
      _report(previousRoute);

  @override
  void didReplace({Route<dynamic>? newRoute, Route<dynamic>? oldRoute}) =>
      _report(newRoute);
}
