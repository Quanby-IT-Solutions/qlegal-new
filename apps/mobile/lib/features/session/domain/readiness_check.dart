import 'package:mobile/core/l10n/l10n.dart';

/// What the lobby verifies before a session (VID-1, FR-VID-01).
enum ReadinessCheck {
  camera,
  microphone,
  connection,
  battery,

  /// WIR-16 — where the user is. A notarial act has a jurisdiction, so this is not a
  /// technical nicety the user may skip past; it is checked server-side and stated in
  /// plain language.
  location;

  String labelOf(AppL10n l10n) => switch (this) {
    ReadinessCheck.camera => l10n.vidCheckCamera,
    ReadinessCheck.microphone => l10n.vidCheckMicrophone,
    ReadinessCheck.connection => l10n.vidCheckConnection,
    ReadinessCheck.battery => l10n.vidCheckBattery,
    ReadinessCheck.location => l10n.vidCheckLocation,
  };
}

/// How a check came out.
///
/// **`unknown` is its own state, and never counts as a pass.** A check the app could not
/// run tells us nothing, and reporting "Ready" for a camera we never asked about is the
/// one failure this whole screen exists to prevent — the user finds out in front of the
/// notary. It also never *blocks*: a user whose equipment is fine must not be stranded by
/// a probe that could not run.
enum CheckState { checking, passed, failed, unknown }

/// Why a check failed, and therefore what the one-line fix is (FR-VID-01).
///
/// **A reason, not a message.** The criterion requires "a one-line fix per failed check",
/// and a fix is only useful if it names the actual cause: "check your camera" helps nobody,
/// while "close the other app using your camera" is something a person can do.
enum CheckFailure {
  /// The user previously said no. Recovers through OS settings (SEC-10).
  permissionDenied,

  /// Permitted, but the device will not give it — usually another app holding it.
  deviceUnavailable,

  /// Connected, but not well enough for video (NFR-OFF-05).
  connectionWeak,

  /// Not connected at all. Different from weak, and the fix is different.
  offline,

  /// Enough to start, not enough to finish.
  batteryLow,

  /// WIR-16 — the user is not in a place a Philippine notarial act may be performed.
  outsideJurisdiction,

  /// WIR-16 — a VPN or proxy is in the way, so the location we can see is not the user's.
  behindVpn,
}

/// One check's outcome.
class CheckResult {
  const CheckResult({required this.check, required this.state, this.failure})
    : assert(
        state != CheckState.failed || failure != null,
        'FR-VID-01: a failed check must carry the reason, because the reason is what '
        'makes the one-line fix specific enough to act on.',
      );

  const CheckResult.checking(this.check)
    : state = CheckState.checking,
      failure = null;

  const CheckResult.passed(this.check)
    : state = CheckState.passed,
      failure = null;

  /// The probe could not run — no plugin, no permission API, no answer.
  const CheckResult.unknown(this.check)
    : state = CheckState.unknown,
      failure = null;

  final ReadinessCheck check;
  final CheckState state;
  final CheckFailure? failure;

  /// The state, in words. Paired with an icon on screen — never colour alone (SF-07).
  String stateLabelOf(AppL10n l10n) => switch (state) {
    CheckState.checking => l10n.vidCheckChecking,
    CheckState.passed => l10n.vidCheckPassed,
    CheckState.failed => l10n.vidCheckFailed,
    CheckState.unknown => l10n.vidCheckUnknown,
  };

  /// The one line that tells the user what to do (FR-VID-01).
  String? fixOf(AppL10n l10n) => switch (state) {
    CheckState.unknown => l10n.vidFixUnknown,
    CheckState.failed => switch (failure!) {
      CheckFailure.permissionDenied =>
        check == ReadinessCheck.camera
            ? l10n.vidFixCameraDenied
            : l10n.vidFixMicrophoneDenied,
      CheckFailure.deviceUnavailable =>
        check == ReadinessCheck.camera
            ? l10n.vidFixCameraUnavailable
            : l10n.vidFixMicrophoneUnavailable,
      CheckFailure.connectionWeak => l10n.vidFixConnectionWeak,
      CheckFailure.offline => l10n.vidFixConnectionOffline,
      CheckFailure.batteryLow => l10n.vidFixBatteryLow,
      CheckFailure.outsideJurisdiction => l10n.vidFixOutsideJurisdiction,
      CheckFailure.behindVpn => l10n.vidFixBehindVpn,
    },
    _ => null,
  };

  /// Whether this failure recovers through the OS settings page (SEC-10).
  bool get needsSettings => failure == CheckFailure.permissionDenied;
}

/// Everything the lobby knows about whether the user can join (VID-1).
class SessionReadiness {
  const SessionReadiness({
    this.results = const <CheckResult>[],
    this.hasConfirmedSelfView = false,
    this.hasConfirmedAudio = false,
  });

  final List<CheckResult> results;

  /// FR-VID-02 — confirmed by the user, **not** inferred from the camera check passing.
  /// A preview nobody looked at is not a confirmation.
  final bool hasConfirmedSelfView;

  final bool hasConfirmedAudio;

  CheckResult? resultFor(ReadinessCheck check) {
    for (final CheckResult result in results) {
      if (result.check == check) return result;
    }
    return null;
  }

  bool get isChecking =>
      results.isEmpty ||
      results.any((CheckResult r) => r.state == CheckState.checking);

  /// A check that failed in a way the user must act on before video will work.
  ///
  /// **Battery and a weak connection are not blockers** — they are warnings. Someone with
  /// 15% battery who needs a document notarised today should be told, not stopped.
  bool get hasBlockingFailure => results.any(
    (CheckResult r) =>
        r.state == CheckState.failed &&
        (r.check == ReadinessCheck.camera ||
            r.check == ReadinessCheck.microphone ||
            r.failure == CheckFailure.offline),
  );

  /// Whether the connection warrants offering audio-only (NFR-OFF-05).
  bool get shouldOfferAudioOnly =>
      resultFor(ReadinessCheck.connection)?.failure ==
      CheckFailure.connectionWeak;

  /// FR-VID-03 — whether the single large join action may be taken.
  ///
  /// Both confirmations are required. The criterion puts them **before** joining, and the
  /// reason is the user story: the meeting itself should just work, which it cannot if the
  /// first anyone learns of a dead microphone is the notary asking why they are silent.
  bool get canJoin =>
      !isChecking &&
      !hasBlockingFailure &&
      hasConfirmedSelfView &&
      hasConfirmedAudio;
}
