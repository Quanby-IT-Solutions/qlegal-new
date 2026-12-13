import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart' show DioException;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:path_provider/path_provider.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/delivery/presentation/screens/completion_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/edst_receipts_client.dart';
import 'package:mobile/features/session/presentation/widgets/session_edst_sheet.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/session/data/http_session_liveness.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/device_lobby_probes.dart';
import 'package:mobile/features/session/data/device_location.dart';
import 'package:mobile/features/session/data/lobby_preview.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/location_pipeline.dart';
import 'package:mobile/features/session/data/public_egress_probe.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/domain/session_path.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/features/session/presentation/widgets/session_lobby_sections.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';
import 'package:mobile/features/session/data/lobby_attestation_client.dart';
import 'package:mobile/features/session/presentation/widgets/session_lobby_acknowledgment.dart';
import 'package:mobile/core/navigation/page_transitions.dart';

part 'session_lobby_route.g.dart';

/// Camera and microphone, for the lobby. Separate from ONB-7's KYC permission seam — see
/// [MediaDeviceProbe] for why.
@Riverpod(keepAlive: true)
MediaDeviceProbe mediaDeviceProbe(Ref ref) => const DeviceMediaDeviceProbe();

@Riverpod(keepAlive: true)
BatteryProbe batteryProbe(Ref ref) => DeviceBatteryProbe();

/// Where the device says it is, for WIR-16's jurisdiction check (`WN-282`).
///
/// **The app never sent one.** It read `/sessions/location/lobby-status` — a record of a
/// verification taken *somewhere else* — and nothing on this platform ever wrote one, so
/// the row said "We couldn't check this" forever and `POST /sessions/join-token` refused
/// every mobile join with `Location not verified` on any server without
/// `SESSION_DEV_RELAX_LOCATION`. This is the half that was missing.
@Riverpod(keepAlive: true)
DeviceLocationProbe deviceLocationProbe(Ref ref) =>
    const GeolocatorLocationProbe();

/// This device's public egress address, for the server's VPN path-mismatch check
/// (`WN-295`).
///
/// **Web's second detector, which this platform was not wired to.** The server compares
/// the address it saw on the request against the one the client says it reaches the
/// internet from, and calls a disagreement `vpn_detected`. Mobile sent nothing, so that
/// comparison could never happen — and it is the one that sees a split-tunnel VPN, where
/// the request itself arrives from the user's real address and no IP-reputation lookup has
/// anything to flag.
///
/// Answers null on a build with no `STUN_SERVERS` configured, which sends no second
/// opinion and leaves the gate exactly as it was.
@Riverpod(keepAlive: true)
PublicEgressProbe publicEgressProbe(Ref ref) => StunEgressProbe();

/// The lobby's own camera and microphone test (FR-VID-02, `WN-280`).
///
/// **The two confirmations had nothing behind them.** The screen asked "Can you see
/// yourself?" with no preview and "can we hear you?" with nothing listening, so both
/// questions were answered on trust — the one thing FR-VID-02 says a readiness check must
/// not be. This opens the devices so there is something to answer.
///
/// `keepAlive`, and stopped on dispose: the devices must be released when the lobby is
/// left, and must not be reopened by a rebuild of the screen.
@Riverpod(keepAlive: true)
LobbyPreview lobbyPreview(Ref ref) {
  final LobbyPreview preview = LiveKitLobbyPreview();
  ref.onDispose(preview.stop);
  return preview;
}

/// The lobby and the LiveKit handshake (WIR-16). Reachable because of BEN-1.
///
/// **One object for both**, because the ordering is a property of the pair: it will not
/// mint a token for an appointment whose lobby check it has not seen pass. Two providers
/// would let a caller hold the token half alone and skip the checks (`POST
/// /sessions/join-token` — *"after lobby checks"*).
///
/// The LiveKit SDK is still INT-04's: a token can now be minted, and there is still nothing
/// in the app to join a room with.
@Riverpod(keepAlive: true)
HttpSessionJoinClient sessionJoinClient(Ref ref) =>
    HttpSessionJoinClient(ref.watch(dioProvider));

/// The appointment's purpose, time and length, for the lobby, the live session and the
/// ended panel alike (CON-8).
///
/// **One owner for all three screens**, so they cannot disagree about whether this is a
/// consultation. A failed read resolves to [SessionAppointment.unknown] — a notarisation,
/// the stricter presentation — and never blocks entry.
///
/// **Kept alive** so the answer the lobby read is still there when the live session opens
/// (CON-9): a re-read would leave a moment where the session is presumed a notarisation
/// and offers "Sign now".
@Riverpod(keepAlive: true)
Future<SessionAppointment> sessionAppointment(
  Ref ref,
  String appointmentId,
) async {
  try {
    return await ref
        .read(sessionJoinClientProvider)
        .sessionAppointment(appointmentId);
  } on Object {
    return SessionAppointment.unknown;
  }
}

/// Opens the provider's hosted check in the browser.
///
/// **Its own provider so a test can prove the round trip without a plugin** — the same
/// seam, and the same reason, as `supportDialler`. Moved to
/// `features/liveness/data/hosted_check_opener.dart` by `WN-278`, so the daily check can
/// use it without this route and that controller importing each other.

/// The lobby's identity check (`WN-191`).
///
/// **Separate from the join client on purpose.** That one holds the rule that a token is
/// never minted for a gate it has not seen pass; liveness is a precondition *of* that gate
/// and knows nothing about tokens. Folding them together would put the admission rule and
/// the thing it depends on behind one object.
@Riverpod(keepAlive: true)
SessionLivenessClient sessionLivenessClient(Ref ref) =>
    HttpSessionLivenessClient(ref.watch(dioProvider));

/// The gates whose refusal is shown as soon as it is known: no readiness check can
/// change the answer, so offering Join would only end in this sentence.
const Set<LobbyGate> _closedOnArrival = <LobbyGate>{
  LobbyGate.signerSlotNotOpen,
  LobbyGate.inviteWrongAccount,
  LobbyGate.inviteBoundToOtherAccount,
  LobbyGate.notarizationUnavailable,
};

/// Words for the gates the Copy Deck has none for yet. Null keeps the general copy.
({String title, String body})? lobbyGateCopy(LobbyDecision decision) {
  final String? email = decision.invitedEmailMasked;
  return switch (decision.gate) {
    LobbyGate.signerSlotNotOpen => (
      title: 'Not your signing time yet',
      body: switch (decision.opensAt) {
        final DateTime at =>
          'You can join from ${PhFormats.dateTime(at)}. Open this session again '
              'then.',
        null => 'Open this session again at your scheduled time.',
      },
    ),
    LobbyGate.inviteWrongAccount => (
      title: 'Use the invited email',
      body:
          'This invite is for ${email ?? 'a different email address'}. Sign '
          'out, then ${decision.inviteeHasAccount == false ? 'sign up' : 'sign in'} '
          'with that email to join.',
    ),
    LobbyGate.inviteBoundToOtherAccount => (
      title: 'Invite already accepted',
      body:
          '${email == null ? 'This invite' : 'The invite for $email'} was '
          'accepted by another account. Ask the notary to send a new invite.',
    ),
    LobbyGate.notarizationUnavailable => (
      title: 'Notarization unavailable',
      body:
          decision.detail ??
          'Notarization is unavailable for this appointment. Contact support.',
    ),
    _ => null,
  };
}

/// VID-1's route — the lobby (FR-VID-01..03).
class SessionLobbyRoute extends ConsumerStatefulWidget {
  const SessionLobbyRoute({super.key, this.appointmentId});

  final String? appointmentId;

  @override
  ConsumerState<SessionLobbyRoute> createState() => _SessionLobbyRouteState();
}

/// Where the ended lobby's one-time fetch of the sealed PDF stands (`session end` fix).
/// The same shape as `notarial_session_route.dart`'s `_NotarizedFetchState`, kept as a
/// separate instance because this screen is reached without ever opening that route.
enum _EndedDocumentFetchState { idle, fetching, ready, failed }

class _SessionLobbyRouteState extends ConsumerState<SessionLobbyRoute>
    with WidgetsBindingObserver {
  bool _checking = false;
  bool _returningFromSettings = false;

  /// True until the appointment has said which path this viewer takes (IEN-1). While it is
  /// set the lobby draws nothing and has started nothing: an in-person appointment must be
  /// able to leave without a camera, microphone, liveness or location prompt having fired.
  bool _resolvingPath = false;

  /// True when [_resolvePath] has just asked the gate, so the first readiness run does
  /// not ask it a second time.
  bool _gateAnswered = false;

  /// What the device test can show, and whether it has been run (`WN-280`).
  LobbyPreviewState _preview = const LobbyPreviewState();
  StreamSubscription<LobbyPreviewState>? _previewChanges;
  bool _previewRan = false;

  /// When the server last accepted a position for this appointment (`WN-282`).
  ///
  /// The verification has a life of its own on the server — `SESSION_LOCATION_TOKEN_TTL_MIN`,
  /// five minutes by default — so this is not "have we checked" but "is what we checked
  /// still worth anything". A lobby somebody sat in while they found their ID is a lobby
  /// whose location check has expired.
  DateTime? _locatedAt;

  /// True while the pipeline is running, so a rebuild cannot start a second prompt.
  bool _locating = false;

  /// The test itself, held rather than read when needed.
  ///
  /// `ref` is a `BuildContext` in disguise and `dispose` runs after the element is gone —
  /// reading the provider there throws "using ref when a widget is about to or has been
  /// unmounted". The devices still have to be handed back from exactly there, so the
  /// object is taken once, on the way in.
  LobbyPreview? _previewDevice;
  SessionReadiness _readiness = const SessionReadiness();
  bool _available = true;

  /// The server's answer, null until the check has run.
  LobbyDecision? _decision;

  /// Purpose, time and length (CON-8). Null until the gate has been asked.
  SessionAppointment? _appointment;

  /// Web's lobby acknowledgment: what to read, and whether the box is ticked.
  LobbyAcknowledgment? _acknowledgment;
  bool _acknowledged = false;
  final TextEditingController _statement = TextEditingController();

  bool get _acknowledgmentPending => _acknowledgment != null && !_acknowledged;

  /// Only a standard remote or hybrid notarisation asks (web
  /// `renSessionAttestationRequired`); guests are asked in the meeting.
  Future<void> _loadAcknowledgment(
    String appointmentId,
    SessionAppointment appointment,
    String? participantRole,
  ) async {
    final String? viewer = ref.read(currentUserProvider)?.id;
    if (viewer == null ||
        participantRole == 'guest_signer' ||
        appointment.kind != 'standard' ||
        appointment.isConsultation ||
        (appointment.sessionMode != SessionMode.remote &&
            appointment.sessionMode != SessionMode.hybrid)) {
      return;
    }
    try {
      final LobbyAcknowledgment? found = await ref
          .read(lobbyAttestationClientProvider)
          .load(
            appointmentId,
            role: viewer == appointment.enpId ? 'enp' : 'principal',
            viewerId: viewer,
          );
      if (!mounted || found == null) return;
      setState(() {
        _acknowledgment = found;
        _acknowledged = found.isRecorded;
        _statement.text = found.text;
      });
    } on Object catch (error) {
      // Not read, so not asked for here: the meeting still asks before signing.
      QDiagnostics.debugPrint('[lobby] acknowledgment not read: $error');
    }
  }

  /// Files it before entry. False, with the server's sentence shown, when it refused.
  Future<bool> _recordAcknowledgment(String appointmentId) async {
    final LobbyAcknowledgment? asked = _acknowledgment;
    final String? viewer = ref.read(currentUserProvider)?.id;
    if (asked == null || asked.isRecorded || viewer == null) return true;
    try {
      await ref
          .read(lobbyAttestationClientProvider)
          .record(
            appointmentId,
            role: asked.role,
            viewerId: viewer,
            editedText: asked.role == 'enp' ? _statement.text : null,
          );
      return true;
    } on Object catch (error) {
      if (!mounted) return false;
      final Object? body = error is DioException ? error.response?.data : null;
      final Object? message = body is Map ? body['message'] : null;
      setState(() {
        _acknowledged = false;
        _joinFailure = message is String && message.isNotEmpty
            ? message
            : 'Could not record your notarial acknowledgment.';
      });
      return false;
    }
  }

  bool get _isHost =>
      _hostEntry?.isAssignedEnp == true || _decision?.participantRole == 'enp';

  /// The consultation facts the lobby draws, or null for a notarisation (CON-11).
  LobbyConsultation? get _consultation {
    final SessionAppointment? appointment = _appointment;
    final DateTime? closesAt = appointment?.windowClosesAt;
    if (appointment == null ||
        !appointment.isConsultation ||
        closesAt == null) {
      return null;
    }
    return LobbyConsultation(
      closesAt: closesAt,
      minutes: appointment.durationMinutes,
      // The client's dead end only: the lawyer keeps the lobby, where the start action
      // states the refusal (vidLobbyConsultationClosedEnp).
      isClosed:
          !_isHost && appointment.consultationWindowClosed(DateTime.now()),
      // `lobbyCheck` admits only an `in_session` appointment, so an admitted gate is the
      // lawyer having opened the room (CON-DEV-17 item 3).
      hasStarted: _decision?.gate.isAdmitted == true,
    );
  }

  /// True while the provider is being opened.
  bool _verifying = false;
  bool _entering = false;
  EnpSessionEntry? _hostEntry;

  String? _entryError;

  /// Whether this signer's document is sealed, once [_decision] says the appointment has
  /// ended (`session end` fix). Null while still asking — treated the same as `false`
  /// until it answers, since the plain ended state is always the safe default and never
  /// worse than what it might become.
  bool? _endedDocumentSealed;

  /// Which document the ended appointment was about, once known. Null until
  /// `_checkEndedDocument` finds one.
  String? _endedDocumentId;

  /// The roster for [_endedDocumentId] — read once for the same
  /// `isPasswordProtected` / `documentPassword` pairing the live session route's
  /// `_withNotarizedDocument` reads.
  MeetingDocumentSigners? _endedRoster;

  /// The sealed PDF's fetch-once state, mirroring `PAL-20`'s `_NotarizedFetchState` for
  /// the live session — a second, independent instance of the same idea, because this
  /// screen is reached without ever opening that route (`session end` fix).
  _EndedDocumentFetchState _endedDocumentFetchState =
      _EndedDocumentFetchState.idle;
  QFailure? _endedDocumentFetchFailure;
  File? _endedDocumentFile;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _previewDevice = ref.read(lobbyPreviewProvider);
    final String? id = widget.appointmentId;
    if (id == null || id.isEmpty) {
      unawaited(_runChecks().then((_) => _afterChecks()));
    } else {
      _resolvingPath = true;
      unawaited(_resolvePath(id));
    }
  }

  /// IEN-1 — the lobby's door. Asks which path the viewer takes **before any check starts**
  /// and sends an in-person appointment to the in-person sign page instead.
  ///
  /// **Here rather than at each caller**, because a notification (local or sent by the
  /// server), a link in a message and a stale route all arrive at this one screen, and
  /// only the lobby is common to them. An unknown or failed read keeps the lobby: the
  /// notary's room is where every appointment went before the mode was read.
  Future<void> _resolvePath(String id) async {
    final SessionAppointment appointment = await ref.read(
      sessionAppointmentProvider(id).future,
    );
    if (!mounted) return;
    final String? viewer = ref.read(currentUserProvider)?.id;
    if (appointment.pathFor(viewer) == SessionPath.inPerson) {
      context.pushReplacement(
        AppRoutes.ienSignFor(id, role: appointment.signerRoleOf(viewer)),
      );
      return;
    }
    // **Asked before any device check** (MQA-10, iOS 11/3). An ended appointment has
    // nothing left to be ready for, but the gate used to be asked after the readiness
    // list, so a notary opening a sealed act was asked for the camera and location
    // before the notarized document showed.
    await _checkGate(id);
    if (!mounted) return;
    setState(() => _resolvingPath = false);
    if (_decision?.isEnded == true) return;
    _gateAnswered = _decision != null;
    unawaited(_runChecks().then((_) => _afterChecks()));
  }

  /// What runs once the readiness list has answered.
  ///
  /// The devices first: the two confirmations are the slowest thing the user has to do,
  /// and the jurisdiction check can take its position while they are looking at
  /// themselves. Both are started rather than awaited in turn for the same reason.
  Future<void> _afterChecks() async {
    unawaited(_confirmLocation());
    await _startPreview();
  }

  /// Opens the camera and microphone for the two confirmations (`WN-280`).
  ///
  /// **After the checks, never before them.** `_runChecks` is what asks for the
  /// permissions, one at a time because iOS allows only one dialog at a time; opening a
  /// camera underneath that sequence races it and is refused on a device that would have
  /// said yes.
  Future<void> _startPreview() async {
    final LobbyPreview? preview = _previewDevice;
    if (!mounted || preview == null) return;
    // **Nothing is opened for a lobby that is not offering a session.** An ended
    // appointment draws the completion panel and a refused gate draws its reason; neither
    // asks the user to confirm anything, and a camera held open behind either is a
    // recording light with no screen to justify it.
    if (_decision?.isEnded == true || !_available) return;
    _previewChanges ??= preview.changes.listen((LobbyPreviewState state) {
      if (mounted) setState(() => _preview = state);
    });
    await preview.start();
    if (!mounted) return;
    setState(() {
      _preview = preview.state;
      _previewRan = true;
    });
  }

  /// Releases both devices.
  ///
  /// **Also called on the way into the session**, not only on the way out: the call
  /// publishes its own camera track, and a device this still holds is one the publish
  /// cannot have.
  Future<void> _stopPreview() async {
    await _previewDevice?.stop();
    if (mounted) setState(() => _preview = const LobbyPreviewState());
  }

  @override
  void dispose() {
    _statement.dispose();
    WidgetsBinding.instance.removeObserver(this);
    unawaited(_previewChanges?.cancel());
    _previewChanges = null;
    // Not awaited, and not guarded on `mounted`: the devices must go back whether or not
    // anything is still listening.
    unawaited(_previewDevice?.stop());
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Only recheck after Settings, not during the permission dialogs or liveness flow.
    if (state == AppLifecycleState.resumed && _returningFromSettings) {
      _returningFromSettings = false;
      unawaited(_runChecks().then((_) => _afterChecks()));
      return;
    }
    // **The camera goes out with the app** (`WN-280`). A lobby left open in the
    // background holding the camera is a recording light on a phone in somebody's pocket,
    // and the OS may take the device from us anyway — which would leave a frozen frame
    // being offered as a live preview.
    switch (state) {
      case AppLifecycleState.paused:
      case AppLifecycleState.detached:
      case AppLifecycleState.hidden:
        unawaited(_stopPreview());
      case AppLifecycleState.resumed:
        unawaited(_startPreview());
      case AppLifecycleState.inactive:
        break;
    }
  }

  Future<void> _openDeviceSettings() async {
    _returningFromSettings = true;
    final opened = await ref.read(mediaDeviceProbeProvider).openSettings();
    if (!opened) _returningFromSettings = false;
  }

  /// Media prompts are sequential; network and other checks run alongside them.
  /// [userRequested] marks the press of "Check again", which is a different question
  /// from the one this screen asks on arrival (`WN-296`).
  ///
  /// **The stored verification is not an answer to it.** [_location] reads the row the
  /// server already holds, and that row was written before whatever the user has just
  /// changed — so a client who turned a VPN on inside the lobby pressed Check again and
  /// was told Ready, by a record of a check taken before the tunnel existed. Reported from
  /// a device, along with the giveaway: leaving the lobby and coming back said "turn off
  /// your VPN", because a fresh screen has no row to trust and runs the real pipeline.
  Future<void> _runChecks({bool userRequested = false}) async {
    if (_checking) return;
    _checking = true;
    try {
      setState(
        () => _readiness = SessionReadiness(
          results: ReadinessCheck.values.map(CheckResult.checking).toList(),
          hasConfirmedSelfView: _readiness.hasConfirmedSelfView,
          hasConfirmedAudio: _readiness.hasConfirmedAudio,
        ),
      );

      final MediaDeviceProbe media = ref.read(mediaDeviceProbeProvider);
      final String? id = widget.appointmentId;
      // iOS permits only one native permission request at a time.
      final camera = media.camera();
      final microphone = camera.then((_) => media.microphone());
      final List<CheckResult> results = await Future.wait(<Future<CheckResult>>[
        camera,
        microphone,
        ConnectionCheck(ref.read(connectivityMonitorProvider)).measure(),
        ref.read(batteryProbeProvider).level(),
        // WIR-16 — the server-side jurisdiction check, run **with** the device checks and
        // **before** any token is asked for. A check that cannot run reports unknown, which
        // neither passes nor blocks.
        // On an explicit press this is left pending and replaced below by the real
        // pipeline. The identity-first rule that normally defers it does not apply: it
        // exists because a location prompt fired under the liveness browser hand-off lands
        // on a screen nobody is looking at, and the user pressing this button is looking
        // at this one.
        if (userRequested)
          Future<CheckResult>.value(
            const CheckResult.checking(ReadinessCheck.location),
          )
        else
          _location(id),
        // `WN-191` — the identity check the server has always required and the lobby never
        // asked about. `WN-278` repointed it at the daily pass the gate actually reads.
        _liveness(),
      ]);

      // The gate is asked separately from the readiness list because it is a different
      // question: the list says whether the equipment will work, the gate says whether this
      // user may join this session at all.
      // Already answered on arrival ([_resolvePath]); asked again on every later run.
      if (id != null && !_gateAnswered) await _checkGate(id);
      _gateAnswered = false;

      if (!mounted) return;
      setState(
        () => _readiness = SessionReadiness(
          results: results,
          hasConfirmedSelfView: _readiness.hasConfirmedSelfView,
          hasConfirmedAudio: _readiness.hasConfirmedAudio,
        ),
      );
    } finally {
      _checking = false;
    }

    // After the list is on screen, so the location row shows as checking while the fix is
    // taken rather than holding every other answer back behind it.
    if (userRequested) await _confirmLocation(force: true);
  }

  /// How long a verification is treated as still good.
  ///
  /// Under the server's own five-minute window, so the lobby never offers a Join whose
  /// token the server is about to refuse for a check that expired in between.
  static const Duration _locationLife = Duration(minutes: 3);

  bool get _hasFreshLocation {
    final DateTime? at = _locatedAt;
    return at != null && DateTime.now().difference(at) < _locationLife;
  }

  /// WIR-16's check, as web runs it (`WN-282`, `lobby-location-blocker.tsx`).
  ///
  /// Three gates, in this order and for these reasons:
  ///
  /// 1. **The VPN pre-check, before any prompt.** Somebody behind a VPN will be refused
  ///    whatever their phone reports, and asking them for their location first spends the
  ///    one permission request they have on a question that cannot help them. A
  ///    pre-check that cannot run is not a refusal, so it is caught and the pipeline goes
  ///    on — the server runs its own VPN detection during the verification anyway.
  /// 2. **A position from the device**, progressively: see [GeolocatorLocationProbe].
  /// 3. **The server's verdict**, which is the only one that counts: it reverse-geocodes
  ///    the coordinates, applies the accuracy threshold and the jurisdiction rules, and —
  ///    the part the app cannot do for itself — writes the audit row that
  ///    `POST /sessions/join-token` later insists on.
  ///
  /// **Only after identity.** The liveness check hands off to a browser, and a location
  /// prompt fired underneath it lands on a screen the user has left. Web orders them the
  /// same way and says so.
  Future<void> _confirmLocation({bool force = false}) async {
    final String? id = widget.appointmentId;
    if (id == null || _locating) return;
    if (!force && _hasFreshLocation) return;
    // **Identity first, unless the user is pressing Join.** The wait exists because the
    // liveness check hands off to a browser and a prompt fired under it lands on a screen
    // nobody is looking at — which is not the situation when the user has just asked to
    // enter the session, and refusing to check then would leave them stopped by a
    // sentence about a check this screen declined to run.
    if (!force &&
        _readiness.resultFor(ReadinessCheck.liveness)?.state !=
            CheckState.passed) {
      return;
    }

    _locating = true;
    if (mounted) {
      setState(
        () => _readiness = _readiness.replacing(
          const CheckResult.checking(ReadinessCheck.location),
        ),
      );
    }
    try {
      final CheckResult result = await _runLocationPipeline(id);
      if (!mounted) return;
      setState(() => _readiness = _readiness.replacing(result));
    } finally {
      _locating = false;
    }
  }

  /// The Philippines check shared with the in-person sign page (IEN-2). Its steps and the
  /// reasons for their order are documented on [LocationPipeline].
  LocationPipeline get _pipeline => LocationPipeline(
    client: ref.read(sessionJoinClientProvider),
    egress: ref.read(publicEgressProbeProvider),
    location: ref.read(deviceLocationProbeProvider),
  );

  /// The VPN pre-check on its own, as an objection or as nothing at all.
  ///
  /// **Separate from the pipeline because this answer goes stale faster than the pipeline
  /// does** (`WN-296`). A position does not meaningfully change in three minutes; a VPN is
  /// a switch. So Join runs this on its own rather than trusting [_hasFreshLocation] --
  /// one request, no GPS fix, no delay the user will feel.
  Future<CheckResult?> _vpnObjection({String? egress}) async {
    final LocationPipelineResult? objection = await _pipeline.vpnObjection(
      egress: egress,
    );
    return objection?.asCheckResult();
  }

  Future<CheckResult> _runLocationPipeline(String appointmentId) async {
    final LocationPipelineResult result = await _pipeline.run(appointmentId);
    if (result.status == LocationPipelineStatus.verified) {
      _locatedAt = DateTime.now();
    }
    return result.asCheckResult();
  }

  /// Reads the location verification already on file.
  ///
  /// **Still read first, and still without a prompt.** It is what a verification taken on
  /// another surface — or a development server with the location gate relaxed — looks
  /// like, and starting from it means the common case needs no GPS at all. [_confirmLocation]
  /// is what runs when this comes back with nothing.
  Future<CheckResult> _location(String? appointmentId) async {
    if (appointmentId == null) {
      return const CheckResult.unknown(ReadinessCheck.location);
    }
    try {
      final LocationOutcome outcome = await ref
          .read(sessionJoinClientProvider)
          .locationStatus(appointmentId);
      return outcome.asCheckResult();
    } on Object {
      // A check that could not run is unknown, never a pass and never a block.
      return const CheckResult.unknown(ReadinessCheck.location);
    }
  }

  /// Reads whether **today's** identity check has been passed (`WN-278`).
  ///
  /// **The appointment is not what the pass is keyed on, and reading the wrong table was
  /// the whole defect.** `WN-191` wired this row to `/sessions/liveness/status`, which
  /// answers for `liveness_validations` — a row per user *per appointment*. `lobbyCheck`
  /// asks `assertAppointmentLivenessOk(mode: "daily")` for an ENP or a client and looks
  /// only in `daily_liveness_validations`; the appointment-scoped table is consulted for
  /// guests, and mobile never sends a `guestInviteToken`. So every join from a phone was
  /// judged against a pass this screen could not produce: the user took a selfie, this row
  /// turned green, `vidLivenessPassed` said "Identity confirmed. You can join now.", and
  /// the gate immediately refused with "Complete today's liveness check on your Profile
  /// before joining." — naming a screen that did not exist on mobile. Web moved its lobby
  /// to the daily pair in `DailyLivenessSessionGate`; this is the same move.
  ///
  /// **Never starts the provider by itself.** Opening a browser at a user who has just
  /// arrived in a lobby takes the screen away from them without being asked; the row
  /// states what is needed and the user chooses when.
  Future<CheckResult> _liveness() async {
    try {
      return _asCheck(await ref.read(dailyLivenessControllerProvider.future));
    } on Object {
      // A check that could not run is unknown, never a pass and never a block — the same
      // rule the location check follows, and for the same reason.
      return const CheckResult.unknown(ReadinessCheck.liveness);
    }
  }

  static CheckResult _asCheck(DailyLiveness liveness) {
    // **"Not required" is a pass for this row.** The gate only demands a daily pass of an
    // authenticated ENP or client; for anyone else there is nothing to show as outstanding,
    // and drawing a permanent red row for a check the server never asks for would block a
    // join it would have allowed.
    if (liveness.isComplete) {
      return const CheckResult.passed(ReadinessCheck.liveness);
    }
    return CheckResult(
      check: ReadinessCheck.liveness,
      state: CheckState.failed,
      failure: liveness.wasRefused
          ? CheckFailure.livenessRefused
          : CheckFailure.livenessRequired,
    );
  }

  /// Sends the user to the provider's hosted daily check.
  ///
  /// **The hand-off itself is not this screen's any more.** Holding the attempt, settling
  /// it on return and re-reading the status all belong to [DailyLivenessController], which
  /// Settings drives through the same method — and which outlives this route, so the result
  /// is collected even when the user comes back somewhere else entirely.
  Future<void> _verify() async {
    if (_verifying) return;
    final AppL10n l10n = context.l10n;
    setState(() => _verifying = true);
    try {
      final DailyLivenessStartOutcome outcome = await ref
          .read(dailyLivenessControllerProvider.notifier)
          .start();
      if (!mounted) return;
      switch (outcome) {
        case DailyLivenessStartOutcome.alreadyPassed:
          // The server already held today's pass — a dev bypass, or a check taken on
          // another surface since this lobby last asked. Honouring it saves the user a
          // selfie they do not owe.
          await _refreshLiveness();
        case DailyLivenessStartOutcome.couldNotOpen:
          _say(l10n.vidLivenessCouldNotOpen);
        case DailyLivenessStartOutcome.opened:
        // The browser has the screen; the gate settles the attempt on return and this
        // row follows it through the listener in [build].
      }
    } on Object catch (error) {
      if (!mounted) return;
      // Identity verification is a different requirement with a different remedy, and the
      // server refuses to start the check at all without it.
      final QFailure failure = FailureMapper.map(error);
      _say(
        failure.kind == FailureKind.forbidden ||
                failure.kind == FailureKind.validation
            ? l10n.livenessDailyNeedsIdentity
            : l10n.vidLivenessCouldNotOpen,
      );
    } finally {
      if (mounted) setState(() => _verifying = false);
    }
  }

  /// Re-reads the identity check and, if it now passes, the gate with it.
  ///
  /// **Both, because the gate is what actually admits.** Turning the row green while
  /// `lobbyCheck` still refuses would put the user back in front of the same wall with a
  /// screen telling them they were ready.
  Future<void> _refreshLiveness() async {
    final String? id = widget.appointmentId;
    // IEN-1: nothing of the lobby runs until the path is known, and never for an
    // in-person appointment that is leaving. This is reachable from outside the screen
    // (the daily-liveness listener in `build`), so the guard sits here.
    if (id == null || _resolvingPath) return;
    final CheckResult result = await _liveness();
    if (!mounted) return;
    setState(() => _readiness = _readiness.replacing(result));
    if (result.state == CheckState.passed) {
      _say(context.l10n.vidLivenessPassed);
      await _checkGate(id);
      // Identity has only just passed, which is the moment the jurisdiction check was
      // waiting for (`WN-282`). Web starts its pipeline on the same edge.
      unawaited(_confirmLocation());
    }
  }

  void _say(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _checkGate(String appointmentId) async {
    // CON-8 — asked alongside the gate, not after it, so the purpose is known by the time
    // the gate's answer is drawn. The provider never throws: a failed read is a
    // notarisation.
    final Future<SessionAppointment> facts = ref.read(
      sessionAppointmentProvider(appointmentId).future,
    );
    try {
      final LobbyDecision decision = await ref
          .read(sessionJoinClientProvider)
          .lobbyCheck(appointmentId);

      /// Whether this viewer is the ENP, for whom the appointment read decides whether
      /// Start is offered at all — so a failure there is a real failure.
      EnpSessionEntry? hostEntry;
      if (decision.participantRole == 'enp' ||
          (decision.gate == LobbyGate.wrongStatus &&
              decision.status == 'confirmed')) {
        hostEntry = await ref
            .read(sessionJoinClientProvider)
            .enpSessionEntry(appointmentId);
      }
      final SessionAppointment appointment = await facts;
      if (mounted) {
        setState(() {
          _decision = decision;
          _appointment = appointment;
          _hostEntry = hostEntry;
          _entryError = null;
          if (_closedOnArrival.contains(decision.gate)) _available = false;
        });
        if (decision.gate.isAdmitted) {
          unawaited(
            _loadAcknowledgment(
              appointmentId,
              appointment,
              decision.participantRole,
            ),
          );
        }
      }
      // **Shown the moment it is known, not only after a Join tap** (`session end` fix).
      // `_join` already refuses when `_decision` is closed, but nothing used to act on
      // that until the user tried — so an appointment the notary had already ended still
      // ran through readiness checks and offered a Join button that could only fail. An
      // ended appointment is provably over; there is nothing left for the checks to be
      // readiness *for*.
      if (decision.isEnded) {
        if (mounted) setState(() => _available = false);
        unawaited(_checkEndedDocument(appointmentId));
      }
    } on Object catch (error) {
      // The gate could not be asked. The lobby stays open and the join attempt will
      // report honestly — refusing here would strand a user whose session is fine.
      if (mounted) {
        setState(() {
          _decision = null;
          _hostEntry = null;
          _entryError = FailureCopy.of(
            context.l10n,
            FailureMapper.map(error),
          ).body;
        });
      }
    }
  }

  /// Reads whether this signer's document is already sealed, for an appointment
  /// [_checkGate] has just found to be over (`session end` fix).
  ///
  /// **The same two reads `_readSigning`/`_refreshSigning` make on the live session
  /// route** — which document, then whether its roster says `notarizedPdfReady` — kept to
  /// exactly those two because that is all this screen needs to decide between the
  /// completion screen and the plain ended one. The attestation and notarial-book reads
  /// that route also makes are about *offering to sign*, which is meaningless here: the
  /// session is over, so nothing on this screen can open a signing sheet.
  Future<void> _checkEndedDocument(String appointmentId) async {
    try {
      final AppointmentSigning read = await ref
          .read(ienSigningReaderProvider)
          .read(appointmentId);
      final String? fileId = read.documentFileId;
      if (fileId == null) {
        if (mounted) setState(() => _endedDocumentSealed = false);
        return;
      }
      final MeetingDocumentSigners roster = await ref
          .read(ienSigningClientProvider)
          .signers(meetingId: appointmentId, documentId: fileId);
      if (!mounted) return;
      setState(() {
        _endedDocumentId = fileId;
        _endedRoster = roster;
        _endedDocumentSealed = roster.notarizedPdfReady;
      });
      // The prefetch, the moment sealed is known true — the same trigger shape `PAL-20`
      // uses on the live route, so a signer who opens Documents right after this screen
      // finds the file already there rather than waiting out a second fetch.
      if (roster.notarizedPdfReady) unawaited(_startEndedDocumentFetch());
    } on Object {
      // Unknown reads as not-sealed-yet, never as a refusal: the plain ended state and
      // its way back to Documents is always a safe thing to show, whatever the reason
      // this particular read could not answer.
      if (mounted) setState(() => _endedDocumentSealed = false);
    }
  }

  /// Fetches and writes the sealed PDF exactly once for this screen (`session end` fix,
  /// mirroring `PAL-20`'s `_fetchNotarizedFile`).
  Future<File> _fetchEndedDocumentFile() async {
    final File? cached = _endedDocumentFile;
    if (cached != null) return cached;
    final String? doc = _endedDocumentId;
    final String? id = widget.appointmentId;
    if (doc == null || id == null) throw FailureMapper.of(FailureKind.unknown);

    final List<int> bytes = await ref
        .read(ienSigningClientProvider)
        .notarizedPdf(meetingId: id, documentId: doc);

    final Directory root = await getApplicationDocumentsDirectory();
    final Directory folder = Directory('${root.path}/notarized');
    if (!folder.existsSync()) folder.createSync(recursive: true);
    final File file = File('${folder.path}/$doc.pdf');
    await file.writeAsBytes(bytes, flush: true);
    _endedDocumentFile = file;
    return file;
  }

  Future<void> _startEndedDocumentFetch() async {
    setState(
      () => _endedDocumentFetchState = _EndedDocumentFetchState.fetching,
    );
    try {
      await _fetchEndedDocumentFile();
      if (!mounted) return;
      setState(() => _endedDocumentFetchState = _EndedDocumentFetchState.ready);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        _endedDocumentFetchFailure = FailureMapper.map(error);
        _endedDocumentFetchState = _EndedDocumentFetchState.failed;
      });
    }
  }

  /// Tries the fetch again — offered only when [FailureRecovery] says the refusal is one
  /// a retry can fix, via the route's own `onRetry` wiring below.
  void _retryEndedDocumentFetch() {
    setState(() {
      _endedDocumentFetchState = _EndedDocumentFetchState.idle;
      _endedDocumentFetchFailure = null;
    });
    unawaited(_startEndedDocumentFetch());
  }

  /// The sealed PDF's password, from the roster this screen already read.
  ///
  /// **Nothing on this screen showed it** (`WN-251`). It was put on the clipboard and
  /// never displayed, so a signer whose session had just ended held a locked file, a key
  /// they could not see, and — once the clipboard was overwritten — no way back to it. The
  /// panel that shows it has been on the live session screen and the documents list all
  /// along; it is on the completion screen now too.
  String? get _endedDocumentPassword {
    final MeetingDocumentSigners? roster = _endedRoster;
    return roster?.isPasswordProtected == true
        ? roster!.documentPassword!.trim()
        : null;
  }

  /// A legacy encrypted seal's password, on the clipboard for a copy opened elsewhere.
  /// Nothing shows it (web `484e21f4a`).
  Future<void> _copyEndedDocumentPasswordIfAny() async {
    final String? password = _endedDocumentPassword;
    if (password == null) return;
    await ref.read(clipboardWriterProvider).copy(password);
  }

  /// Reads the sealed PDF **in the app** (`WN-265`).
  ///
  /// **"View document" and "Share" both called the share sheet.** One errand under two
  /// names, and the errand handed a notarial instrument to whatever PDF reader the phone
  /// has — outside the `document_preview` screenshot protection, in front of a password
  /// prompt. The documents list stopped doing that; this screen, which is where a signer
  /// most often meets their document for the first time, was still doing it.
  /// Hands the sealed PDF to the system sheet (FR-DEL-03).
  ///
  /// Distinct from [_readEndedDocument] now that reading happens in the app: this is the
  /// client sending a copy somewhere, which is a thing they asked for rather than the only
  /// way to look at their own document.
  Future<void> _shareEndedDocument() async {
    final File file = await _fetchEndedDocumentFile();
    await _copyEndedDocumentPasswordIfAny();
    if (!mounted) return;
    await ref
        .read(shareSheetProvider)
        .shareFile(file.path, title: context.l10n.delDocumentTitle);
  }

  Future<void> _readEndedDocument() async {
    final File file = await _fetchEndedDocumentFile();
    await _copyEndedDocumentPasswordIfAny();
    if (!mounted) return;
    await Navigator.of(context).push(
      QPage.imperative<void>(
        builder: (BuildContext context) => NotarizedPdfViewerScreen(
          path: file.path,
          // One document per session, so its own name is not what tells it apart.
          title: context.l10n.delDocumentTitle,
          password: _endedDocumentPassword,
          onBack: () => Navigator.of(context).pop(),
        ),
      ),
    );
  }

  Future<void> _downloadEndedDocument() async {
    // Fetching and writing the file *is* the save — `CompletionScreen` has no separate
    // "already downloaded" indicator for this screen to hold, unlike the live session
    // route's inline signing status line.
    await _fetchEndedDocumentFile();
    await _copyEndedDocumentPasswordIfAny();
  }

  /// Why the last join attempt did not go through. Null until one fails.
  String? _joinFailure;

  /// Set once the server has refused a start, so the receipts it may be asking about
  /// are all offered again (saving one also records the review a hybrid start needs).
  bool _reviewAllReceipts = false;

  /// Asks for the eDST receipts a stamped remote or hybrid session cannot start
  /// without. False only when the notary left the form unsaved: an unreadable list is
  /// left for the server to judge, and its refusal is shown as it says it.
  Future<bool> _receiptsSaved(String appointmentId) async {
    final SessionAppointment? appointment = _appointment;
    if (appointment?.isConsultation == true ||
        appointment?.sessionMode == SessionMode.inPerson) {
      return true;
    }
    final EdstReceiptsClient client = ref.read(edstReceiptsClientProvider);
    final EdstDocuments list;
    try {
      list = await client.list(appointmentId);
    } on Object {
      return true;
    }
    final List<EdstDocument> wanted = _reviewAllReceipts
        ? list.documents
        : list.documents.where((EdstDocument d) => !d.isSaved).toList();
    if (!list.editable || wanted.isEmpty || !mounted) return true;
    return SessionEdstSheet.show(
      context,
      client: client,
      appointmentId: appointmentId,
      documents: wanted,
    );
  }

  /// Joins the session, with or without publishing video (NFR-OFF-05).
  ///
  /// **One method, because it is one join.** The audio-only path differs in exactly one
  /// thing — whether the camera is published — and everything else about it, the gate, the
  /// token, the failure copy, is identical. A second method would be the same code twice
  /// with one line changed, which is how two paths start disagreeing about admission.
  Future<void> _join({bool withCamera = true}) async {
    final String? id = widget.appointmentId;
    if (id == null || _entering || _entryError != null) return;
    if (_acknowledgmentPending) return;
    final AppL10n l10n = context.l10n;
    final isEnpHost =
        _hostEntry?.isAssignedEnp == true ||
        _decision?.participantRole == 'enp';
    setState(() {
      _joinFailure = null;
      _entering = true;
    });
    try {
      LobbyDecision? decision = _decision;
      if (!await _recordAcknowledgment(id)) return;
      if (!mounted) return;
      if (isEnpHost) {
        if (_hostEntry?.needsStart == true) {
          final bool saved = await _receiptsSaved(id);
          if (!mounted) return;
          if (!saved) {
            setState(
              () => _joinFailure =
                  'Save the eDST transaction number, payment date, and ATC code '
                  'before starting this session.',
            );
            return;
          }
        }
        decision = await ref
            .read(sessionJoinClientProvider)
            .startEnpSession(id);
        if (!mounted) return;
        setState(() {
          _decision = decision;
          if (decision!.gate.isAdmitted) {
            _hostEntry = const EnpSessionEntry(
              isAssignedEnp: true,
              status: 'in_session',
              canStart: false,
            );
          }
        });
      }
      if (decision != null && !decision.gate.isAdmitted) {
        setState(() => _available = false);
        return;
      }
      // **The jurisdiction check, refreshed before the token is asked for** (`WN-282`).
      // The server refuses to mint one without an allowed verification newer than
      // `SESSION_LOCATION_TOKEN_TTL_MIN`, and it refuses with `FORBIDDEN` — which this app
      // renders as "Your account doesn't have access to this", a sentence about the wrong
      // thing entirely. Asking here means the lobby says what is actually wrong, and says
      // it before taking the user to a screen it cannot open.
      // **A verification taken before the tunnel is not a verification** (`WN-296`).
      // `_hasFreshLocation` treats a pass as good for three minutes and the server's own
      // window is five, so a client could clear the check, switch a VPN on, and press Join
      // inside the window — and both this screen and `assertRecentAllowedLocation` would
      // be reading a row written before the tunnel existed. The position in that row is
      // still fine; what changed is whether we may believe it, and that is one request to
      // ask.
      final CheckResult? tunnelled = await _vpnObjection();
      if (!mounted) return;
      if (tunnelled != null) {
        // Dropped, so the next attempt re-takes the position rather than reusing a pass
        // this one has just disowned.
        _locatedAt = null;
        setState(() {
          _readiness = _readiness.replacing(tunnelled);
          // The VPN's own line, not "we couldn't confirm you are in the Philippines —
          // check again, then join". We confirmed it fine; what we cannot do is believe
          // it, and checking again will say the same thing until the tunnel is off.
          _joinFailure = tunnelled.fixOf(l10n) ?? l10n.vidLocationNotVerified;
        });
        return;
      }
      if (!_hasFreshLocation) await _confirmLocation(force: true);
      if (!mounted) return;
      if (_readiness.resultFor(ReadinessCheck.location)?.state !=
          CheckState.passed) {
        setState(() => _joinFailure = l10n.vidLocationNotVerified);
        return;
      }

      final JoinTicket ticket = await ref
          .read(sessionJoinClientProvider)
          .issueJoinToken(id);
      // The session takes the camera from here; this hands it back first (`WN-280`).
      await _stopPreview();
      if (!mounted) return;
      context.push(
        AppRoutes.sessionLive,
        extra: (ticket: ticket, appointmentId: id, withCamera: withCamera),
      );
    } on Object catch (error) {
      if (mounted) {
        if (error is SessionStartException) _reviewAllReceipts = true;
        setState(() {
          _available = isEnpHost;
          _joinFailure = error is SessionStartException
              ? error.message
              : FailureCopy.of(l10n, FailureMapper.map(error)).body;
        });
      }
    } finally {
      if (mounted) setState(() => _entering = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    // The notary opening their own sealed session gets the notary's completion words
    // (MQA-10, iOS 11/3): the client's say a copy was saved to "your documents".
    final String? enpId = _appointment?.enpId;
    final bool viewerIsNotary =
        enpId != null && enpId == ref.read(currentUserProvider)?.id;
    // **The pass can arrive from outside this screen** (`WN-278`). `DailyLivenessGate`
    // settles the hosted attempt wherever the user returns to, and Settings can run the
    // check while a lobby is still on the stack underneath. Listening keeps the row and
    // the gate honest in both cases; without it this screen would sit on the status it
    // read when it opened.
    ref.listen<AsyncValue<DailyLiveness>>(dailyLivenessControllerProvider, (
      AsyncValue<DailyLiveness>? previous,
      AsyncValue<DailyLiveness> next,
    ) {
      final DailyLiveness? resolved = next.value;
      if (resolved == null || next.isLoading) return;
      if (previous?.value?.isComplete == resolved.isComplete) return;
      unawaited(_refreshLiveness());
    });

    if (_resolvingPath) {
      return Scaffold(
        body: Center(
          child: Semantics(
            label: context.l10n.shellLoadingLabel,
            child: const CircularProgressIndicator(),
          ),
        ),
      );
    }

    final LobbyDecision? refused = _decision?.gate.isAdmitted == false
        ? _decision
        : null;
    final ({String title, String body})? gateCopy = refused == null
        ? null
        : lobbyGateCopy(refused);

    return Scaffold(
      body: SessionLobbyScreen(
        readiness: _readiness,
        // **The appointment's schedule, or nothing** (`WN-244`). This was
        // `widget.scheduledAt ?? DateTime.now()`, and no caller ever passed a
        // `scheduledAt` — `AppRoutes.sessionLobbyFor` carries only the appointment id — so
        // every user saw the current date and time presented as their booking. The
        // parameter is gone with the fallback, and the value comes from the one read that
        // already knows it: CON-8's [SessionAppointment], which is null until the gate has
        // been asked and `unknown` when the read failed. A second source would be one more
        // thing to disagree.
        scheduledAt: _appointment?.scheduledAt,
        durationMinutes: _appointment?.durationMinutes,
        appointmentTitle: _appointment?.title,
        clientName: _appointment?.clientName,
        enpName: _appointment?.enpName,
        isGuest: _decision?.participantRole == 'guest_signer',
        acknowledgmentPending: _acknowledgmentPending,
        acknowledgment: switch (_acknowledgment) {
          null => null,
          final LobbyAcknowledgment asked => SessionLobbyAcknowledgment(
            statement: asked.text,
            acknowledged: _acknowledged,
            locked: asked.isRecorded,
            editor: asked.role == 'enp' ? _statement : null,
            onChanged: (bool value) => setState(() => _acknowledged = value),
          ),
        },
        isAvailable: _available,
        // **Only when the gate is what closed it.** `_available` also goes false when the
        // join call itself fails with INT-04 unwired, and that is a different sentence.
        gate: refused?.gate,
        gateTitle: gateCopy?.title,
        gateDetail: refused == null
            ? _joinFailure
            : gateCopy?.body ?? refused.detail,
        onJoin: _join,
        primaryActionLabel: _hostEntry?.needsStart == true
            ? context.l10n.vidLobbyStart
            : (_hostEntry?.isAssignedEnp == true ||
                  _decision?.participantRole == 'enp')
            ? context.l10n.vidRejoin
            : null,
        audioOnlyActionLabel: _hostEntry?.needsStart == true
            ? context.l10n.vidLobbyStartAudioOnly
            : null,
        isEntering: _entering,
        entryAllowed:
            _entryError == null &&
            !(_hostEntry?.needsStart == true && _hostEntry?.canStart == false),
        entryMessage:
            _entryError ??
            (_hostEntry?.needsStart == true && _hostEntry?.canStart == false
                // CON-11 — a consultation is refused only once its window has ended,
                // so its sentence says that rather than "outside its start window".
                ? (_consultation == null
                      ? context.l10n.vidLobbyStartWindow
                      : context.l10n.vidLobbyConsultationClosedEnp)
                : _joinFailure),
        consultation: _consultation,
        isHost: _isHost,
        onMessage: () => context.push(AppRoutes.messages),
        onReschedule: () => context.go(AppRoutes.requestWizard),
        onRecheck: () => _runChecks(userRequested: true),
        onVerifyIdentity: widget.appointmentId == null ? null : _verify,
        isVerifying: _verifying,
        deviceCheck: LobbyDeviceCheck(
          selfView: _preview.hasCamera
              ? LobbyPreviewVideo(camera: _preview.camera)
              : null,
          isStarting: _preview.isStarting,
          hasRun: _previewRan,
          isMicrophoneLive: _preview.hasMicrophone,
          level: _preview.level,
          hasHeardVoice: _preview.hasHeardVoice,
        ),
        onConfirmSelfView: () => setState(
          () => _readiness = SessionReadiness(
            results: _readiness.results,
            hasConfirmedSelfView: true,
            hasConfirmedAudio: _readiness.hasConfirmedAudio,
          ),
        ),
        onConfirmAudio: () => setState(
          () => _readiness = SessionReadiness(
            results: _readiness.results,
            hasConfirmedSelfView: _readiness.hasConfirmedSelfView,
            hasConfirmedAudio: true,
          ),
        ),
        onBack: () => context.go(AppRoutes.home),
        onOpenSettings: _openDeviceSettings,
        // NFR-OFF-05's fallback, and QA-SESS-1 AC2's other half. **It used to be `null`,
        // citing a provider that was not wired** — but `livekit_client` has been a
        // dependency since `WN-192`, `VID2-T09` proves a camera-less device holds a session,
        // and the session screen already carries the audio-only notice. The lobby was the
        // only part still refusing, so a failed camera stopped the user dead on the one
        // screen whose job is to get them past exactly that.
        // Returned, not `unawaited`: joining is one join. See the signing route's note on
        // why `unawaited` leaves `QSingleTap` nothing to hold the control with.
        onJoinAudioOnly: () => _join(withCamera: false),
        // Same as the session (`WN-203`): the sheet opens over the lobby rather than
        // navigating. `go` would discard the four readiness checks and both FR-VID-02
        // confirmations, and `push` cannot reach a shell branch from a full-screen route.
        onGetHelp: () =>
            SupportScope.openFrom(context, surface: 'lobby_control'),
        // **`session end` fix.** True the moment `_checkGate` reads `session_ended`, or
        // `wrong_status` with `status: "ended"` — see `LobbyDecision.isEnded`'s own note on
        // why the second wording is the one a session that ended from a live call actually
        // takes.
        isEndedSession: _decision?.isEnded ?? false,
        onGoToDocuments: () => context.go(AppRoutes.documents),
        // Built here rather than passed as booleans, the same pattern `signing` below uses:
        // this route already owns the fetch-once state, so it hands the screen the whole
        // widget instead of teaching `SessionLobbyScreen` how to assemble one.
        completion: _endedDocumentSealed != true
            ? null
            : CompletionScreen(
                onViewDocument: () => _readEndedDocument(),
                onDownload: () => _downloadEndedDocument(),
                // Kept, and now distinct from reading: FR-DEL-03 asks for share as well, and
                // sending a copy to someone is the client's own errand rather than a second
                // name for opening their own document.
                onShare: () => _shareEndedDocument(),
                forNotary: viewerIsNotary,
                onBackToHome: () => viewerIsNotary
                    ? (context.canPop()
                          ? context.pop()
                          : context.go(AppRoutes.enpAppointments))
                    : context.go(AppRoutes.documents),
                // Shown from the moment the file is, and under the same condition — a
                // document that can be read is never one whose key is hidden.
                isViewAvailable:
                    _endedDocumentFetchState == _EndedDocumentFetchState.ready,
                isDownloadAvailable:
                    _endedDocumentFetchState == _EndedDocumentFetchState.ready,
                isShareAvailable:
                    _endedDocumentFetchState == _EndedDocumentFetchState.ready,
                unavailableReason: switch (_endedDocumentFetchState) {
                  _EndedDocumentFetchState.idle ||
                  _EndedDocumentFetchState.fetching =>
                    context.l10n.vidDocumentPreparing,
                  _EndedDocumentFetchState.ready => null,
                  _EndedDocumentFetchState.failed => FailureCopy.of(
                    context.l10n,
                    _endedDocumentFetchFailure!,
                  ).body,
                },
                onRetry:
                    _endedDocumentFetchState ==
                            _EndedDocumentFetchState.failed &&
                        _endedDocumentFetchFailure!.recovery !=
                            FailureRecovery.contactSupport
                    ? _retryEndedDocumentFetch
                    : null,
              ),
      ),
    );
  }
}
