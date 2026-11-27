import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/services/storage/theme_storage_service.dart';

/// That this account ticked "I agree" on the terms step, while the server could not record
/// it yet (MQA-13 AG).
///
/// **Why the phone keeps it.** The server records the acceptance only once identity is
/// verified (`assertPlatformEntryKycVerified`, platform entry), so an account that agreed
/// and then left the identity check owed the terms again on every launch and had to tick
/// the box again. The agreement is kept here, for this account only, and sent the moment
/// the server will take it; until then the terms step offers the identity check instead
/// of the box.
///
/// One account at a time: the account reference and the time, nothing else. Another
/// account signing in on the phone reads nothing.
class TermsConsentMemory {
  const TermsConsentMemory(this._prefs);

  /// Remembers nothing: where the app's preferences were never provided (a widget test
  /// that mounts the step alone). The step then behaves as it did before MQA-13 AG.
  const TermsConsentMemory.none() : _prefs = null;

  final SharedPreferences? _prefs;

  static const String storageKey = 'terms_consent_pending';

  /// When [accountId] agreed, or null when this phone holds no agreement of theirs.
  DateTime? givenBy(String accountId) {
    final SharedPreferences? prefs = _prefs;
    if (accountId.isEmpty || prefs == null) return null;
    final String? raw = prefs.getString(storageKey);
    if (raw == null) return null;
    try {
      final Object? json = jsonDecode(raw);
      if (json is! Map<String, Object?> || json['account'] != accountId) {
        return null;
      }
      final Object? at = json['at'];
      return at is String ? DateTime.tryParse(at) : null;
    } on FormatException {
      return null;
    }
  }

  Future<void> remember(String accountId, DateTime at) async {
    final SharedPreferences? prefs = _prefs;
    if (accountId.isEmpty || prefs == null) return;
    await prefs.setString(
      storageKey,
      jsonEncode(<String, Object?>{
        'account': accountId,
        'at': at.toUtc().toIso8601String(),
      }),
    );
  }

  /// Called once the server has recorded the acceptance.
  Future<void> forget() async => _prefs?.remove(storageKey);
}

final Provider<TermsConsentMemory> termsConsentMemoryProvider =
    Provider<TermsConsentMemory>((Ref ref) {
      try {
        return TermsConsentMemory(ref.watch(sharedPreferencesProvider));
      } on Object {
        return const TermsConsentMemory.none();
      }
    });
