import 'package:mobile/core/shell/draft_store.dart';

/// Which account the per-user data on this device belongs to (FR-AU-05, SEC-05).
///
/// `SignOutPurge` answers "the user left"; this answers "a *different* user arrived",
/// which is not the same event and is the one nothing was watching. Signing out is only
/// one of the ways the person holding the handset changes: a session can expire or be
/// revoked, a second account can be signed into on a shared phone, and the app can be
/// killed between the two so that nothing in memory remembers who was here. Each of those
/// reaches sign-in with the previous holder's cached documents still on disk, and
/// `DocumentListController` answers from that cache before any request goes out — so the
/// new account's first screen is the old account's document titles (`QA-HOME-1` F2).
///
/// **Its own drawer (`owner_`), deliberately outside AUTH-1's `auth_` namespace.**
/// `SessionController.expire` clears the token store, and clearing it must not take this
/// with it: an expired session followed by a different sign-in is precisely the path that
/// leaks, so the marker has to outlive the credential it describes. Same vault, different
/// drawer, exactly as `DraftStore` is to `TokenStore`.
///
/// **An account reference, never an email or a name.** `Session` carries no email by
/// AUTH-1's design (`WN-048`); this stores the same opaque server-side id and nothing
/// else, so a comparison is possible without a second identity landing on the device.
class LocalDataOwner {
  const LocalDataOwner(this._storage);

  final SecureKeyValueStore _storage;

  static const String prefix = 'owner_';
  static const String accountKey = '${prefix}account';

  /// The account the local per-user data belongs to, or `null` when nothing is recorded.
  ///
  /// `null` means "no per-user data is claimed by anyone here" — a fresh install, or the
  /// state a completed purge leaves behind. It is never treated as "the same user".
  Future<String?> read() async {
    final String? raw = await _storage.read(accountKey);
    return raw == null || raw.isEmpty ? null : raw;
  }

  /// Records [accountReference] as the owner of whatever is cached on this device.
  ///
  /// **An empty reference is not recorded.** `HttpAuthClient` returns an empty string when
  /// the server's session response carries no user id, and writing that would replace a
  /// known owner with a value that matches nobody. Keeping the last known owner means the
  /// next session that does carry an id is still compared against a real one.
  Future<void> record(String accountReference) async {
    if (accountReference.isEmpty) return;
    await _storage.write(accountKey, accountReference);
  }

  /// Forgets the owner. Called by sign-out, once the purge has emptied what it named.
  Future<void> clear() => _storage.delete(accountKey);

  /// Whether adopting a session for [accountReference] means the holder has changed.
  ///
  /// **Both references have to be present.** An unknown incoming reference cannot be told
  /// apart from the recorded one, and treating it as a change would purge the user's own
  /// cache on an ordinary token renewal, which also goes through
  /// `SessionController.adopt`. The conservative answer there is "no change"; the cost is
  /// that a backend that stopped sending `user.id` would disable this check rather than
  /// misfire it, which is the failure that loses no data.
  static bool isDifferentAccount({
    required String? recorded,
    required String incoming,
  }) =>
      recorded != null &&
      recorded.isNotEmpty &&
      incoming.isNotEmpty &&
      recorded != incoming;
}
