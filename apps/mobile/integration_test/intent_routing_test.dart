import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/features/onboarding/data/intent_store.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// AC-F-08 — "routing demonstrated for all four intents in integration test".
///
/// The destinations themselves belong to REQ-1, SGN-1, INV-1 and NAV-1, none of which
/// exist. What ONB-3 owns and what this demonstrates is the **contract**: a chosen intent
/// is recorded, survives the process, and resolves to a distinct destination that the
/// ticket names. When those flows land, each registers the route this already points at.
void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  Future<ProviderContainer> freshApp([
    Map<String, Object> initial = const <String, Object>{},
  ]) async {
    SharedPreferences.setMockInitialValues(initial);
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final ProviderContainer container = ProviderContainer(
      overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    );
    addTearDown(container.dispose);
    return container;
  }

  testWidgets(
    'all four intents record, persist and resolve to their own destination',
    (WidgetTester tester) async {
      for (final OnboardingIntent intent in OnboardingIntent.values) {
        // Choose, in a container that knows nothing of the previous iteration.
        final ProviderContainer chooser = await freshApp();
        await chooser
            .read(onboardingIntentControllerProvider.notifier)
            .choose(intent);

        // Re-read through a *second* container over the same store: the relaunch ONB-10
        // and NAV-1 actually face, since the choice is usually made in an earlier session.
        final SharedPreferences prefs = await SharedPreferences.getInstance();
        final ProviderContainer relaunched = ProviderContainer(
          overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
        );
        addTearDown(relaunched.dispose);

        expect(
          relaunched.read(onboardingIntentControllerProvider),
          intent,
          reason: '${intent.wireName} did not survive the relaunch',
        );
        expect(
          IntentDestination.forIntent(intent),
          isNotEmpty,
          reason: '${intent.wireName} has no destination',
        );

        await relaunched
            .read(onboardingIntentControllerProvider.notifier)
            .clear();
      }
    },
  );

  testWidgets('the four destinations are distinct, and (b) is not the wizard', (
    WidgetTester tester,
  ) async {
    final Map<OnboardingIntent, String> destinations = IntentDestination.all;

    expect(destinations, hasLength(4));
    expect(destinations.values.toSet(), hasLength(4));
    expect(
      destinations[OnboardingIntent.sign],
      isNot(destinations[OnboardingIntent.notarize]),
      reason:
          'ONB-3: intent (b) routes to SGN-1, not to the notarization wizard. FR-SGN-01 '
          'forbids assuming signing is a variant of Module D.',
    );
  });

  testWidgets('"just exploring" defers identity verification (FR-ON-RES-03)', (
    WidgetTester tester,
  ) async {
    final ProviderContainer container = await freshApp();
    await container
        .read(onboardingIntentControllerProvider.notifier)
        .choose(OnboardingIntent.explore);

    expect(
      container
          .read(onboardingIntentControllerProvider)!
          .requiresIdentityVerification,
      isFalse,
      reason:
          'someone who only wanted to look around must not be asked for a government ID '
          'to look around',
    );

    // And the other three do require it, so the deferral is specific rather than a hole.
    for (final OnboardingIntent other in <OnboardingIntent>[
      OnboardingIntent.notarize,
      OnboardingIntent.sign,
      OnboardingIntent.invited,
    ]) {
      expect(
        other.requiresIdentityVerification,
        isTrue,
        reason: other.wireName,
      );
    }
  });

  testWidgets(
    'a stored intent from an older build does not resolve to a wrong one',
    (WidgetTester tester) async {
      final ProviderContainer container = await freshApp(<String, Object>{
        IntentStore.storageKey: 'notarise_document_v1',
      });
      expect(
        container.read(onboardingIntentControllerProvider),
        isNull,
        reason:
            'an unrecognised value must read as "no choice"; guessing would route someone '
            'into a flow they never picked',
      );
    },
  );
}
