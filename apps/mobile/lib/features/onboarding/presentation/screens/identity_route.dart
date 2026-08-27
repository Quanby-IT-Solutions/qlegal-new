import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/a11y/feedback_service.dart';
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
class IdCaptureRoute extends ConsumerWidget {
  const IdCaptureRoute({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final IdCaptureSdk sdk = ref.watch(idCaptureSdkProvider);
    // HRD-1 / SEC-06: a screenshot here is a photograph of a government ID in the camera
    // roll, backed up to iCloud and readable by every app with photo access.
    return QProtectedSurface(
      surfaceId: 'id_capture',
      child: IdCaptureScreen(
        side: IdCaptureSide.front,
        onCapture: () {},
        onBack: () => context.go(AppRoutes.identityIntro),
        isProviderAvailable: sdk.isAvailable,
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
