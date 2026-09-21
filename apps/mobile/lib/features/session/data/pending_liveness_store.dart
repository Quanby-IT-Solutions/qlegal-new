import 'dart:convert';

import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/services/storage/theme_storage_service.dart';

part 'pending_liveness_store.g.dart';

/// The liveness attempt the user was sent away to finish (`WN-191`).
///
/// **The provider runs in a browser, and the app may not be alive when it ends.** The
/// hosted check opens Chrome or Safari over the app; Android is free to kill a backgrounded
/// Flutter process while that happens, and on a low-memory phone it routinely does. The
/// lobby held the attempt's transaction id in a `State` field, so a killed process lost it
/// — and only `POST /sessions/liveness/complete` promotes the server's `pending` row to
/// `pass`. The user's selfie passed at the provider, the server never heard, the lobby came
/// back saying "Identity check — required", and the same device would lose the next attempt
/// the same way. That is a loop with no exit, in front of a notary who is waiting.
///
/// Web has no equivalent problem: the hosted flow redirects into the same tab at
/// `/appointments/liveness/callback`, which reads the transaction id out of the URL. A
/// phone gets no callback, so the attempt has to outlive the process instead.
///
/// `SharedPreferences`, not the Keychain: a transaction id is a receipt for work already
/// done, not a credential, and SEC-02 reserves the encrypted vault for tokens — the same
/// line `IntentStore` draws.
abstract interface class PendingLivenessStore {
  /// The outstanding attempt for [appointmentId], or null when there is none.
  ///
  /// **Scoped to the appointment on purpose.** Liveness is per appointment, so completing
  /// yesterday's transaction against today's session would claim a pass the server never
  /// granted for it.
  String? read(String appointmentId);

  Future<void> write({
    required String appointmentId,
    required String transactionId,
  });

  Future<void> clear();
}

/// The shipped store.
class PrefsPendingLivenessStore implements PendingLivenessStore {
  const PrefsPendingLivenessStore(this._prefs);

  final SharedPreferences _prefs;

  static const String storageKey = 'session_pending_liveness';

  @override
  String? read(String appointmentId) {
    final String? raw = _prefs.getString(storageKey);
    if (raw == null || raw.isEmpty) return null;
    final Object? decoded = _decode(raw);
    if (decoded is! Map<String, Object?>) return null;
    if (decoded['appointmentId'] != appointmentId) return null;
    final Object? transactionId = decoded['transactionId'];
    if (transactionId is! String || transactionId.isEmpty) return null;
    return transactionId;
  }

  @override
  Future<void> write({
    required String appointmentId,
    required String transactionId,
  }) => _prefs.setString(
    storageKey,
    jsonEncode(<String, String>{
      'appointmentId': appointmentId,
      'transactionId': transactionId,
    }),
  );

  @override
  Future<void> clear() => _prefs.remove(storageKey);

  /// **One key rather than two.** Two `setString` calls can be interrupted between them,
  /// and half a record — an appointment with no transaction, or worse, this appointment
  /// paired with the previous attempt's id — is more dangerous than no record at all.
  static Object? _decode(String raw) {
    try {
      return jsonDecode(raw);
    } on FormatException {
      // Written by an older build, or corrupted. Forgetting is safe: the user runs the
      // check again, which is exactly what happened before this store existed.
      return null;
    }
  }
}

/// Used where preferences were never initialised.
///
/// Forgets everything, which is the pre-existing behaviour rather than a new failure.
class ForgetfulPendingLivenessStore implements PendingLivenessStore {
  const ForgetfulPendingLivenessStore();

  @override
  String? read(String appointmentId) => null;

  @override
  Future<void> write({
    required String appointmentId,
    required String transactionId,
  }) async {}

  @override
  Future<void> clear() async {}
}

@Riverpod(keepAlive: true)
PendingLivenessStore pendingLivenessStore(Ref ref) =>
    PrefsPendingLivenessStore(ref.watch(sharedPreferencesProvider));
