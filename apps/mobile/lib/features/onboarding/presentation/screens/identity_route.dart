import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/a11y/feedback_service.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/onboarding/data/http_id_capture.dart';
import 'package:mobile/shared/widgets/q_button.dart';
import 'package:mobile/shared/widgets/q_trust_footer.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/step_back.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/features/onboarding/data/id_capture_sdk.dart';
import 'package:mobile/features/onboarding/domain/accepted_id.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';
import 'package:mobile/features/onboarding/presentation/screens/camera_permission_screens.dart';
import 'package:mobile/features/onboarding/presentation/screens/id_capture_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_intro_screen.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/liveness_screen.dart';

// Annex A screens 7–9 get their addresses here (ONB-11, FR-ON-RES-01).
//
// **These routes are ONB-11's; the screens are ONB-7..9's.** Those tickets built and
// proved their screens and were left PARTIAL for one reason — the KYC provider (INT-03,
// R-04) — so their routes were never registered and nothing could reach them. ONB-11
// cannot resume a user to a screen that has no address, so the addresses are added here.
//
// **No provider is substituted.** Each screen is mounted in the state its own ticket
// built for exactly this case: ONB-8's capture screen draws no shutter when the provider
// is missing (a shutter that does nothing reads as a broken app rather than an unfinished
// one), and ONB-9's liveness keeps the assisted alternative on screen from the first
// frame. Working around the SDK is what ONB-8's technical note prohibits.

/// Screen 7 — the identity explanation and consent.
class IdentityIntroRoute extends ConsumerWidget {
  const IdentityIntroRoute({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => IdentityIntroScreen(
    // Annex E open item #6, answered by the approved board. See [approvedAcceptedIds].
    acceptedIds: approvedAcceptedIds(context.l10n),
    // A Notario addition with no destination yet: the security explainer is drawn in the
    // approved screen pack but has no route, so this stays the no-op it was on this
    // branch before the pull rather than inventing a target for it.
    onLearnMoreAboutSecurity: () {},
    // The recorder is ONB-7's held seam; consent moves the user on locally and the record
    // is written when the transport exists.
    // **Pushed, so the way back is a fact rather than a guess.** `go` replaced the
    // stack, which threw away whatever sent the user here — Settings, most often — and
    // left every back button downstream reconstructing a route it could not know.
    onConsent: (String _) => context.push(AppRoutes.idCapture),
    // **Back depends on how they arrived, and this always assumed onboarding.**
    //
    // Screen 7 is reached two ways: forward from screen 6 during first-run onboarding, and
    // deliberately from Home or Settings by someone already signed in whose identity is
    // not verified. `go(verifyEmail)` is right for the first and wrong for the second — it
    // dropped a signed-in user into the onboarding flow, where backing out once more walks
    // them through "What's your name" for an account they already have.
    //
    // `isOnboardingDone` is the discriminator the router already uses: false only while a
    // user is genuinely mid-first-run, and signing in sets it (`WN-121`) — which is exactly
    // the Google case that surfaced this.
    // Screen 7 is the way out of the identity flow. Whatever pushed it — Settings, or
    // screen 8 stepping back — is the right destination; only first-run onboarding walks
    // in without a stack, and its previous step is screen 6.
    //
    // Sending an established user to `verifyEmail` was doubly wrong: that screen
    // redirects to `yourEmail` when no address is pending, and for a Google account there
    // never is, so back landed on "What's your email" and every tap after it walked
    // further into onboarding they had already finished.
    // **The fallback turns on whether they already have an account, not on how far
    // through onboarding they are.**
    //
    // Screen 7 is entered without a stack in two ways, and they need opposite answers.
    // A first-run user walked forward into it and screen 6 is genuinely behind them. But
    // the Google shortcut on screens 4 and 5 *creates the account* and jumps here, and it
    // replaces the stack on purpose: screens 4 to 6 are answered — name, address and
    // proof of it all came from Google — so walking back into them asks a signed-in user
    // to fill in a form for an account that already exists, and one more tap put them on
    // screen 1's "Let's get started".
    //
    // A session is what tells the two apart. `isOnboardingDone` cannot: it is deliberately
    // not set from inside onboarding, so the Google-shortcut user reads as mid-first-run.
    onBack: () {
      // The stack answers first, and is consulted alone when it can: the session is only
      // read when there is genuinely nothing to pop.
      if (context.canPop()) {
        context.pop();
        return;
      }
      context.go(
        ref.read(hasValidSessionProvider)
            ? AppRoutes.home
            // The screen before this one since sign-up stopped passing through
            // "Verify your email" (CON-DEV-10).
            : AppRoutes.yourEmail,
      );
    },
  );
}

/// Screen 8 — government ID capture.
///
/// **The provider brings its own camera** (`WN-127`). HyperVerge's `onboarding` workflow is
/// a full-screen native flow covering the document *and* the selfie, so this screen is the
/// explanation before it and the outcome after it, not a viewfinder. Its shutter used to be
/// `onCapture: () {}` — an empty callback behind a control the screen only drew when the
/// provider was available, which it never was.
class IdCaptureRoute extends ConsumerStatefulWidget {
  const IdCaptureRoute({super.key});

  @override
  ConsumerState<IdCaptureRoute> createState() => _IdCaptureRouteState();
}

class _IdCaptureRouteState extends ConsumerState<IdCaptureRoute> {
  static final String _pendingReviewRoute = Uri(
    path: AppRoutes.onboardingSuccess,
    queryParameters: <String, String>{
      'outcome': AppRoutes.pendingReviewOutcome,
    },
  ).toString();

  bool _busy = false;
  int _attempts = 0;
  IdRejectionReason? _rejection;
  QFailure? _failure;

  /// What the OS says about the camera, or null while we are still asking it.
  ///
  /// **The gate SEC-10 requires, and it was missing entirely.** ONB-7 built the
  /// pre-permission explanation and the denial recovery; nothing mounted either, so the
  /// first camera dialog a user saw came from inside the KYC provider's own flow, with our
  /// last words to them two taps earlier. The provider raising the prompt does not satisfy
  /// a criterion about what *precedes* the prompt.
  CameraPermissionStatus? _permission;

  /// Whether the server holds KYC provider credentials, or null while we are still asking.
  ///
  /// **AC 5's honest state needed a question nobody was asking.** `isAvailable` reads "yes
  /// unless the server has told us otherwise", and the only thing that could tell it was a
  /// failed `startAttempt` — so an unconfigured deployment drew a shutter, the user tapped
  /// it, and the "we can't open the ID check yet" card appeared only after a failure they
  /// had caused. The criterion asks for that card *when ID capture is reached*.
  bool? _providerConfigured;

  /// Re-reads the permission when the user comes back from Settings.
  ///
  /// Without it, AC 4's "open Settings" is a button that appears to do nothing: the user
  /// grants the permission, returns, and the recovery screen is still there because it
  /// never asked again. That exact symptom — a control that cannot reach its destination
  /// being indistinguishable from a broken one — is the one `route_decision.dart` records
  /// having produced four times (`WN-082`, `WN-083`, `WN-089`).
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onResume: _readPermission);
    _readPermission();
    _readProviderAvailability();
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  Future<void> _readPermission() async {
    final CameraPermissionStatus status = await ref
        .read(cameraPermissionProvider)
        .status();
    if (!mounted) return;
    setState(() => _permission = status);
  }

  /// Asks the server whether identity verification can run at all (AC 5).
  ///
  /// Started from `initState` rather than when permission resolves, so the answer is
  /// already in by the time the capture screen would be drawn — otherwise granting the
  /// camera lands on a second spinner for a question that could have been asked in
  /// parallel. Starts no capture attempt: see `HttpIdCaptureSdk.probeAvailability`.
  Future<void> _readProviderAvailability() async {
    final bool configured = await ref
        .read(idCaptureSdkProvider)
        .probeAvailability();
    if (!mounted) return;
    setState(() => _providerConfigured = configured);
  }

  /// Raises the **system** dialog, and only ever from the pre-permission screen's own
  /// action (SEC-10). There is deliberately no other caller.
  Future<void> _requestPermission() async {
    final CameraPermissionStatus status = await ref
        .read(cameraPermissionProvider)
        .request();
    if (!mounted) return;
    // Granted lands on the capture screen with its shutter, not straight into the
    // provider's flow: the user asked for permission, not for the camera to open.
    setState(() => _permission = status);
  }

  /// The step SF-29 counts failures of. The selfie is inside it: the onboarding workflow
  /// performs liveness itself.
  static const String _step = 'id_capture';

  Future<void> _verify() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _failure = null;
      _rejection = null;
    });

    final IdCaptureSdk sdk = ref.read(idCaptureSdkProvider);
    IdCaptureOutcome? outcome;
    Object? failed;
    bool started = false;
    try {
      // One `start` per attempt: the transaction id is what the provider's result is filed
      // against, and reusing one would file a second attempt over the first.
      final IdCaptureSession session = await sdk.startAttempt(
        IdCaptureSide.front,
      );
      started = true;
      outcome = await sdk.capture(session);
    } on Object catch (error) {
      failed = error;
    }

    if (!mounted) return;
    // **A `409` on start means a person is already reviewing this user's check** (PAL-92).
    // The server refuses a new attempt until the review is decided, on purpose. The
    // generic conflict card said "This looks like it already went through", which is the
    // wrong explanation; this is the same state as a check that went to review just now,
    // so it lands on the same screen.
    if (!started &&
        failed != null &&
        FailureMapper.map(failed).kind == FailureKind.conflict) {
      setState(() => _busy = false);
      context.go(_pendingReviewRoute);
      return;
    }
    setState(() {
      _busy = false;
      if (failed != null) _failure = FailureMapper.map(failed);
    });
    // SF-29 (MQA-8 F4): the second failure of this step brings help unasked.
    final SupportContextController support = ref.read(
      supportContextControllerProvider.notifier,
    );
    if (failed != null) support.recordFailure(_step);
    if (outcome == null) return;

    switch (outcome) {
      // **Straight to screen 10, past liveness.** The `onboarding` workflow performs the
      // selfie itself — that is exactly what distinguishes it from the `liveness` workflow
      // VID-1 uses — so sending the user to screen 9 would ask for a second selfie the
      // provider never needed. Screen 9 keeps its route for the assisted alternative.
      case IdCaptureAccepted():
        support.recordSuccess(_step);
        context.go(AppRoutes.onboardingSuccess);
      // A human will look, and blocking here would strand the user with nothing to do
      // while they wait. The server holds the verdict, and the transaction gate reads it —
      // finishing onboarding is not the same as being verified.
      //
      // **To the pending screen, not the verified one** (PAL-92). Both outcomes went to
      // the bare success route, which reads as `verified` and told a user whose check had
      // gone to a person "Your identity has been successfully verified". The pending
      // outcome and its copy existed; nothing sent anyone to it.
      case IdCaptureNeedsReview():
        support.recordSuccess(_step);
        context.go(_pendingReviewRoute);
      case IdCaptureRejected(:final IdRejectionReason reason):
        support.recordFailure(_step);
        setState(() {
          _rejection = reason;
          _attempts++;
        });
      // Not counted. Cancelling is a decision, and counting it toward the three-strike
      // escalation offers help to somebody who has not asked for any.
      case IdCaptureCancelled():
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    final QFailure? failure = _failure;

    // HRD-1 / SEC-06: a screenshot here is a photograph of a government ID in the camera
    // roll, backed up to iCloud and readable by every app with photo access.
    return QProtectedSurface(
      surfaceId: 'id_capture',
      child: IdCaptureCameraTrouble.matches(failure)
          // **The camera, not the server, and not the ID** (`WN-131`). `QErrorView` would
          // read this failure's kind and say "something went wrong on our side", which is
          // untrue and leaves the one person who can fix it — by allowing camera access —
          // with nothing to do.
          ? Scaffold(
              body: Column(
                children: <Widget>[
                  Expanded(
                    // The seal band every onboarding step closes with (`NPH-UI-5`).
                    child: SafeArea(
                      bottom: false,
                      child: _CameraBlocked(
                        onRetry: _verify,
                        onBack: () =>
                            stepBack(context, AppRoutes.identityIntro),
                      ),
                    ),
                  ),
                  const QTrustFooter(),
                ],
              ),
            )
          : failure != null
          // Both recoveries are supplied because the kind decides which one applies and an
          // offline failure resolves to `alternative`: `QErrorView` asserts SF-26 rather
          // than rendering a dead end, so a missing handler is a crash, not a bad screen.
          // **A card is not a page.** `QErrorView` draws no chrome on purpose — it is also
          // embedded mid-screen, so a `Scaffold` inside it would be wrong there. Returned
          // bare as a whole route it painted from y=0, putting its heading through the
          // clock and behind the notch. The page belongs to whoever uses it as one.
          ? Scaffold(
              body: SafeArea(
                child: QErrorView(
                  failure: failure,
                  onRetry: _verify,
                  alternativeLabel: context.l10n.commonBack,
                  onAlternative: () =>
                      stepBack(context, AppRoutes.identityIntro),
                ),
              ),
            )
          : _gated(context),
    );
  }

  /// SEC-10's ordering, made structural (AC 3, AC 4).
  ///
  /// The capture screen is simply not reachable while the camera is unanswered or refused,
  /// which is stronger than asking every future caller to remember to check first — the
  /// same argument `NotificationPermissionPolicy` makes for notifications, where "never on
  /// first launch" became an enum rather than a rule people follow.
  Widget _gated(BuildContext context) => switch (_permission) {
    // Still asking the OS. Brief, and never the capture screen: rendering a shutter for
    // one frame and replacing it with an explanation is the flicker that teaches people
    // to tap before reading.
    null => Scaffold(body: QLoadingView.standard(context)),

    // The explanation SEC-10 requires, on its own screen, immediately before the prompt.
    CameraPermissionStatus.notRequested => CameraPrePermissionScreen(
      onRequest: _requestPermission,
      onBack: () => stepBack(context, AppRoutes.identityIntro),
    ),

    // **Both refusals land here, including the re-askable one.** AC 4 asks for the
    // Settings route and the human path, and on iOS the single prompt is already spent.
    // Re-prompting an Android user who said no is the nagging SEC-10 exists to stop, and
    // the recovery screen still offers Back.
    CameraPermissionStatus.denied ||
    CameraPermissionStatus.permanentlyDenied => CameraDeniedScreen(
      onOpenSettings: () => ref.read(cameraPermissionProvider).openSettings(),
      onBack: () => stepBack(context, AppRoutes.identityIntro),
    ),

    // **Camera first, provider second, and both before a shutter** (AC 5). The order is
    // SEC-10's: the permission question is the user's to answer and comes first, and the
    // configuration question is the server's and decides only which shape this screen
    // takes once they have answered it.
    CameraPermissionStatus.granted => switch (_providerConfigured) {
      // Still asking. Neither shape is drawn on a guess: a shutter replaced by the
      // unavailable card, or the card replaced by a shutter, is the flicker that teaches
      // people to tap before reading.
      null => Scaffold(body: QLoadingView.standard(context)),
      final bool configured => IdCaptureScreen(
        side: IdCaptureSide.front,
        onCapture: _verify,
        onBack: () => stepBack(context, AppRoutes.identityIntro),
        isProviderAvailable: configured,
        isCapturing: _busy,
        rejection: _rejection,
        attempts: _attempts,
      ),
    },
  };
}

/// Screen 9 — the liveness check.
class LivenessRoute extends ConsumerWidget {
  const LivenessRoute({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => QProtectedSurface(
    // HRD-1 / SEC-06: biometric capture in progress. A recording of the check is a replay
    // attack against the check.
    surfaceId: 'liveness',
    child: LivenessScreen(
      onStart: () {},
      onRequestAssistance: () {},
      onBack: () => stepBack(context, AppRoutes.idCapture),
      // FND-3's service, never `HapticFeedback` directly (SF-32): a user who turned
      // feedback off must not be buzzed anyway.
      feedback: ref.watch(feedbackServiceProvider),
    ),
  );
}

/// The camera would not open (`WN-131`).
///
/// Kept apart from `QErrorView` because the shell's vocabulary has no kind for "your device
/// would not give us the camera": every candidate resolves to blaming the server or
/// contacting support, and the action that actually resolves this is neither.
class _CameraBlocked extends StatelessWidget {
  const _CameraBlocked({required this.onRetry, required this.onBack});

  final VoidCallback onRetry;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.xl),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(
            l10n.onbIdCameraBlockedTitle,
            style: Theme.of(context).textTheme.titleLarge,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            l10n.onbIdCameraBlockedBody,
            style: Theme.of(context).textTheme.bodyMedium,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: AppSpacing.xl),
          // SF-26: a way forward and a way out, both present.
          // The shell's own retry wording and analytics vocabulary, so this screen does
          // not invent a second way to say the same thing.
          QButton.primary(
            label: l10n.shellRetryAction,
            onPressed: onRetry,
            analyticsAction: 'retry_after_failure',
          ),
          const SizedBox(height: AppSizing.minNeighbourSpacing),
          QButton.secondary(
            label: l10n.commonBack,
            onPressed: onBack,
            analyticsAction: 'failure_alternative',
          ),
        ],
      ),
    );
  }
}
