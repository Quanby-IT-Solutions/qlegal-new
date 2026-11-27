import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:shared_preferences/shared_preferences.dart';

part 'intent_store.g.dart';

/// Where the chosen intent lives between launches (FR-ON-03).
///
/// `SharedPreferences`, not the Keychain: an intent is a choice about what the user wants
/// to do, not a credential, and SEC-02 reserves the encrypted vault for tokens. Putting a
/// four-value enum there would blur a boundary worth keeping sharp.
///
/// **It must survive a relaunch.** ONB-10 reads it to label its own button, and NAV-1
/// reads it to pick a destination — both of which can happen in a later session than the
/// one where the choice was made.
class IntentStore {
  const IntentStore(this._prefs);

  final SharedPreferences _prefs;

  static const String storageKey = 'onboarding_intent';

  OnboardingIntent? read() =>
      OnboardingIntent.fromWireName(_prefs.getString(storageKey));

  Future<void> write(OnboardingIntent intent) =>
      _prefs.setString(storageKey, intent.wireName);

  /// Clears the choice — sign-out (SEC-05), and starting onboarding over.
  Future<void> clear() => _prefs.remove(storageKey);
}

@Riverpod(keepAlive: true)
IntentStore intentStore(Ref ref) =>
    IntentStore(ref.watch(sharedPreferencesProvider));
