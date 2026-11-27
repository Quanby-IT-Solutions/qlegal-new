import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/services/storage/theme_storage_service.dart';

part 'pending_daily_liveness_store.g.dart';

/// The daily liveness attempt the user was sent away to finish.
///
/// **The same problem [PendingLivenessStore] solves, one scope wider.** The hosted check
/// opens a browser over the app, Android may kill the backgrounded process while the
/// provider has the screen, and only `POST /sessions/liveness/daily/complete` promotes the
/// server's `pending` row to `pass`. An attempt held in a `State` field dies with the
/// process, and the user's passed selfie is never heard about — a loop with no exit.
///
/// **Not keyed on anything, unlike the per-appointment store.** The daily check has no
/// appointment to key on, and it deliberately has no date key either: a transaction belongs
/// to the row `startDailyLiveness` created for it, whose `validForDate` was fixed then, so
/// completing yesterday's id promotes yesterday's row and grants nothing today. The server
/// is the guard, which means a stale id is harmless rather than dangerous — and clearing it
/// eagerly is the behaviour that actually loses work.
///
/// `SharedPreferences`, not the Keychain: a transaction id is a receipt for work already
/// done, not a credential (SEC-02).
abstract interface class PendingDailyLivenessStore {
  /// The outstanding attempt, or null when there is none.
  String? read();

  Future<void> write(String transactionId);

  Future<void> clear();
}

/// The shipped store.
class PrefsPendingDailyLivenessStore implements PendingDailyLivenessStore {
  const PrefsPendingDailyLivenessStore(this._prefs);

  final SharedPreferences _prefs;

  static const String storageKey = 'daily_pending_liveness';

  @override
  String? read() {
    final String? raw = _prefs.getString(storageKey);
    if (raw == null || raw.isEmpty) return null;
    return raw;
  }

  @override
  Future<void> write(String transactionId) =>
      _prefs.setString(storageKey, transactionId);

  @override
  Future<void> clear() => _prefs.remove(storageKey);
}

/// Used where preferences were never initialised.
class ForgetfulPendingDailyLivenessStore implements PendingDailyLivenessStore {
  const ForgetfulPendingDailyLivenessStore();

  @override
  String? read() => null;

  @override
  Future<void> write(String transactionId) async {}

  @override
  Future<void> clear() async {}
}

@Riverpod(keepAlive: true)
PendingDailyLivenessStore pendingDailyLivenessStore(Ref ref) =>
    PrefsPendingDailyLivenessStore(ref.watch(sharedPreferencesProvider));
