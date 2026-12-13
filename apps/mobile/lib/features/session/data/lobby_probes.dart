import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';

/// Asks the device whether the camera and microphone are usable (VID-1, FR-VID-01,
/// SEC-10).
///
/// **Separate from ONB-7's `CameraPermission`, deliberately.** That seam answers "may we
/// capture an identity document?" and is held with the KYC provider (`R-04`). This one
/// answers "will a video call work?", is checked at a different moment, and recovers
/// differently — SEC-10 requires a *re-check with an OS-settings route* here, where
/// onboarding requires a pre-prompt. Merging them would tie a lobby check to a KYC
/// decision.
abstract interface class MediaDeviceProbe {
  /// Whether the app may use the camera, and whether the device will give it.
  Future<CheckResult> camera();

  Future<CheckResult> microphone();

  /// Opens the OS settings page for this app (SEC-10's recovery path).
  ///
  /// Returns false when the platform refuses — the screen then keeps the instruction
  /// visible rather than assuming the user is now looking at Settings.
  Future<bool> openSettings();
}

/// The shipped implementation: reports **unknown**, never a pass.
///
/// No permission plugin is wired, so nothing here can honestly say the camera works.
/// `unknown` is the truthful answer and — by design — does not block joining: a user whose
/// equipment is fine must not be stranded by a probe that could not run.
class UnavailableMediaDeviceProbe implements MediaDeviceProbe {
  const UnavailableMediaDeviceProbe();

  @override
  Future<CheckResult> camera() async =>
      const CheckResult.unknown(ReadinessCheck.camera);

  @override
  Future<CheckResult> microphone() async =>
      const CheckResult.unknown(ReadinessCheck.microphone);

  @override
  Future<bool> openSettings() async => false;
}

/// Battery level, for the pre-session warning (FR-VID-01).
abstract interface class BatteryProbe {
  Future<CheckResult> level();
}

/// The shipped implementation: unknown.
///
/// **Not "assume it's fine".** A ten-minute video call on a phone at 8% ends mid-session,
/// and the user who most needs the warning is the one least likely to have checked.
class UnavailableBatteryProbe implements BatteryProbe {
  const UnavailableBatteryProbe();

  @override
  Future<CheckResult> level() async =>
      const CheckResult.unknown(ReadinessCheck.battery);
}

/// Checks current service reachability. This does not measure video bandwidth.
class ConnectionCheck {
  const ConnectionCheck(this._connectivity);

  final ConnectivityMonitor _connectivity;

  Future<CheckResult> measure() async {
    try {
      if (await _connectivity.check()) {
        return const CheckResult.passed(ReadinessCheck.connection);
      }
      if (_connectivity.status.isServiceOutage) {
        return const CheckResult.unknown(ReadinessCheck.connection);
      }
      return const CheckResult(
        check: ReadinessCheck.connection,
        state: CheckState.failed,
        failure: CheckFailure.offline,
      );
    } on Object {
      return const CheckResult.unknown(ReadinessCheck.connection);
    }
  }
}

/// Mints the LiveKit token after the lobby checks (VID-1, INT-04).
///
/// Transcribed from `POST /sessions/join-token`, whose summary is literally *"Mint LiveKit
/// token for ENP or client **after lobby checks**"* — the backend already models the
/// lobby-then-join sequence this ticket builds. `JoinTokenPayloadSchema` returns the token,
/// the LiveKit URL, the room, the participant role and the display name.
abstract interface class SessionJoinClient {
  Future<JoinTicket> issueJoinToken(String appointmentId);
}

/// What the server hands back (`JoinTokenPayloadSchema`).
class JoinTicket {
  const JoinTicket({
    required this.token,
    required this.livekitUrl,
    required this.roomName,
    required this.sessionRoomId,
    required this.displayName,
    this.meetingEndsAt,
    this.participantRole,
    this.meetingPausedAt,
    this.sessionStartedAt,
    this.clientNoShowGrace = defaultNoShowGrace,
    this.enpNoShowGrace = defaultNoShowGrace,
    this.uploaderRequesterOnly = false,
  });

  static const Duration defaultNoShowGrace = Duration(minutes: 10);

  final String token;
  final String livekitUrl;

  /// The **LiveKit** room. Used to open the call and nowhere else.
  final String roomName;

  /// The **server's** session room id (`WN-206`).
  ///
  /// **Not the same string as [roomName], and not interchangeable with it.** LiveKit's room
  /// is `qlegal-apt-<uuid>`; every server route — `/sessions/{id}`, its messages, and the
  /// gateway's `join-session`, which says so in its own error text (*"expects
  /// { roomId: uuid }"*) — wants the bare uuid. This field was in the contract from the
  /// start and was the one thing `fromJson` did not read, so the app sent the LiveKit name
  /// to all four and every one of them failed.
  final String sessionRoomId;

  final String displayName;

  final String? participantRole;
  bool get isEnp => participantRole == 'enp';

  /// When set, every participant shares the same session time limit.
  final DateTime? meetingEndsAt;

  /// Set while the notary is away mid-session: the countdown is frozen at this instant.
  final DateTime? meetingPausedAt;

  /// When the notary started the meeting; the no-show grace counts from here.
  final DateTime? sessionStartedAt;
  final Duration clientNoShowGrace;
  final Duration enpNoShowGrace;

  /// The uploader is not a signer, so nobody waits on the booking client.
  final bool uploaderRequesterOnly;

  /// **Deliberately does not print the token.** It is a capability: whoever holds it can
  /// join a notarial session, and a log line is not where it belongs (SEC-03).
  @override
  String toString() => 'JoinTicket(room: $roomName)';

  static Duration _minutes(Object? value) =>
      value is int && value > 0 ? Duration(minutes: value) : defaultNoShowGrace;

  static JoinTicket? fromJson(Map<String, Object?> json) {
    final Object? token = json['token'];
    final Object? url = json['livekitUrl'];
    final Object? room = json['livekitRoomName'];
    final Object? sessionRoomId = json['sessionRoomId'];
    if (token is! String || url is! String || room is! String) return null;
    // A ticket with no session id cannot reach the server's session routes, and pretending
    // otherwise is what produced four silent failures.
    if (sessionRoomId is! String || sessionRoomId.isEmpty) return null;
    return JoinTicket(
      token: token,
      livekitUrl: url,
      roomName: room,
      sessionRoomId: sessionRoomId,
      displayName: json['displayName'] as String? ?? '',
      participantRole: json['participantRole'] as String?,
      meetingEndsAt: DateTime.tryParse(json['meetingEndsAt'] as String? ?? ''),
      meetingPausedAt: DateTime.tryParse(
        json['meetingPausedAt'] as String? ?? '',
      ),
      sessionStartedAt: DateTime.tryParse(
        json['sessionStartedAt'] as String? ?? '',
      ),
      clientNoShowGrace: _minutes(json['clientNoShowGraceMinutes']),
      enpNoShowGrace: _minutes(json['enpNoShowGraceMinutes']),
      uploaderRequesterOnly: json['uploaderRequesterOnly'] == true,
    );
  }
}

/// The shipped implementation: refuses.
///
/// Two gaps again, and they are different. The transport is `R-01`. **The LiveKit SDK is
/// INT-04** — no `livekit_client` is in the app, so even with a token there is nothing to
/// render a self-view, run an audio test or join a room with.
class UnavailableSessionJoinClient implements SessionJoinClient {
  const UnavailableSessionJoinClient();

  @override
  Future<JoinTicket> issueJoinToken(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
