import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/features/onboarding/domain/deferred_verification.dart';
import 'package:mobile/features/onboarding/domain/invitation_context.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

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

        // **The profile is now wrong, and nothing else will notice.**
        //
        // `currentProfile` is `keepAlive` and its only reactive input is the session, which
        // does not change during identity verification — so the copy fetched at sign-up,
        // when the user genuinely was unverified, is what Settings and Home keep rendering.
        // Settings then shows "not verified" for a verified user, and Home's
        // `_startNotarization` sends them to the sheet and back to screen 7 to redo the
        // check they just passed. Observed on a device: `identity_status` was `verified` in
        // the database while the app said otherwise.
        //
        // Invalidated for both outcomes, not just `verified`: a pending review moves the
        // status to `pending`, which is also not what the cached copy says. This is the
        // single point every completed onboarding passes through.
        ref.invalidate(currentProfileProvider);

        // ONB-11 — the Screen-3 intent is the weakest of the three claims on this
        // hand-off (FR-ON-RES-03, FR-ON-RES-05). See [HandOffDestination].
        final InvitationContext? invitation = ref
            .read(invitationContextControllerProvider)
            .value;
        final InterruptedAction? interrupted = await ref
            .read(interruptedActionControllerProvider.notifier)
            .take();

        final HandOffDestination handOff = HandOffDestination.resolve(
          intentRoute: destination,
          invitation: invitation,
          interrupted: interrupted,
          // INV-1 resolves a reference to a destination; until it registers one there is
          // nowhere to send them, so the invitation is *kept* rather than spent and the
          // user falls through to the next claim. Clearing it here would strand the
          // invited signer with nothing to open (FR-ON-RES-05).
          invitationRoute: null,
        );

        if (context.mounted) context.go(handOff.route);
      },
    );
  }
}
