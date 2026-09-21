import 'package:mobile/features/onboarding/data/intent_store.dart';
import 'package:mobile/features/onboarding/data/intent_sync.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'intent_provider.g.dart';

/// The backend transmission seam. Refuses until the contract exists — see [IntentSync].
@Riverpod(keepAlive: true)
IntentSync intentSync(Ref ref) => const UnavailableIntentSync();

/// The user's chosen intent (FR-ON-03).
///
/// **Reversible by construction.** ONB-3's third criterion requires the choice to be
/// changeable while onboarding is in progress, so this is a plain setter rather than a
/// one-shot commit — returning to screen 3 and tapping a different card is the whole
/// mechanism, and nothing needs to detect "a change of mind" as a special case.
@Riverpod(keepAlive: true)
class OnboardingIntentController extends _$OnboardingIntentController {
  @override
  OnboardingIntent? build() => ref.watch(intentStoreProvider).read();

  /// Records [intent] locally, then attempts to transmit it.
  ///
  /// **The local write happens first and is never rolled back.** The user chose; the
  /// device knows. A transmission failure must not cost them the choice — they would
  /// return to a screen with nothing selected and no idea why.
  Future<void> choose(OnboardingIntent intent) async {
    await ref.read(intentStoreProvider).write(intent);
    state = intent;
    try {
      await ref.read(intentSyncProvider).submit(intent);
    } on Object {
      // Recorded locally, not yet server-side. ONB-10 and NAV-1 read the local value, so
      // the flow is unaffected; the gap is tracked as R-19 rather than hidden here.
    }
  }

  /// Clears the choice — sign-out (SEC-05) and restarting onboarding.
  Future<void> clear() async {
    await ref.read(intentStoreProvider).clear();
    state = null;
  }
}
