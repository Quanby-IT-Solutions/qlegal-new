import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/a11y/feedback_service.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/onboarding/data/http_id_capture.dart';
import 'package:mobile/shared/widgets/q_button.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/features/onboarding/data/id_capture_sdk.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';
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
    // The recorder is ONB-7's held seam; consent moves the user on locally and the record
    // is written when the transport exists.
    onConsent: (String _) => context.go(AppRoutes.idCapture),
    onBack: () => context.go(AppRoutes.verifyEmail),
    onLearnMoreAboutSecurity: () {},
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
  bool _busy = false;
  int _attempts = 0;
  IdRejectionReason? _rejection;
  QFailure? _failure;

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
    try {
      // One `start` per attempt: the transaction id is what the provider's result is filed
      // against, and reusing one would file a second attempt over the first.
      final IdCaptureSession session = await sdk.startAttempt(
        IdCaptureSide.front,
      );
      outcome = await sdk.capture(session);
    } on Object catch (error) {
      failed = error;
    }

    if (!mounted) return;
    setState(() {
      _busy = false;
      if (failed != null) _failure = FailureMapper.map(failed);
    });
    if (outcome == null) return;

    switch (outcome) {
      // **Straight to screen 10, past liveness.** The `onboarding` workflow performs the
      // selfie itself — that is exactly what distinguishes it from the `liveness` workflow
      // VID-1 uses — so sending the user to screen 9 would ask for a second selfie the
      // provider never needed. Screen 9 keeps its route for the assisted alternative.
      case IdCaptureAccepted():
      // A human will look, and blocking here would strand the user with nothing to do
      // while they wait. The server holds the verdict, and the transaction gate reads it —
      // finishing onboarding is not the same as being verified.
      case IdCaptureNeedsReview():
        context.go(AppRoutes.onboardingSuccess);
      case IdCaptureRejected(:final IdRejectionReason reason):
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
    final IdCaptureSdk sdk = ref.watch(idCaptureSdkProvider);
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
          ? _CameraBlocked(
              onRetry: _verify,
              onBack: () => context.go(AppRoutes.identityIntro),
            )
          : failure != null
          // Both recoveries are supplied because the kind decides which one applies and an
          // offline failure resolves to `alternative`: `QErrorView` asserts SF-26 rather
          // than rendering a dead end, so a missing handler is a crash, not a bad screen.
          ? QErrorView(
              failure: failure,
              onRetry: _verify,
              alternativeLabel: context.l10n.commonBack,
              onAlternative: () => context.go(AppRoutes.identityIntro),
            )
          : IdCaptureScreen(
              side: IdCaptureSide.front,
              onCapture: _verify,
              onBack: () => context.go(AppRoutes.identityIntro),
              isProviderAvailable: sdk.isAvailable,
              isCapturing: _busy,
              rejection: _rejection,
              attempts: _attempts,
            ),
    );
  }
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
      onBack: () => context.go(AppRoutes.idCapture),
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
