import 'package:flutter/material.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:shared_preferences/shared_preferences.dart';

part 'theme_storage_service.g.dart';

/// Persists the appearance preference to [SharedPreferences].
///
/// The colour-scheme half of this service was removed by FND-1: DES-12 fixes a single
/// approved palette, so an app-level palette picker cannot exist. Only the light/dark
/// axis is persisted, and only once Annex E open item #11 is confirmed
/// (see `darkAppearanceEnabled`).
class ThemeStorageService {
  ThemeStorageService(this._prefs);

  final SharedPreferences _prefs;

  // ── Keys ──────────────────────────────────────────────────────────────────

  static const _themeModeKey = 'theme_mode';

  // ── Theme mode ────────────────────────────────────────────────────────────

  ThemeMode? getThemeMode() {
    final value = _prefs.getString(_themeModeKey);
    if (value == null) return null;
    return ThemeMode.values.firstWhere(
      (m) => m.name == value,
      orElse: () => ThemeMode.light,
    );
  }

  Future<void> setThemeMode(ThemeMode mode) =>
      _prefs.setString(_themeModeKey, mode.name);

  // ── Bulk operations ───────────────────────────────────────────────────────

  Future<void> clearPreferences() => _prefs.remove(_themeModeKey);
}

/// Provider for [ThemeStorageService].
///
/// Depends on [sharedPreferencesProvider] which must be overridden in
/// main.dart before use.
@Riverpod(keepAlive: true)
ThemeStorageService themeStorageService(Ref ref) {
  final prefs = ref.watch(sharedPreferencesProvider);
  return ThemeStorageService(prefs);
}

/// Provider for [SharedPreferences].
///
/// Must be overridden in main.dart with an eagerly initialised instance.
@Riverpod(keepAlive: true)
SharedPreferences sharedPreferences(Ref ref) {
  throw UnimplementedError(
    'sharedPreferencesProvider must be overridden in ProviderScope',
  );
}
