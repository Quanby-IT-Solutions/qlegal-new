import 'package:mobile/core/l10n/l10n.dart';

/// The essential control set (VID-2, FR-VID-04, SF-07, SF-10).
///
/// **Five, and the list is closed.** The criterion says controls are "limited to" these,
/// which makes the enum the enforcement: a sixth control cannot be added without editing a
/// list that says why it is closed. Annex A-2 screen 7 draws four — mic, camera, chat, end
/// — where "Chat" is FND-4's support channel and so *is* [help]; [speaker] is required by
/// the criterion and is the one the sheet does not draw (`WN-050`).
enum SessionControl {
  microphone,
  camera,

  /// Publishing this device's screen into the session (`WN-229`).
  ///
  /// **Drawn only where the platform can actually do it** — see `ScreenShareSupport`. It
  /// sits between the camera and the speaker because it is the other thing the notary can
  /// be shown, and because the two ends of the row are the ones people hit by accident:
  /// the microphone they need and the call they must not end.
  screenShare,
  speaker,
  help,
  leave;

  /// The label, which **changes with the state** so it always says what the tap will do
  /// rather than what is currently true. A button reading "Mute" while you are already
  /// muted is how someone ends up talking to nobody.
  String labelOf(AppL10n l10n, {required bool isActive}) => switch (this) {
    SessionControl.microphone =>
      isActive ? l10n.vidControlMute : l10n.vidControlUnmute,
    SessionControl.camera =>
      isActive ? l10n.vidControlCamera : l10n.vidControlCameraOff,
    SessionControl.screenShare =>
      isActive ? l10n.vidControlStopShare : l10n.vidControlShare,
    SessionControl.speaker => l10n.vidControlSpeaker,
    SessionControl.help => l10n.vidControlHelp,
    SessionControl.leave => l10n.vidControlEnd,
  };

  /// Whether leaving needs SF-24's confirmation. Only one control does, and it is the one
  /// that ends a legal proceeding mid-act.
  bool get isDestructive => this == SessionControl.leave;
}

/// Where the connection stands (VID-2, FR-VID-07).
///
/// **Whose connection dropped is part of the state.** The Definition of Done requires the
/// disconnect drill in *both* directions, and the two need different words: a user told
/// "reconnecting" when it was the notary who dropped will start restarting their router.
enum ConnectionPhase {
  /// Live.
  connected,

  /// The user's own connection went; the app is retrying.
  reconnectingSelf,

  /// **Nobody else has arrived yet** (`WN-202`).
  ///
  /// Distinct from [waitingForNotary], which says the notary's connection *dropped* — a
  /// claim that they were here and are now gone. Saying that to someone whose notary has
  /// simply not joined yet reports an incident that never happened, and invites them to
  /// leave a session that is fine.
  notaryNotJoinedYet,

  /// The notary dropped. The user should do nothing, and is told so.
  waitingForNotary,

  /// Automatic attempts are exhausted. The appointment is **not** lost.
  reconnectFailed,

  /// The session finished normally.
  ended,
}

/// The live session's state (VID-2).
class NotarialSessionState {
  const NotarialSessionState({
    this.phase = ConnectionPhase.connected,
    this.isMicrophoneOn = true,
    this.isCameraOn = true,
    this.isSpeakerOn = true,
    this.isSharingScreen = false,
    this.elapsed = Duration.zero,
    this.reconnectAttempt = 0,
    this.reconnectAttemptLimit,
    this.isConnectionWeak = false,
    this.isBatteryLow = false,
    this.hasAcknowledgedRecording = false,
    this.isCheckingEnd = false,
    this.timeLeft,
  });

  final ConnectionPhase phase;
  final bool isMicrophoneOn;
  final bool isCameraOn;
  final bool isSpeakerOn;

  /// Whether this device is publishing its screen (`WN-229`).
  ///
  /// Starts false and stays false on a platform that cannot share: the system's own
  /// consent dialog is what turns it true, and nothing here may assume its answer.
  final bool isSharingScreen;
  final Duration elapsed;
  final int reconnectAttempt;

  /// How many attempts the media client will make, when it has told us.
  ///
  /// **Null falls back to [maxReconnectAttempts]**, which is this app's own expectation
  /// rather than a measurement. Once the SDK reports its policy, its number wins: a
  /// screen promising three tries while the client makes ten is lying in the direction
  /// that makes people leave an appointment that was still coming back.
  final int? reconnectAttemptLimit;

  /// Whether this device's link has been poor for long enough to offer a way through it
  /// (VID-2 AC3, `QA-SESS-2` F2).
  ///
  /// **Offered, never applied automatically.** A notarial act is a proceeding in which the
  /// notary must be able to see the principal; dropping that without being asked changes
  /// what the act is. So this makes the screen say something, and the user decides.
  final bool isConnectionWeak;

  /// The denominator the reconnecting overlay should actually draw.
  int get reconnectAttemptsShown =>
      reconnectAttemptLimit ?? maxReconnectAttempts;

  final bool isBatteryLow;

  /// FR-VID-09 / SEC-08 — recorded **before** joining, never inferred from joining.
  final bool hasAcknowledgedRecording;

  /// The other party just left and the server is being asked whether they ended the
  /// session (PAL-83). Only meaningful in [ConnectionPhase.waitingForNotary]: an empty
  /// room cannot tell "left" from "ended", so the screen says it is checking rather than
  /// "their connection dropped" until the server answers.
  final bool isCheckingEnd;

  /// What is left of a REN meeting's booked block (FLOW-4), from the join ticket's
  /// `meetingEndsAt`. Null for a session with no booked end (IEN, consultations), which
  /// keeps the elapsed time. Never negative: zero is "time is up".
  final Duration? timeLeft;

  /// How urgent [timeLeft] is: web's thresholds, amber from five minutes and red from two.
  TimeLeftTone get timeLeftTone {
    final Duration? left = timeLeft;
    if (left == null || left > timeLeftWarnFrom) return TimeLeftTone.normal;
    if (left <= Duration.zero) return TimeLeftTone.expired;
    if (left <= timeLeftDangerFrom) return TimeLeftTone.danger;
    return TimeLeftTone.warning;
  }

  static const Duration timeLeftWarnFrom = Duration(minutes: 5);
  static const Duration timeLeftDangerFrom = Duration(minutes: 2);

  /// How many times the app retries before handing the decision back to the user.
  ///
  /// Three, and bounded on purpose: an unbounded reconnect leaves someone watching a
  /// spinner through the appointment they were waiting for, and FR-VID-07's recovery path
  /// only exists if the app eventually stops trying.
  static const int maxReconnectAttempts = 3;

  bool get isLive => phase == ConnectionPhase.connected;

  bool get isInterrupted =>
      phase == ConnectionPhase.reconnectingSelf ||
      phase == ConnectionPhase.waitingForNotary;

  /// Whether the video should be covered by a message (`WN-202`).
  ///
  /// **Wider than [isInterrupted], and deliberately not the same idea.** Waiting for the
  /// notary to arrive is not an interruption — nothing has broken — but it still needs the
  /// screen to say so, and FR-VID-07's reason for covering the video holds either way: a
  /// frozen frame behind a banner reads as a session that is running.
  bool get showsStatusOverlay =>
      isInterrupted ||
      phase == ConnectionPhase.notaryNotJoinedYet ||
      phase == ConnectionPhase.reconnectFailed;

  /// **The appointment is never lost.** Every interrupted or failed phase still offers a
  /// way back, which is what FR-VID-07 means by "the approved recovery path".
  bool get isRejoinable => phase != ConnectionPhase.ended;

  bool isControlActive(SessionControl control) => switch (control) {
    SessionControl.microphone => isMicrophoneOn,
    SessionControl.camera => isCameraOn,
    SessionControl.speaker => isSpeakerOn,
    SessionControl.screenShare => isSharingScreen,
    SessionControl.help || SessionControl.leave => true,
  };

  /// Whether the device should be kept awake (FR-VID-08).
  ///
  /// **While interrupted too, not only while live.** A screen that sleeps during a
  /// reconnect is a session the user does not come back to — the phone locks, the app
  /// backgrounds, and the retry they were told to wait for never lands.
  bool get needsWakeLock => phase != ConnectionPhase.ended;

  /// The elapsed time in words, for the screen reader. Annex A-2 draws `00:08:24`; eight
  /// digits announced one by one is noise.
  String spokenElapsedOf(AppL10n l10n) {
    final int minutes = elapsed.inMinutes;
    return l10n.vidSessionElapsed(
      minutes < 1 ? '${elapsed.inSeconds} seconds' : '$minutes minutes',
    );
  }

  /// `00:08:24`, as the sheet draws it.
  static String formatElapsed(Duration elapsed) {
    String two(int value) => value.toString().padLeft(2, '0');
    return '${two(elapsed.inHours)}:${two(elapsed.inMinutes % 60)}:'
        '${two(elapsed.inSeconds % 60)}';
  }

  /// `24:31`, or `1:05:00` past an hour, as web's countdown draws it.
  static String formatTimeLeft(Duration left) {
    final Duration clamped = left.isNegative ? Duration.zero : left;
    String two(int value) => value.toString().padLeft(2, '0');
    final String mmss =
        '${two(clamped.inMinutes % 60)}:${two(clamped.inSeconds % 60)}';
    return clamped.inHours > 0 ? '${clamped.inHours}:$mmss' : mmss;
  }

  NotarialSessionState copyWith({
    ConnectionPhase? phase,
    bool? isMicrophoneOn,
    bool? isCameraOn,
    bool? isSpeakerOn,
    bool? isSharingScreen,
    Duration? elapsed,
    int? reconnectAttempt,
    int? reconnectAttemptLimit,
    bool? isConnectionWeak,
    bool? isBatteryLow,
    bool? hasAcknowledgedRecording,
    bool? isCheckingEnd,
    Duration? timeLeft,
  }) => NotarialSessionState(
    phase: phase ?? this.phase,
    isMicrophoneOn: isMicrophoneOn ?? this.isMicrophoneOn,
    isCameraOn: isCameraOn ?? this.isCameraOn,
    isSpeakerOn: isSpeakerOn ?? this.isSpeakerOn,
    isSharingScreen: isSharingScreen ?? this.isSharingScreen,
    elapsed: elapsed ?? this.elapsed,
    reconnectAttempt: reconnectAttempt ?? this.reconnectAttempt,
    reconnectAttemptLimit: reconnectAttemptLimit ?? this.reconnectAttemptLimit,
    isConnectionWeak: isConnectionWeak ?? this.isConnectionWeak,
    isBatteryLow: isBatteryLow ?? this.isBatteryLow,
    hasAcknowledgedRecording:
        hasAcknowledgedRecording ?? this.hasAcknowledgedRecording,
    isCheckingEnd: isCheckingEnd ?? this.isCheckingEnd,
    timeLeft: timeLeft ?? this.timeLeft,
  );

  /// The user's own connection dropped.
  NotarialSessionState selfDisconnected() =>
      copyWith(phase: ConnectionPhase.reconnectingSelf, reconnectAttempt: 1);

  /// The notary's connection dropped. **No attempt counter**: the app is not retrying
  /// anything, and showing "attempt 1 of 3" would suggest it was.
  NotarialSessionState notaryDisconnected() =>
      copyWith(phase: ConnectionPhase.waitingForNotary, reconnectAttempt: 0);

  /// One more automatic attempt, or the recovery path if they are used up.
  NotarialSessionState nextReconnectAttempt() =>
      reconnectAttempt >= maxReconnectAttempts
      ? copyWith(phase: ConnectionPhase.reconnectFailed)
      : copyWith(reconnectAttempt: reconnectAttempt + 1);

  NotarialSessionState reconnected() =>
      copyWith(phase: ConnectionPhase.connected, reconnectAttempt: 0);

  NotarialSessionState ended() => copyWith(phase: ConnectionPhase.ended);
}

/// How close a REN meeting is to the end of its booked block (FLOW-4).
enum TimeLeftTone { normal, warning, danger, expired }
