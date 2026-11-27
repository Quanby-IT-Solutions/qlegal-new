import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/services/storage/theme_storage_service.dart';

part 'daily_liveness_prompt_store.g.dart';

/// How long "Remind me later" holds the launch prompt back.
///
/// Web's figure, kept (`daily-liveness-notice.tsx`). It is deliberately as long as the pass
/// it is asking for: a notice that returns the same day a user declined it is nagging, and
/// the gates still refuse without a pass, so nothing is lost by waiting.
const Duration dailyLivenessPromptSnooze = Duration(hours: 24);

/// Whether the user has told the launch prompt to come back later.
///
/// **Keyed on the account**, as web keys its `localStorage` entry: a shared phone must not
/// carry one user's dismissal into the next user's session, and the prompt is about a check
/// only the signed-in account can take.
abstract interface class DailyLivenessPromptStore {
  /// Whether the prompt is currently held back for [userId].
  bool isSnoozed(String userId);

  /// Holds the prompt back for [dailyLivenessPromptSnooze] from now.
  Future<void> snooze(String userId, {required DateTime now});

  /// Lets it show again — called once the check passes, so the next day starts clean.
  Future<void> clear(String userId);
}

/// The shipped store.
class PrefsDailyLivenessPromptStore implements DailyLivenessPromptStore {
  const PrefsDailyLivenessPromptStore(this._prefs);

  final SharedPreferences _prefs;

  static const String keyPrefix = 'daily_liveness_prompt_snoozed_until:';

  static String keyFor(String userId) => '$keyPrefix$userId';

  @override
  bool isSnoozed(String userId) {
    final int? until = _prefs.getInt(keyFor(userId));
    if (until == null) return false;
    // An expired entry is removed on read rather than left to accumulate. Fire-and-forget:
    // the answer below does not depend on the write landing, and `isSnoozed` is called
    // during build where awaiting is not available.
    if (DateTime.now().millisecondsSinceEpoch >= until) {
      _prefs.remove(keyFor(userId)).ignore();
      return false;
    }
    return true;
  }

  @override
  Future<void> snooze(String userId, {required DateTime now}) => _prefs.setInt(
    keyFor(userId),
    now.add(dailyLivenessPromptSnooze).millisecondsSinceEpoch,
  );

  @override
  Future<void> clear(String userId) => _prefs.remove(keyFor(userId));
}

/// Used where preferences were never initialised.
///
/// Never snoozed, which errs towards showing the prompt — the check is a precondition for
/// joining a meeting, so the honest failure is one notice too many rather than a user who
/// reaches a lobby and cannot get in.
class ForgetfulDailyLivenessPromptStore implements DailyLivenessPromptStore {
  const ForgetfulDailyLivenessPromptStore();

  @override
  bool isSnoozed(String userId) => false;

  @override
  Future<void> snooze(String userId, {required DateTime now}) async {}

  @override
  Future<void> clear(String userId) async {}
}

@Riverpod(keepAlive: true)
DailyLivenessPromptStore dailyLivenessPromptStore(Ref ref) =>
    PrefsDailyLivenessPromptStore(ref.watch(sharedPreferencesProvider));
