import 'dart:convert';

import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/shell/draft_store.dart';

/// The only place session material is kept (SEC-02, SEC-03, SEC-04).
///
/// D-02 makes AUTH-1 "the only code that touches the token store", and this is that code.
/// It reuses FND-6's [SecureKeyValueStore] rather than declaring a second abstraction over
/// the same vault — the boundary between the two owners is the **key namespace**, not the
/// storage mechanism, and a test asserts each leaves the other's keys alone.
///
/// Three properties SEC-02..04 depend on, each of which is a decision rather than an
/// accident:
///
/// * **Keychain/Keystore only.** Never shared preferences, never a file, never a cookie
///   jar on disk. iOS includes the documents directory in device and iCloud backups, so a
///   token written there is a token in a backup (SEC-04).
/// * **Nothing is logged.** [Session.toString] reveals only the expiry, so a `print`
///   somebody adds while debugging cannot become an incident.
/// * **The purge is explicit.** Clearing "everything" by wiping the vault would take
///   FND-6's drafts with it by accident rather than by intent; this removes what it owns
///   and [SignOutPurge] coordinates the rest.
class TokenStore {
  const TokenStore(this._storage);

  final SecureKeyValueStore _storage;

  /// Namespaced so a purge can find every key it owns, and so nothing here collides with
  /// FND-6's `draft_` drawer.
  static const String prefix = 'auth_';
  static const String sessionKey = '${prefix}session';

  /// Reads the persisted session, or `null`.
  ///
  /// A corrupt or partial record reads as "no session" and deletes itself. The
  /// alternative — throwing — turns unreadable storage into an app that cannot launch,
  /// and the user's remedy for that is deleting the app.
  Future<Session?> read() async {
    final String? raw = await _storage.read(sessionKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! Map) {
        await clear();
        return null;
      }
      final Session? session = Session.fromJson(
        decoded.cast<String, Object?>(),
      );
      if (session == null) await clear();
      return session;
    } on FormatException {
      await clear();
      return null;
    }
  }

  Future<void> write(Session session) =>
      _storage.write(sessionKey, jsonEncode(session.toJson()));

  /// Removes everything this store owns. Leaves other namespaces untouched.
  Future<void> clear() async {
    final Map<String, String> all = await _storage.readAll();
    for (final String key in all.keys) {
      if (key.startsWith(prefix)) await _storage.delete(key);
    }
  }
}
