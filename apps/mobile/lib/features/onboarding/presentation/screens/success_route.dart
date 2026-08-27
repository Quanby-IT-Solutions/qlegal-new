import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_screen.dart';

/// Wires [SuccessScreen] to ONB-3's intent and the completion flag (AC 3, AC 4).
///
/// **Completion is marked when the user leaves, not when the screen appears.** AC 3 says
/// onboarding "never reappears on later launches" — but a user who reaches this screen and
/// force-quits before tapping anything has not been handed off to anything, and marking
/// them complete on arrival would drop them into a product they have never seen with no
/// way back through onboarding.
///
/// **Pending review does not mark completion at all.** Nothing is finished: a human is
/// still looking, and ONB-11's resume must be able to bring the user back to the pending
/// state rather than past it.
class SuccessRoute extends ConsumerWidget {
  const SuccessRoute({super.key, required this.outcome, this.reviewWindow});

  final OnboardingOutcome outcome;

  /// Client-owned; omitted while unknown (`WN-031`).
  final String? reviewWindow;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final OnboardingIntent? intent = ref.watch(
      onboardingIntentControllerProvider,
    );

    return SuccessScreen(
      outcome: outcome,
      intent: intent,
      reviewWindow: reviewWindow,
      onContinue: (String destination) async {
        if (outcome == OnboardingOutcome.verified) {
          await ref.read(onboardingStateProvider.notifier).completeOnboarding();
        }
        if (context.mounted) context.go(destination);
      },
    );
  }
}
