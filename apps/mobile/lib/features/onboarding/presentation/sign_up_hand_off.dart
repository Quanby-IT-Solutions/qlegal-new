import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';

/// Where a newly created account leaves Annex A, with the state behind it settled.
///
/// The *rule* is [RouteRules.afterSignUp] and stays pure. This is the one line of
/// consequence that has to run with it, kept beside it so the three call sites — screen 6's
/// emailed code, and the Google shortcut on screens 4 and 5 — cannot answer it differently
/// the way they answered the routing differently (`QA-ONB-2` AC 2).
///
/// **Handing off without marking completion is undone by the next launch.** The whole of
/// `RouteRules.resolve` rule 1, including the one-shot resume jump, sits inside
/// `if (!isOnboardingDone)`. A user who deferred verification and reached Home still has an
/// `identity_verification` stage on the server — correctly, since their ID really is
/// unseen — and `OnboardingResume` refines a stage but never escapes it, so the jump would
/// pull them back to screen 7 on the launch after the one that let them in. Setting the
/// flag is what makes "deferred" mean deferred rather than postponed by one launch.
///
/// **Not set on the way to screen 7.** Rule 2 sweeps a completed user off any Annex A
/// screen, so marking completion before identity verification would eject the user from the
/// screens they were just sent to — the trap [OnboardingState.markAccountEstablished]
/// records as "never from within onboarding".
///
/// Deferral is not completion of *verification*: the server still says `unverified`, Home
/// still gates notarisation behind [DeferredVerification.entryStep], and Settings still
/// offers "Verify my identity". Only the first-run flow is finished.
Future<String> resolveSignUpHandOff(
  WidgetRef ref, {
  required bool isIdentityVerified,
}) async {
  final OnboardingIntent? intent = ref.read(onboardingIntentControllerProvider);
  final String destination = RouteRules.afterSignUp(
    intent: intent,
    isIdentityVerified: isIdentityVerified,
  );

  if (destination != AppRoutes.identityIntro) {
    await ref.read(onboardingStateProvider.notifier).completeOnboarding();
  }

  return destination;
}
