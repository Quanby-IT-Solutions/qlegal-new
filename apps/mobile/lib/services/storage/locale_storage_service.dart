import 'package:flutter/widgets.dart';
import 'package:mobile/core/l10n/app_locales.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:shared_preferences/shared_preferences.dart';

part 'locale_storage_service.g.dart';

/// Persists the chosen language (FR-SET-02, via the LOC-1 engine).
///
/// Stored as a BCP-47 tag — `en`, `fil`, `en-PH` — rather than an index or an enum name,
/// so a stored preference survives the supported-locale list changing when Annex E open
/// item #10 is answered. An index would silently become a different language.
///
/// `shared_preferences`, not secure storage: a language choice is a preference, not a
/// credential, and SEC-02 reserves the Keychain/Keystore for the session.
class LocaleStorageService {
  LocaleStorageService(this._prefs);

  final SharedPreferences _prefs;

  static const String _localeKey = 'locale_tag';

  /// The stored choice, or `null` if none was made or the stored tag is no longer
  /// supported. The two are deliberately indistinguishable to callers here — the
  /// resolution rule lives in [AppLocale.resolve].
  Locale? getLocale() => AppLocale.parse(_prefs.getString(_localeKey));

  Future<void> setLocale(Locale locale) =>
      _prefs.setString(_localeKey, AppLocale.tag(locale));

  /// Clears the choice, returning the app to device-then-fallback resolution.
  Future<void> clear() => _prefs.remove(_localeKey);
}

/// Provider for [LocaleStorageService].
@Riverpod(keepAlive: true)
LocaleStorageService localeStorageService(Ref ref) =>
    LocaleStorageService(ref.watch(sharedPreferencesProvider));
