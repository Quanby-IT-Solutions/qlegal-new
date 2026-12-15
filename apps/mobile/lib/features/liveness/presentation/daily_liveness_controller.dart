import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/features/liveness/data/daily_liveness_client.dart';
import 'package:mobile/features/liveness/data/hosted_check_opener.dart';
import 'package:mobile/features/liveness/data/daily_liveness_prompt_store.dart';
import 'package:mobile/features/liveness/data/pending_daily_liveness_store.dart';
import 'package:mobile/features/session/data/http_session_liveness.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';

part 'daily_liveness_controller.g.dart';

/// The daily check's transport.
@Riverpod(keepAlive: true)
DailyLivenessClient dailyLivenessClient(Ref ref) =>
    HttpDailyLivenessClient(ref.watch(dioProvider));

/// Where today's check stands, for every screen that asks.
///
/// One value, rather than each surface deciding for itself: the Settings card, the launch
/// prompt and the session lobby all answer the same question, and three readings of it
/// would drift.
class DailyLiveness {
  const DailyLiveness({
    required this.isRequired,
    required this.isComplete,
    this.validForDate,
    this.wasRefused = false,
  });

  /// What a user the rule does not touch holds — and the safe answer for an unreadable
  /// profile, because prompting someone for a check the platform never asked of them is
  /// its own defect.
  const DailyLiveness.notRequired()
    : isRequired = false,
      isComplete = true,
      validForDate = null,
      wasRefused = false;

  final bool isRequired;
  final bool isComplete;

  /// The server's `YYYY-MM-DD` for the pass, shown rather than computed — the calendar day
  /// is Asia/Manila's, and a phone in another timezone would draw a different date beside
  /// the same pass.
  final String? validForDate;

  /// The provider ran and said no. A different sentence from "not done yet": the user has
  /// already tried, and needs to know it failed rather than that it is pending.
  final bool wasRefused;

  /// Whether the user owes the check right now — the question screens actually ask.
  bool get isOutstanding => isRequired && !isComplete;
}

/// What starting the check did, for a caller that has to say something about it.
enum DailyLivenessStartOutcome {
  /// The server already held a pass, so nothing opened. Honouring this saves the user a
  /// selfie they do not owe.
  alreadyPassed,

  /// The provider is open in the browser; [DailyLivenessController.finish] settles it when
  /// the user comes back.
  opened,

  /// Nothing could be opened — no URL, or the launcher refused.
  couldNotOpen,
}

/// Reads and runs the once-per-day check.
///
/// **The live status outranks the cached profile, which is where this diverges from web.**
/// `DailyLivenessCard` on web ORs `profile.dailyLivenessComplete` with the status query and
/// treats either as a pass, which is safe there because React Query refetches the profile
/// on mount and focus. Mobile's `currentProfileProvider` is `keepAlive` with the session as
/// its only reactive input, so a profile fetched yesterday evening still says "complete"
/// after midnight in Manila — the exact staleness that let a stale `identityStatus` send a
/// verified-looking user into a refused submission. The profile decides only whether the
/// rule *applies*; whether today is satisfied comes from the server.
@Riverpod(keepAlive: true)
class DailyLivenessController extends _$DailyLivenessController {
  @override
  Future<DailyLiveness> build() async {
    final UserProfile? profile = await ref.watch(currentProfileProvider.future);
    if (profile == null || !profile.dailyLivenessRequired) {
      return const DailyLiveness.notRequired();
    }

    try {
      final SessionLiveness status = await ref
          .read(dailyLivenessClientProvider)
          .status();
      if (status.isVerified) await _clearPromptSnooze(profile.id);
      return DailyLiveness(
        isRequired: true,
        isComplete: status.isVerified,
        validForDate: status.isVerified
            ? profile.dailyLivenessValidForDate
            : null,
        wasRefused: status.wasRefused,
      );
    } on Object {
      // **Falls back to the profile rather than to a verdict.** A status read that could
      // not run is not evidence either way, and the profile's answer is the last thing the
      // server actually said. Guessing "outstanding" here would put a prompt in front of a
      // user whose only problem is a dropped connection.
      return DailyLiveness(
        isRequired: true,
        isComplete: profile.dailyLivenessComplete,
        validForDate: profile.dailyLivenessValidForDate,
      );
    }
  }

  /// Forgets a "remind me later" once the check it was declining has passed.
  ///
  /// **A deliberate divergence from web**, which calls `dismissDialog()` on a successful
  /// start and therefore *writes* a 24-hour snooze at the moment the pass is granted. The
  /// notice is hidden either way while the pass holds, so that costs web nothing today —
  /// but tomorrow's requirement is a new one, and a user who signs in less than 24 hours
  /// later meets it with the prompt already suppressed by a dismissal that belonged to
  /// yesterday. Clearing here cannot produce a spurious prompt (the prompt only appears
  /// when the check is outstanding) and guarantees each day starts on its own footing.
  Future<void> _clearPromptSnooze(String userId) =>
      ref.read(dailyLivenessPromptStoreProvider).clear(userId);

  /// Opens the provider's hosted check.
  ///
  /// Never called on the user's behalf by a screen appearing: opening a browser at someone
  /// who has just arrived takes the screen away from them without being asked. The surfaces
  /// state what is needed and the user chooses when — the same rule the lobby's own check
  /// follows.
  ///
  /// Throws whatever the transport throws, including the server's `PRECONDITION_FAILED`
  /// when identity is not verified. The caller says so; this does not swallow it.
  Future<DailyLivenessStartOutcome> start() async {
    final LivenessStart started = await ref
        .read(dailyLivenessClientProvider)
        .start();

    if (started.alreadyVerified) {
      refresh();
      return DailyLivenessStartOutcome.alreadyPassed;
    }
    if (!started.canOpen) return DailyLivenessStartOutcome.couldNotOpen;

    final bool opened = await ref.read(hostedCheckOpenerProvider)(
      Uri.parse(started.redirectUrl!),
      mode: LaunchMode.externalApplication,
    );
    if (!opened) return DailyLivenessStartOutcome.couldNotOpen;

    // Written only once the browser actually opened, or a failed launch would leave the
    // app waiting on a result that was never started. On disk, so the attempt outlives a
    // process the OS reclaims while the provider has the screen.
    await ref
        .read(pendingDailyLivenessStoreProvider)
        .write(started.transactionId);
    return DailyLivenessStartOutcome.opened;
  }

  /// Settles an outstanding attempt, then re-reads where the check stands.
  ///
  /// Called when the app resumes. Safe to call with nothing pending — it returns without
  /// touching the network.
  ///
  /// **The attempt is forgotten only once the server has answered.** Clearing it on any
  /// outcome throws away the result of a user who glanced back at the app mid-check: the
  /// provider is still working in that case, and the real return moments later would have
  /// nothing left to complete.
  Future<void> finish() async {
    final PendingDailyLivenessStore store = ref.read(
      pendingDailyLivenessStoreProvider,
    );
    final String? transactionId = store.read();
    if (transactionId == null) return;

    bool answered = false;
    try {
      final SessionLiveness result = await ref
          .read(dailyLivenessClientProvider)
          .complete(transactionId);
      // An unfinished check also answers 200, as `PENDING` with no decision.
      answered = result.isVerified || result.wasRefused;
    } on Object {
      // The attempt may simply not be finished. Nothing is claimed either way; the status
      // read in [refresh] is what decides, and the attempt is held for the next return.
    }
    if (answered) await store.clear();
    refresh();
  }

  /// Re-reads the check, and the profile with it.
  ///
  /// Both, because `dailyLivenessRequired` is the profile's to answer and a pass recorded
  /// here changes `dailyLivenessComplete` there — leaving the cached profile behind is what
  /// made the same field disagree with itself elsewhere in this app.
  ///
  /// **Returns without waiting for the rebuild.** Every surface reads this through
  /// `ref.watch`, so the new value arrives by rebuild rather than by return; awaiting
  /// `future` here would only have callers wait on a value none of them read.
  void refresh() {
    ref.invalidate(currentProfileProvider);
    ref.invalidateSelf();
  }
}
