import 'dart:convert';

import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';

/// Everything NOT-1 keeps on the device (FR-NOT-01, FR-NOT-04, FR-NOT-05).
///
/// **In the encrypted vault, in its own drawer (`notifications_`).** A stored notification
/// says "Your document 'Deed of Sale — 14 Mabini St' is ready", which names the act and
/// the property; SEC-05 puts that in app-private encrypted storage, and the sign-out purge
/// clears it so the next user of a shared handset cannot read the last one's messages.
///
/// The device token is here for one reason: FR-NOT-01 requires de-registration on
/// sign-out, and by then the plugin may no longer produce the token that has to be
/// retired. Keeping it is what makes the de-registration possible, and it is a credential
/// for *receiving* this user's notifications, which is precisely why it is in the vault
/// and not in shared preferences.
class NotificationStore {
  const NotificationStore(
    this._storage, {
    DateTime Function() now = DateTime.now,
  }) : _now = now;

  final SecureKeyValueStore _storage;

  /// The clock the retention rule is applied against (NTF-17); injectable for tests.
  final DateTime Function() _now;

  static const String prefix = 'notifications_';
  static const String inboxKey = '${prefix}inbox';
  static const String preferencesKey = '${prefix}preferences';
  static const String tokenKey = '${prefix}device_token';
  static const String prePromptDeclinedKey = '${prefix}pre_prompt_declined';

  /// Writes [inbox], pruned to NTF-17's retention rule first, so the drawer never holds
  /// more than the rule allows however the list was built.
  Future<void> saveInbox(NotificationInbox inbox) => _storage.write(
    inboxKey,
    jsonEncode(
      inbox
          .pruned(_now())
          .notifications
          .map((AppNotification n) => n.toJson())
          .toList(),
    ),
  );

  /// The stored inbox, or an empty one.
  ///
  /// Unreadable rows are dropped individually rather than costing the whole list — see
  /// [AppNotification.fromJson].
  Future<NotificationInbox> readInbox() async {
    final String? raw = await _storage.read(inboxKey);
    if (raw == null || raw.isEmpty) return NotificationInbox.empty;
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! List) return NotificationInbox.empty;
      // Pruned on read as well (NTF-17), so an install that stored more before the rule
      // existed is trimmed the first time it is opened, not left waiting for a write.
      return NotificationInbox(
        decoded
            .whereType<Map<String, Object?>>()
            .map(AppNotification.fromJson)
            .nonNulls
            .toList(),
      ).pruned(_now());
    } on FormatException {
      return NotificationInbox.empty;
    }
  }

  Future<void> savePreferences(NotificationPreferences preferences) =>
      _storage.write(preferencesKey, jsonEncode(preferences.toJson()));

  /// The stored preferences, or the defaults.
  ///
  /// Defaults on any failure, and the defaults are *permissive* — a corrupted preferences
  /// blob must not silently switch off the notification telling a user their notary is
  /// waiting. Quiet hours default to unset for the same reason: the app proposes 9pm–7am
  /// on the settings screen, it does not impose it on someone who never opened it.
  Future<NotificationPreferences> readPreferences() async {
    final String? raw = await _storage.read(preferencesKey);
    if (raw == null || raw.isEmpty) return const NotificationPreferences();
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! Map<String, Object?>) {
        return const NotificationPreferences();
      }
      return NotificationPreferences.fromJson(decoded);
    } on FormatException {
      return const NotificationPreferences();
    }
  }

  Future<void> saveToken(String token) => _storage.write(tokenKey, token);
  Future<String?> readToken() => _storage.read(tokenKey);

  Future<void> declinePrePrompt() =>
      _storage.write(prePromptDeclinedKey, 'true');

  Future<bool> hasDeclinedPrePrompt() async =>
      await _storage.read(prePromptDeclinedKey) == 'true';

  /// Clears the whole drawer (FR-AU-05, SEC-05).
  ///
  /// Wired into AUTH-1's `SignOutPurge` as an extra purge. Deletes each key by name rather
  /// than by prefix scan: a key this ticket adds later and forgets to list should show up
  /// as a failing test, not as data quietly surviving sign-out.
  Future<void> clear() async {
    await _storage.delete(inboxKey);
    await _storage.delete(preferencesKey);
    await _storage.delete(tokenKey);
    await _storage.delete(prePromptDeclinedKey);
  }
}
