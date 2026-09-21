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
  location,

  /// The selfie check that proves the person joining is the account holder (`WN-191`).
  ///
  /// **The server has always required this and the lobby never offered it.**
  /// `sessions.service.ts` admits nobody without a `liveness_validations` row for this
  /// user *and this appointment*, so the gate was unsatisfiable from the app: every
  /// client, every session, refused with a message that named no cause.
  liveness;

  String labelOf(AppL10n l10n) => switch (this) {
    ReadinessCheck.camera => l10n.vidCheckCamera,
    ReadinessCheck.microphone => l10n.vidCheckMicrophone,
    ReadinessCheck.connection => l10n.vidCheckConnection,
    ReadinessCheck.battery => l10n.vidCheckBattery,
    ReadinessCheck.location => l10n.vidCheckLocation,
    ReadinessCheck.liveness => l10n.vidCheckLiveness,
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

  /// The identity check has not been done for this appointment yet (`WN-191`).
  ///
  /// Recovers through the provider rather than through OS settings, which is why
  /// [CheckResult.needsVerification] exists beside `needsSettings`.
  livenessRequired,

  /// The provider ran the check and refused it.
  ///
  /// Its own reason because the fix is different: "do it" and "it did not pass" are not
  /// the same sentence, and telling someone who has already tried to try is how a screen
  /// loses their trust.
  livenessRefused,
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
      CheckFailure.livenessRequired => l10n.vidFixLivenessRequired,
      CheckFailure.livenessRefused => l10n.vidFixLivenessRefused,
    },
    _ => null,
  };

  /// Whether this failure recovers through the OS settings page (SEC-10).
  bool get needsSettings => failure == CheckFailure.permissionDenied;

  /// Whether this failure recovers by running the provider's check (`WN-191`).
  ///
  /// **A refusal still offers it**, because the provider's own answer to a bad attempt is
  /// to try again — a lighting problem is not a permanent verdict on the person.
  bool get needsVerification =>
      failure == CheckFailure.livenessRequired ||
      failure == CheckFailure.livenessRefused;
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

  /// Whether this result is a failure the user must act on before video will work.
  ///
  /// **Battery and a weak connection are not blockers** — they are warnings. Someone with
  /// 15% battery who needs a document notarised today should be told, not stopped.
  static bool _isBlocking(CheckResult r) =>
      r.state == CheckState.failed &&
      (r.check == ReadinessCheck.camera ||
          r.check == ReadinessCheck.microphone ||
          // **Blocking, because the server will refuse the join anyway** (`WN-191`).
          // Letting the user press Join and be turned away by `lobbyCheck` is drawing a
          // control that cannot succeed (WN-089); the block here is the honest one, and
          // it comes with the action that clears it.
          r.check == ReadinessCheck.liveness ||
          r.failure == CheckFailure.offline);

  bool get hasBlockingFailure => results.any(_isBlocking);

  /// The blocking failure to speak about, when more than one is blocking.
  ///
  /// **Checked in the order the user can act on them**, not the order the probes happen to
  /// finish: a denied permission is one tap away, being offline is a room-and-router
  /// problem, and liveness needs a whole flow. Naming the cheapest fix first is the one
  /// most likely to get the user into their session.
  CheckResult? get blockingFailure {
    for (final ReadinessCheck check in const <ReadinessCheck>[
      ReadinessCheck.camera,
      ReadinessCheck.microphone,
      ReadinessCheck.connection,
      ReadinessCheck.liveness,
    ]) {
      final CheckResult? r = resultFor(check);
      if (r != null && _isBlocking(r)) return r;
    }
    return null;
  }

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

  /// Why Join is unavailable, in words the user can act on — null when it is available.
  ///
  /// **SF-08 says a disabled control must explain why it is unavailable and what to do.**
  /// It was satisfied only on the letter: [canJoin] is false for four different reasons and
  /// the screen gave [AppL10n.vidReadinessPending] for all of them, so a user whose camera
  /// permission was denied — and who had already ticked both confirmations — was told to
  /// confirm what they had just confirmed. Observed live on 2026-09-21 with a failed
  /// identity check, and recorded as PAL-17 F2.
  ///
  /// A real failure now **names the check**, and the confirmation sentence is kept for the
  /// case it actually describes.
  ///
  /// **It names the check rather than repeating that check's fix line**, which is the
  /// obvious first attempt and is wrong: the fix line is already on screen in the check's
  /// own row, so echoing it under the button puts the same sentence on one screen twice.
  /// `VID1-T01` asserts a fix line appears exactly once, and it caught that attempt.
  String? joinBlockedReasonOf(AppL10n l10n) {
    if (canJoin) return null;
    // Still measuring: the confirmations cannot honestly be asked for yet, and naming a
    // failure that may not survive the next probe would be worse than the general line.
    if (isChecking) return l10n.vidReadinessPending;
    final CheckResult? blocker = blockingFailure;
    if (blocker == null) return l10n.vidReadinessPending;
    return l10n.vidReadinessBlockedBy(blocker.check.labelOf(l10n));
  }
}
