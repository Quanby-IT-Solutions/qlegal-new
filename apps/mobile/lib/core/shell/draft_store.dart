import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// The vault [DraftStore] writes into.
///
/// An interface rather than `FlutterSecureStorage` directly, for the same reason
/// [ConnectivityProbe] is one: it makes the store testable without a platform channel,
/// and it makes the boundary between FND-6's drawer and AUTH-1's explicit rather than
/// implied.
abstract interface class SecureKeyValueStore {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
  Future<void> delete(String key);
  Future<Map<String, String>> readAll();
}

/// The shipped implementation: Keychain on iOS, Keystore-backed on Android.
/// A [SecureKeyValueStore] backed by ordinary shared preferences.
///
/// **For material that is not personal.** SEC-02's argument is that the vault stays
/// auditable only while it has few doors, and every door is a deliberate decision recorded
/// in `VAULT_DOORS`. Putting a maintenance flag and three feature booleans behind an
/// encrypted door would add a door for data that identifies nobody, and make the audit's
/// list longer without making anything safer.
///
/// It implements the same interface so a store can be written once and pointed at either
/// drawer — and so the choice of drawer is a visible one-line decision at the provider
/// rather than an assumption baked into the store.
///
/// **Never for credentials, session material or document metadata.** The storage audit
/// enforces that separately by looking for credential-shaped keys in preferences.
class PreferencesKeyValueStore implements SecureKeyValueStore {
  const PreferencesKeyValueStore(this._prefs);

  final SharedPreferences _prefs;

  @override
  Future<String?> read(String key) async => _prefs.getString(key);

  @override
  Future<void> write(String key, String value) async =>
      _prefs.setString(key, value);

  @override
  Future<void> delete(String key) async => _prefs.remove(key);

  @override
  Future<Map<String, String>> readAll() async => <String, String>{
    for (final String key in _prefs.getKeys())
      if (_prefs.get(key) is String) key: _prefs.getString(key)!,
  };
}

class FlutterSecureKeyValueStore implements SecureKeyValueStore {
  const FlutterSecureKeyValueStore(this._storage);

  final FlutterSecureStorage _storage;

  @override
  Future<String?> read(String key) => _storage.read(key: key);

  @override
  Future<void> write(String key, String value) =>
      _storage.write(key: key, value: value);

  @override
  Future<void> delete(String key) => _storage.delete(key: key);

  @override
  Future<Map<String, String>> readAll() => _storage.readAll();
}

/// Keeps what the user typed when the network takes it away (NFR-OFF-03).
///
/// NFR-OFF-03 requires form input to be "preserved locally and submitted on return". The
/// requirement is short; the decision inside it is not.
///
/// **Drafts live in Keychain/Keystore-backed storage, not shared preferences.** A draft of
/// an onboarding form contains the user's name, their email address and — by ONB-7 — their
/// answers about identity documents. That is personal data under RA 10173 sitting at rest
/// on a device that gets lost. Shared preferences is a plist an iOS backup copies in
/// clear; it is the right place for a text-size step and the wrong place for this.
///
/// **Distinct from AUTH-1's token store.** D-02 makes AUTH-1 "the only code that touches
/// the token store", and that rule holds: this uses its own key namespace ([_prefix]) and
/// never reads or writes an `auth_` key. Same vault, different drawer.
class DraftStore {
  const DraftStore(this._storage);

  final SecureKeyValueStore _storage;

  /// Namespaced so a purge can find every draft without knowing what steps exist, and so
  /// nothing here can collide with AUTH-1's keys.
  static const String _prefix = 'draft_';

  static String keyFor(String stepId) => '$_prefix$stepId';

  /// Saves the in-progress values for [stepId].
  ///
  /// Saving an empty map deletes the draft rather than storing `{}` — a step the user
  /// cleared should not come back pre-filled with nothing, and an empty record is
  /// indistinguishable from a real one at read time.
  Future<void> save(String stepId, Map<String, String> values) async {
    if (values.isEmpty) {
      await clear(stepId);
      return;
    }
    await _storage.write(keyFor(stepId), jsonEncode(values));
  }

  /// Reads the draft for [stepId], or an empty map.
  ///
  /// A corrupt or unreadable value returns empty and removes itself. The alternative —
  /// throwing — turns a stale draft into a screen that cannot open at all, which is a
  /// worse outcome than losing the draft it was trying to protect.
  Future<Map<String, String>> read(String stepId) async {
    final String? raw = await _storage.read(keyFor(stepId));
    if (raw == null || raw.isEmpty) return const <String, String>{};
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! Map) {
        await clear(stepId);
        return const <String, String>{};
      }
      return <String, String>{
        for (final MapEntry<Object?, Object?> entry in decoded.entries)
          if (entry.key is String && entry.value is String)
            entry.key! as String: entry.value! as String,
      };
    } on FormatException {
      await clear(stepId);
      return const <String, String>{};
    }
  }

  Future<bool> has(String stepId) async => (await read(stepId)).isNotEmpty;

  Future<void> clear(String stepId) => _storage.delete(keyFor(stepId));

  /// Removes every draft. Called by the sign-out purge (AUTH-1, FR-AU-05, SEC-05) and by
  /// the end of a completed flow — a finished onboarding must not leave the user's
  /// identity answers on the device indefinitely (SEC-05, open item #14).
  Future<void> clearAll() async {
    final Map<String, String> all = await _storage.readAll();
    for (final String key in all.keys) {
      if (key.startsWith(_prefix)) await _storage.delete(key);
    }
  }
}
