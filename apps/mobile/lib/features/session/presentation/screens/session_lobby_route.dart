import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:path_provider/path_provider.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/delivery/presentation/screens/completion_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/session/data/http_session_liveness.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/device_lobby_probes.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';

part 'session_lobby_route.g.dart';

/// Camera and microphone, for the lobby. Separate from ONB-7's KYC permission seam — see
/// [MediaDeviceProbe] for why.
@Riverpod(keepAlive: true)
MediaDeviceProbe mediaDeviceProbe(Ref ref) => const DeviceMediaDeviceProbe();

@Riverpod(keepAlive: true)
BatteryProbe batteryProbe(Ref ref) => DeviceBatteryProbe();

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
  SessionReadiness _readiness = const SessionReadiness();
  bool _available = true;

  /// The server's answer, null until the check has run.
  LobbyDecision? _decision;

  /// Purpose, time and length (CON-8). Null until the gate has been asked.
  SessionAppointment? _appointment;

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
    _runChecks();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Only recheck after Settings, not during the permission dialogs or liveness flow.
    if (state == AppLifecycleState.resumed && _returningFromSettings) {
      _returningFromSettings = false;
      _runChecks();
    }
  }

  Future<void> _openDeviceSettings() async {
    _returningFromSettings = true;
    final opened = await ref.read(mediaDeviceProbeProvider).openSettings();
    if (!opened) _returningFromSettings = false;
  }

  /// Media prompts are sequential; network and other checks run alongside them.
  Future<void> _runChecks() async {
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
        _location(id),
        // `WN-191` — the identity check the server has always required and the lobby never
        // asked about. `WN-278` repointed it at the daily pass the gate actually reads.
        _liveness(),
      ]);

      // The gate is asked separately from the readiness list because it is a different
      // question: the list says whether the equipment will work, the gate says whether this
      // user may join this session at all.
      if (id != null) await _checkGate(id);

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
  }

  /// Reads the location verification already on file.
  ///
  /// **Never prompts for GPS here.** `/sessions/location/lobby-status` exists precisely so
  /// the lobby can be restored without re-asking, and a permission prompt fired while the
  /// user is waiting for a notary is the wrong moment for it.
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
    if (id == null) return;
    final CheckResult result = await _liveness();
    if (!mounted) return;
    setState(
      () => _readiness = SessionReadiness(
        results: <CheckResult>[
          for (final CheckResult r in _readiness.results)
            if (r.check != ReadinessCheck.liveness) r,
          result,
        ],
        hasConfirmedSelfView: _readiness.hasConfirmedSelfView,
        hasConfirmedAudio: _readiness.hasConfirmedAudio,
      ),
    );
    if (result.state == CheckState.passed) {
      _say(context.l10n.vidLivenessPassed);
      await _checkGate(id);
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
        });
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

  /// The password, put on the clipboard before the document is read or reported as saved —
  /// same pairing `_withNotarizedDocument` keeps on the live session route.
  Future<void> _copyEndedDocumentPasswordIfAny() async {
    final String? password = _endedDocumentPassword;
    if (password == null) return;
    await ref.read(clipboardWriterProvider).copy(password);
    if (mounted) setState(() => _endedPasswordCopied = true);
  }

  /// Whether the password is already on the clipboard, which changes what the panel says.
  bool _endedPasswordCopied = false;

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
      MaterialPageRoute<void>(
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

  /// Joins the session, with or without publishing video (NFR-OFF-05).
  ///
  /// **One method, because it is one join.** The audio-only path differs in exactly one
  /// thing — whether the camera is published — and everything else about it, the gate, the
  /// token, the failure copy, is identical. A second method would be the same code twice
  /// with one line changed, which is how two paths start disagreeing about admission.
  Future<void> _join({bool withCamera = true}) async {
    final String? id = widget.appointmentId;
    if (id == null || _entering || _entryError != null) return;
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
      if (isEnpHost) {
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
      final JoinTicket ticket = await ref
          .read(sessionJoinClientProvider)
          .issueJoinToken(id);
      if (!mounted) return;
      context.push(
        AppRoutes.sessionLive,
        extra: (ticket: ticket, appointmentId: id, withCamera: withCamera),
      );
    } on Object catch (error) {
      if (mounted) {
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
        isAvailable: _available,
        // **Only when the gate is what closed it.** `_available` also goes false when the
        // join call itself fails with INT-04 unwired, and that is a different sentence.
        gate: _decision?.gate.isAdmitted == false ? _decision?.gate : null,
        gateDetail: _decision?.gate.isAdmitted == false
            ? _decision?.detail
            : _joinFailure,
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
        onMessage: () => context.push(AppRoutes.messages),
        onReschedule: () => context.go(AppRoutes.requestWizard),
        onRecheck: _runChecks,
        onVerifyIdentity: widget.appointmentId == null ? null : _verify,
        isVerifying: _verifying,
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
        onJoinAudioOnly: () => unawaited(_join(withCamera: false)),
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
                onViewDocument: () => unawaited(_readEndedDocument()),
                onDownload: () => unawaited(_downloadEndedDocument()),
                // Kept, and now distinct from reading: FR-DEL-03 asks for share as well, and
                // sending a copy to someone is the client's own errand rather than a second
                // name for opening their own document.
                onShare: () => unawaited(_shareEndedDocument()),
                onBackToHome: () => context.go(AppRoutes.documents),
                // Shown from the moment the file is, and under the same condition — a
                // document that can be read is never one whose key is hidden.
                documentPassword:
                    _endedDocumentFetchState == _EndedDocumentFetchState.ready
                    ? _endedDocumentPassword
                    : null,
                documentPasswordCopied: _endedPasswordCopied,
                onCopyDocumentPassword: (String password) async {
                  await ref.read(clipboardWriterProvider).copy(password);
                  if (mounted) setState(() => _endedPasswordCopied = true);
                },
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
