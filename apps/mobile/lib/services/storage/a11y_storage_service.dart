import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:shared_preferences/shared_preferences.dart';

part 'a11y_storage_service.g.dart';

/// Persists the SF-32 feedback toggles.
///
/// SF-32 requires haptic and audio feedback to be "user-controllable" and "toggleable in
/// Settings (FR-SET-03)". SET-1 owns the Settings rows; FND-3 owns the toggles they drive
/// and this is where they live between sessions.
///
/// Both default to **on**. SF-32 says feedback is defaulted "per the Design Specification"
/// and the Design Specification's whole premise is a senior cohort: a confirmation the
/// user can feel is worth more than one they must notice. A user who finds it intrusive
/// turns it off once.
class A11yStorageService {
  A11yStorageService(this._prefs);

  final SharedPreferences _prefs;

  static const String _hapticKey = 'feedback_haptic';
  static const String _soundKey = 'feedback_sound';

  bool getHapticEnabled() => _prefs.getBool(_hapticKey) ?? true;
  bool getSoundEnabled() => _prefs.getBool(_soundKey) ?? true;

  Future<void> setHapticEnabled({required bool enabled}) =>
      _prefs.setBool(_hapticKey, enabled);

  Future<void> setSoundEnabled({required bool enabled}) =>
      _prefs.setBool(_soundKey, enabled);

  Future<void> clear() async {
    await _prefs.remove(_hapticKey);
    await _prefs.remove(_soundKey);
  }
}

/// Provider for [A11yStorageService].
@Riverpod(keepAlive: true)
A11yStorageService a11yStorageService(Ref ref) =>
    A11yStorageService(ref.watch(sharedPreferencesProvider));
