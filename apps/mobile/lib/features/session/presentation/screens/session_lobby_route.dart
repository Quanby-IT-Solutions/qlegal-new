import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:path_provider/path_provider.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/delivery/presentation/screens/completion_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/http_session_liveness.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/pending_liveness_store.dart';
import 'package:mobile/features/session/data/device_lobby_probes.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';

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

/// Opens the provider's hosted check in the browser.
///
/// **Its own provider so a test can prove the round trip without a plugin** — the same
/// seam, and the same reason, as `supportDialler`. The hosted flow is the one part of the
/// identity check the app does not run, and every defect in it so far has been in the
/// handover rather than in either side of it.
typedef HostedCheckOpener = Future<bool> Function(Uri uri, {LaunchMode mode});

@Riverpod(keepAlive: true)
HostedCheckOpener hostedCheckOpener(Ref ref) => launchUrl;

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
  const SessionLobbyRoute({super.key, this.appointmentId, this.scheduledAt});

  final String? appointmentId;
  final DateTime? scheduledAt;

  @override
  ConsumerState<SessionLobbyRoute> createState() => _SessionLobbyRouteState();
}

/// Where the ended lobby's one-time fetch of the sealed PDF stands (`session end` fix).
/// The same shape as `notarial_session_route.dart`'s `_NotarizedFetchState`, kept as a
/// separate instance because this screen is reached without ever opening that route.
enum _EndedDocumentFetchState { idle, fetching, ready, failed }

class _SessionLobbyRouteState extends ConsumerState<SessionLobbyRoute>
    with WidgetsBindingObserver {
  SessionReadiness _readiness = const SessionReadiness();
  bool _available = true;

  /// The server's answer, null until the check has run.
  LobbyDecision? _decision;

  /// True while the provider is being opened.
  bool _verifying = false;

  /// The attempt the user was sent away to complete, held so it can be finished when they
  /// come back. Null when nothing is outstanding.
  ///
  /// **Mirrored to disk, because the process may not survive the browser** (`WN-191`). See
  /// [PendingLivenessStore]: an attempt kept only here is lost when Android reclaims the
  /// backgrounded app, and a lost attempt is a passed selfie the server is never told
  /// about.
  String? _pendingTransactionId;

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
    _restorePendingVerification();
    _runChecks();
  }

  /// Picks up an attempt this process did not start.
  ///
  /// **A cold start after the provider is the case that matters.** The app was killed while
  /// the browser had the screen; the user comes back to a fresh process with no
  /// `didChangeAppLifecycleState` to fire, because nothing was ever paused. Without this
  /// the outstanding attempt is simply never collected.
  void _restorePendingVerification() {
    final String? id = widget.appointmentId;
    if (id == null) return;
    final String? outstanding = ref.read(pendingLivenessStoreProvider).read(id);
    if (outstanding == null) return;
    _pendingTransactionId = outstanding;
    unawaited(_finishVerification());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// **The provider runs in the browser, so returning is the only signal we get**
  /// (`WN-191`, the same shape as `WN-186`'s payment). There is no callback into the app:
  /// the hosted flow redirects to the *web* callback page, and the user switches back by
  /// hand. Resuming is therefore when we ask what happened.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        _pendingTransactionId != null &&
        !_verifying) {
      unawaited(_finishVerification());
    }
  }

  /// Runs all four checks (FR-VID-01).
  ///
  /// **Concurrently, and none of them blocks the others.** A camera probe that hangs must
  /// not stop the connection check reporting — the user needs every answer it can give,
  /// not the first one it gets stuck on.
  Future<void> _runChecks() async {
    setState(
      () => _readiness = SessionReadiness(
        results: ReadinessCheck.values.map(CheckResult.checking).toList(),
        hasConfirmedSelfView: _readiness.hasConfirmedSelfView,
        hasConfirmedAudio: _readiness.hasConfirmedAudio,
      ),
    );

    final MediaDeviceProbe media = ref.read(mediaDeviceProbeProvider);
    final String? id = widget.appointmentId;
    final List<CheckResult> results = await Future.wait(<Future<CheckResult>>[
      media.camera(),
      media.microphone(),
      ConnectionCheck(ref.read(connectivityMonitorProvider)).measure(),
      ref.read(batteryProbeProvider).level(),
      // WIR-16 — the server-side jurisdiction check, run **with** the device checks and
      // **before** any token is asked for. A check that cannot run reports unknown, which
      // neither passes nor blocks.
      _location(id),
      // `WN-191` — the identity check the server has always required and the lobby never
      // asked about.
      _liveness(id),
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

  /// Reads whether this appointment's identity check has been passed (`WN-191`).
  ///
  /// **Never starts the provider by itself.** Opening a browser at a user who has just
  /// arrived in a lobby takes the screen away from them without being asked; the row
  /// states what is needed and the user chooses when.
  Future<CheckResult> _liveness(String? appointmentId) async {
    if (appointmentId == null) {
      return const CheckResult.unknown(ReadinessCheck.liveness);
    }
    try {
      final SessionLiveness status = await ref
          .read(sessionLivenessClientProvider)
          .status(appointmentId);
      return _asCheck(status);
    } on Object {
      // A check that could not run is unknown, never a pass and never a block — the same
      // rule the location check follows, and for the same reason.
      return const CheckResult.unknown(ReadinessCheck.liveness);
    }
  }

  static CheckResult _asCheck(SessionLiveness status) {
    if (status.isVerified) {
      return const CheckResult.passed(ReadinessCheck.liveness);
    }
    return CheckResult(
      check: ReadinessCheck.liveness,
      state: CheckState.failed,
      failure: status.wasRefused
          ? CheckFailure.livenessRefused
          : CheckFailure.livenessRequired,
    );
  }

  /// Sends the user to the provider's hosted check.
  Future<void> _verify() async {
    final String? id = widget.appointmentId;
    if (id == null || _verifying) return;
    final AppL10n l10n = context.l10n;
    setState(() => _verifying = true);
    try {
      final LivenessStart start = await ref
          .read(sessionLivenessClientProvider)
          .start(id);
      if (!mounted) return;

      // **The server can record a pass without opening anything** — a dev bypass, or a
      // check already satisfied between the status read and this call. Honouring it saves
      // the user a selfie they do not owe.
      if (start.alreadyVerified) {
        await _refreshLiveness();
        return;
      }

      if (!start.canOpen) {
        _say(l10n.vidLivenessCouldNotOpen);
        return;
      }

      final bool opened = await ref.read(hostedCheckOpenerProvider)(
        Uri.parse(start.redirectUrl!),
        mode: LaunchMode.externalApplication,
      );
      if (!mounted) return;
      if (!opened) {
        _say(l10n.vidLivenessCouldNotOpen);
        return;
      }
      // Held so returning to the app can finish the attempt. Set only once the browser
      // actually opened, or a failed launch would leave the lobby waiting for a result
      // that was never started.
      //
      // Written to disk as well, so the attempt outlives a process the OS reclaims while
      // the provider has the screen.
      await ref
          .read(pendingLivenessStoreProvider)
          .write(appointmentId: id, transactionId: start.transactionId);
      if (!mounted) return;
      setState(() => _pendingTransactionId = start.transactionId);
    } on Object {
      if (mounted) _say(l10n.vidLivenessCouldNotOpen);
    } finally {
      if (mounted) setState(() => _verifying = false);
    }
  }

  /// Asks the server what the provider decided, once the user is back.
  Future<void> _finishVerification() async {
    final String? id = widget.appointmentId;
    final String? transaction = _pendingTransactionId;
    if (id == null || transaction == null) return;
    setState(() => _verifying = true);

    // **Forgotten only once the server has answered.** This used to clear the attempt
    // whatever happened, so a user who glanced back at the app mid-check threw their own
    // result away: the real return, moments later, had nothing left to complete. The
    // provider is still working in that case, and an attempt still in flight is precisely
    // the one worth keeping.
    bool answered = false;
    try {
      await ref.read(sessionLivenessClientProvider).complete(id, transaction);
      answered = true;
    } on Object {
      // The attempt may simply not be finished. Nothing is claimed either way; the status
      // read below is what decides, and the attempt is held for the next return.
    }
    if (answered) await ref.read(pendingLivenessStoreProvider).clear();
    if (!mounted) return;
    setState(() {
      _verifying = false;
      if (answered) _pendingTransactionId = null;
    });
    await _refreshLiveness();
  }

  /// Re-reads the identity check and, if it now passes, the gate with it.
  ///
  /// **Both, because the gate is what actually admits.** Turning the row green while
  /// `lobbyCheck` still refuses would put the user back in front of the same wall with a
  /// screen telling them they were ready.
  Future<void> _refreshLiveness() async {
    final String? id = widget.appointmentId;
    if (id == null) return;
    final CheckResult result = await _liveness(id);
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
    try {
      final LobbyDecision decision = await ref
          .read(sessionJoinClientProvider)
          .lobbyCheck(appointmentId);
      if (mounted) setState(() => _decision = decision);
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
    } on Object {
      // The gate could not be asked. The lobby stays open and the join attempt will
      // report honestly — refusing here would strand a user whose session is fine.
      if (mounted) setState(() => _decision = null);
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
    if (id == null) return;
    final AppL10n l10n = context.l10n;
    // Cleared before trying, so a second attempt does not show the first one's reason.
    setState(() => _joinFailure = null);

    // WIR-16 — the server has already answered, so a closed gate is not asked again. The
    // screen's unavailable branch offers a human, which is the right destination for
    // "the session has ended" and "this is not yours" alike: both are things only a
    // person can sort out, and neither is a retry.
    final LobbyDecision? decision = _decision;
    if (decision != null && !decision.gate.isAdmitted) {
      setState(() => _available = false);
      return;
    }

    try {
      final JoinTicket ticket = await ref
          .read(sessionJoinClientProvider)
          .issueJoinToken(id);
      if (!mounted) return;
      // **The step that was missing** (`WN-192`). The token was minted and then dropped on
      // the floor: `_join` awaited it, said "VID-2 owns the session itself", and no code
      // anywhere opened VID-2. Tapping Join did nothing at all, which is the one outcome a
      // control must never have (WN-089).
      // **The appointment travels with the ticket** (`WN-209`). The join token says
      // nothing about which appointment it belongs to, and signing needs it: the server
      // holds the signing status and the document's file id on the appointment, not on
      // the session room.
      context.push(
        AppRoutes.sessionLive,
        extra: (ticket: ticket, appointmentId: id, withCamera: withCamera),
      );
    } on Object catch (error) {
      // **Say what went wrong** (`WN-193`). This used to discard the error and report
      // "joining a session from the app isn't finished yet" — so an unreachable backend
      // told the user the feature did not exist, which is both false and unactionable.
      // `WN-110` was five catch blocks doing exactly this one route along.
      if (mounted) {
        setState(() {
          _available = false;
          _joinFailure = FailureCopy.of(l10n, FailureMapper.map(error)).body;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SessionLobbyScreen(
      readiness: _readiness,
      scheduledAt: widget.scheduledAt ?? DateTime.now(),
      isAvailable: _available,
      // **Only when the gate is what closed it.** `_available` also goes false when the
      // join call itself fails with INT-04 unwired, and that is a different sentence.
      gate: _decision?.gate.isAdmitted == false ? _decision?.gate : null,
      gateDetail: _decision?.gate.isAdmitted == false
          ? _decision?.detail
          : _joinFailure,
      onJoin: _join,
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
      onOpenSettings: () => ref.read(mediaDeviceProbeProvider).openSettings(),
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
      onGetHelp: () => SupportScope.openFrom(context, surface: 'lobby_control'),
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
                  _endedDocumentFetchState == _EndedDocumentFetchState.failed &&
                      _endedDocumentFetchFailure!.recovery !=
                          FailureRecovery.contactSupport
                  ? _retryEndedDocumentFetch
                  : null,
            ),
    ),
  );
}
