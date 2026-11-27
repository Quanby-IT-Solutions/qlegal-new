import 'package:mobile/core/analytics/analytics_consent.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:shared_preferences/shared_preferences.dart';

part 'analytics_storage_service.g.dart';

/// Persists the analytics consent decision (SEC-09).
///
/// `SharedPreferences` rather than secure storage, deliberately: the value is a yes/no
/// about telemetry, not a credential, and SEC-02..04 reserve the Keychain/Keystore for
/// tokens. What it must *not* be is absent — an app that forgets the answer asks again,
/// and an app that asks again after "no" is an app that is arguing.
///
/// **The decision itself is recorded by ONB-7** (SEC-08: what was agreed, when, and to
/// which version). This is only where the switch is kept between launches.
class AnalyticsStorageService {
  AnalyticsStorageService(this._prefs);

  final SharedPreferences _prefs;

  static const String _consentKey = 'analytics_consent';

  /// Defaults to [AnalyticsConsent.unknown] — never to granted. Absence of an answer is
  /// not an answer.
  AnalyticsConsent getConsent() {
    final String? stored = _prefs.getString(_consentKey);
    if (stored == null) return AnalyticsConsent.unknown;
    return AnalyticsConsent.values
            .where((AnalyticsConsent c) => c.name == stored)
            .firstOrNull ??
        AnalyticsConsent.unknown;
  }

  Future<void> setConsent(AnalyticsConsent consent) =>
      _prefs.setString(_consentKey, consent.name);

  /// Clears the decision. Called on sign-out purge (AUTH-1, SEC-05).
  Future<void> clear() => _prefs.remove(_consentKey);
}

/// Provider for [AnalyticsStorageService].
@Riverpod(keepAlive: true)
AnalyticsStorageService analyticsStorageService(Ref ref) =>
    AnalyticsStorageService(ref.watch(sharedPreferencesProvider));
