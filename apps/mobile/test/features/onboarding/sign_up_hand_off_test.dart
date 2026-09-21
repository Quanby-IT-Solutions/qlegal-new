import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/sign_up_hand_off.dart';
import 'package:mobile/services/storage/onboarding_storage_service.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// `QA-ONB-2` AC 2 — "just exploring" defers identity verification.
///
/// The routing half is asserted in `route_decision_test`, where the rule is pure. This file
/// covers the half that cannot live there: the completion flag, without which the deferral
/// lasts exactly one launch.
void main() {
  late ProviderContainer container;

  /// Runs the hand-off the way a screen does, and reports where it sent the user.
  Future<String> handOff(
    WidgetTester tester, {
    OnboardingIntent? intent,
    bool isIdentityVerified = false,
  }) async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    container = ProviderContainer(
      overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    );
    addTearDown(container.dispose);

    if (intent != null) {
      await container
          .read(onboardingIntentControllerProvider.notifier)
          .choose(intent);
    }

    // A real `WidgetRef`, because that is what the three call sites hold. A
    // `ProviderContainer` alone would exercise a different type from the production path.
    late WidgetRef captured;
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: Consumer(
          builder: (BuildContext context, WidgetRef ref, Widget? child) {
            captured = ref;
            return const SizedBox.shrink();
          },
        ),
      ),
    );

    return resolveSignUpHandOff(
      captured,
      isIdentityVerified: isIdentityVerified,
    );
  }

  group('ONB2-T02 — "just exploring" defers identity verification (AC 2)', () {
    testWidgets('it lands on the dashboard, not on the ID camera', (
      WidgetTester tester,
    ) async {
      expect(
        await handOff(tester, intent: OnboardingIntent.explore),
        AppRoutes.home,
        reason:
            'screen 3 promises a look around without a government ID; screen 6 pushed '
            'every intent to screen 7 and there was no way past it',
      );
    });

    testWidgets('the deferral survives the next launch', (
      WidgetTester tester,
    ) async {
      await handOff(tester, intent: OnboardingIntent.explore);

      expect(
        container.read(onboardingStateProvider),
        isTrue,
        reason:
            'the resume jump lives inside `if (!isOnboardingDone)`, and the server still '
            'reports this account at `identity_verification` because its ID really is '
            'unseen — so without the flag the next launch drags them back to screen 7',
      );
      expect(
        container
            .read(onboardingStorageServiceProvider)
            .hasCompletedOnboarding(),
        isTrue,
        reason:
            'a flag held only in memory is not a flag that survives a relaunch',
      );
    });

    testWidgets('the other three intents still verify, and are not marked done', (
      WidgetTester tester,
    ) async {
      for (final OnboardingIntent intent in <OnboardingIntent>[
        OnboardingIntent.notarize,
        OnboardingIntent.sign,
        OnboardingIntent.invited,
      ]) {
        expect(
          await handOff(tester, intent: intent),
          AppRoutes.identityIntro,
          reason: '${intent.wireName} has never deferred verification',
        );
        expect(
          container.read(onboardingStateProvider),
          isFalse,
          reason:
              'rule 2 sweeps a completed user off any Annex A screen, so marking this one '
              'done would eject them from the screens they were just sent to',
        );
      }
    });

    testWidgets('no recorded intent verifies rather than assuming a deferral', (
      WidgetTester tester,
    ) async {
      expect(await handOff(tester), AppRoutes.identityIntro);
      expect(container.read(onboardingStateProvider), isFalse);
    });

    testWidgets('a holder the server has already verified goes Home either way', (
      WidgetTester tester,
    ) async {
      expect(
        await handOff(
          tester,
          intent: OnboardingIntent.notarize,
          isIdentityVerified: true,
        ),
        AppRoutes.home,
      );
      expect(
        container.read(onboardingStateProvider),
        isTrue,
        reason:
            'they have been handed off into the product, so onboarding is behind them',
      );
    });
  });
}
