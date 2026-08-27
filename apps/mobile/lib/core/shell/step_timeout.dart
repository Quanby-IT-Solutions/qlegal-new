import 'dart:async';

import 'package:flutter/foundation.dart';

/// The floor SF-23 sets: **no step anywhere may time out in under five minutes.**
///
/// A constant rather than a convention, because the requirement is absolute and the
/// temptation is local — a screen author with a flaky test reaches for thirty seconds and
/// nobody notices until an older user is timed out mid-form. Every timed step in the app
/// is constructed through [StepTimeout], whose constructor refuses anything shorter, and
/// `scripts/mobile/shell-gate.mjs` refuses a raw `Duration` used as a timeout elsewhere.
const Duration kMinimumStepTimeout = Duration(minutes: 5);

/// How long before expiry the user is warned.
const Duration kDefaultTimeoutWarning = Duration(minutes: 1);

/// Where a timed step is in its life.
enum StepTimeoutPhase {
  /// Running, with time to spare.
  running,

  /// Approaching expiry. The shell is showing the warning and the extension offer.
  warning,

  /// Expired. Entered data is preserved; the screen decides where the user goes.
  expired,
}

/// A step with a security timeout (SF-23, AC-A-09, FR-GEN-11).
///
/// SF-23 is three obligations that are usually implemented as one and get half-done:
///
/// 1. **Warn before expiry**, not at it. A dialog that appears to say "you have been
///    signed out" is not a warning, it is a notification of a loss.
/// 2. **Offer a one-tap extension.** One tap — not "sign in again to continue".
/// 3. **Preserve entered data if it expires anyway.** The user who missed the warning is
///    the user who most needs their typing back; [DraftStore] holds it.
///
/// All three live here so that no epic implements its own and gets a different answer.
class StepTimeout extends ChangeNotifier {
  StepTimeout({
    required this.duration,
    this.warnAfter = kDefaultTimeoutWarning,
    @visibleForTesting Timer Function(Duration, void Function())? scheduler,
  }) : assert(
         duration >= kMinimumStepTimeout,
         'SF-23: no step may impose a timeout shorter than five minutes. '
         'A senior user reading a form is not idle.',
       ),
       assert(
         warnAfter < duration,
         'SF-23 requires the warning to arrive *before* expiry. A warning at or after '
         'expiry is a notification of a loss, not a warning.',
       ),
       _schedule = scheduler ?? _defaultScheduler;

  /// The full life of the step. Never shorter than [kMinimumStepTimeout].
  final Duration duration;

  /// How long before expiry to warn.
  final Duration warnAfter;

  final Timer Function(Duration, void Function()) _schedule;

  static Timer _defaultScheduler(Duration d, void Function() f) => Timer(d, f);

  Timer? _warningTimer;
  Timer? _expiryTimer;
  StepTimeoutPhase _phase = StepTimeoutPhase.running;
  int _extensions = 0;

  StepTimeoutPhase get phase => _phase;

  /// How many times the user has asked for more time. Reported, never used to refuse:
  /// SF-23 sets no cap, and a cap invented here would be the app deciding that a user
  /// who reads slowly has read for long enough.
  int get extensionCount => _extensions;

  bool get isExpired => _phase == StepTimeoutPhase.expired;
  bool get isWarning => _phase == StepTimeoutPhase.warning;

  /// Starts, or restarts, the clock.
  void start() {
    _cancel();
    _phase = StepTimeoutPhase.running;
    _warningTimer = _schedule(duration - warnAfter, _enterWarning);
    _expiryTimer = _schedule(duration, _expire);
    notifyListeners();
  }

  /// The one tap SF-23 requires. Restarts the full duration from now.
  ///
  /// Returns `false` if the step had already expired — an extension is a way to *avoid*
  /// expiry, and silently reviving an expired step would leave the screen and the session
  /// disagreeing about whether the user is still authenticated.
  bool extend() {
    if (_phase == StepTimeoutPhase.expired) return false;
    _extensions++;
    start();
    return true;
  }

  /// The user finished in time.
  void complete() {
    _cancel();
    _phase = StepTimeoutPhase.running;
  }

  void _enterWarning() {
    if (_phase != StepTimeoutPhase.running) return;
    _phase = StepTimeoutPhase.warning;
    notifyListeners();
  }

  void _expire() {
    if (_phase == StepTimeoutPhase.expired) return;
    _phase = StepTimeoutPhase.expired;
    notifyListeners();
  }

  void _cancel() {
    _warningTimer?.cancel();
    _expiryTimer?.cancel();
    _warningTimer = null;
    _expiryTimer = null;
  }

  @override
  void dispose() {
    _cancel();
    super.dispose();
  }
}
