import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/enp/data/enp_ien_links.dart';
import 'package:mobile/features/enp/data/enp_ien_seal.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/appointment_cancel_sheet.dart';
import 'package:mobile/features/session/data/lobby_attestation_client.dart';
import 'package:mobile/features/session/data/session_meeting_actions.dart';
import 'package:mobile/features/session/presentation/widgets/session_cancel_dialog.dart';
import 'package:mobile/features/session/presentation/widgets/session_more_sections.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:path_provider/path_provider.dart';
import 'dart:io';
import 'dart:async';

import 'package:clock/clock.dart';
import 'package:dio/dio.dart' show DioException;
import 'package:mobile/features/request/domain/notarial_act.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/features/session/data/http_session_runtime.dart';
import 'package:mobile/features/session/data/http_session_end.dart';
import 'package:mobile/features/session/data/ren_meeting_client.dart';
import 'package:mobile/features/session/data/socket_session_events.dart';
import 'package:mobile/features/session/data/device_lobby_probes.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';
import 'package:mobile/features/session/data/enp_session_documents.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/widgets/enp_session_documents_panel.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/domain/screen_share_support.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';
import 'package:mobile/features/session/domain/signing_queue.dart';
import 'package:mobile/features/session/domain/signing_refusal.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/session/presentation/widgets/enb_book_signing_sheet.dart';
import 'package:mobile/features/session/presentation/widgets/session_chat_panel.dart';
import 'package:mobile/features/session/presentation/widgets/session_panels.dart';
import 'package:mobile/features/session/presentation/widgets/session_stage_tiles.dart';
import 'package:mobile/features/session/presentation/widgets/session_document_queue.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';
import 'package:mobile/features/session/presentation/widgets/signing_attestation_sheet.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/documents/data/document_file_reader.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/consultation_share.dart';
import 'package:mobile/features/session/presentation/widgets/consultation_share_controller.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_route.dart'
    show documentPickerProvider;
import 'package:mobile/features/session/presentation/widgets/session_live_view.dart';
import 'package:mobile/features/session/data/meeting_extension_client.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:mobile/features/session/presentation/meeting_extension_watch.dart';
import 'package:mobile/features/session/presentation/screens/extension_receipt_route.dart';
import 'package:mobile/features/session/presentation/widgets/session_extension_card.dart';
import 'package:mobile/features/enp/presentation/enp_external_payment_card.dart'
    show ExternalPaymentRejectDialog;
import 'package:mobile/core/navigation/page_transitions.dart';

part 'notarial_session_route.g.dart';

final sessionMediaProbeProvider = Provider<MediaDeviceProbe>(
  (ref) => const DeviceMediaDeviceProbe(),
);

/// Keeps the screen awake for the session (FR-VID-08).
@Riverpod(keepAlive: true)
WakeLock wakeLock(Ref ref) => const DeviceWakeLock();

/// Records the SEC-08 acknowledgement of the recording disclosure.
@Riverpod(keepAlive: true)
RecordingDisclosureRecorder recordingDisclosureRecorder(Ref ref) =>
    const UnavailableRecordingDisclosureRecorder();

/// How often the live screen re-asks the server for its own status while parked in a
/// waiting phase (`session end` fix, following `PAL-20`).
///
/// **A bounded fallback, not a replacement for the socket.** Observed live on 2026-09-23
/// (appointment `f7bf1f3f`): the notary ended the session from the web, the server flipped
/// `appointments.status` and `session_rooms.ended_at`, but the backend does not delete the
/// LiveKit room on end — so `_onRoomChanged` never saw `VideoPhase.disconnected`, the
/// `appointments:updated` socket event evidently never arrived, and the phone sat on
/// "Your notary's connection dropped" indefinitely. Nothing here is stale to show while
/// parked in a waiting phase (`_pollingPhases`) — nobody is present to go stale — which is
/// what keeps this from being the "poll instead of socket" shape `SessionEvents`'s own
/// class doc warns against for a *live* view.
///
/// Injectable so a test can shrink it rather than wait fifteen real seconds.
@Riverpod(keepAlive: true)
Duration sessionStatusPollInterval(Ref ref) => const Duration(seconds: 15);

/// The realtime session channel (WIR-18, INT-05).
///
/// **Socket.IO, not polling.** The gateway's handshake resolves the session with the same
/// `getSession` call the HTTP layer uses, so BEN-1's bearer token authenticates it. When
/// the socket cannot connect the screen says the live view is unavailable rather than
/// falling back to a poll — a stale view in a legal proceeding is worse than an honest
/// disconnected state.
@Riverpod(keepAlive: true)
SocketSessionEvents sessionEvents(Ref ref) {
  final SocketSessionEvents events = SocketSessionEvents(
    // **The same token the HTTP client uses** (`WN-207`).
    //
    // This read the *other* credential store — `SecureStorageService`'s session-token
    // pair — which only `AuthRepository` writes, and nothing constructs that. Every real
    // sign-in, Google included, writes `TokenStore`. So the socket read an empty string,
    // threw
    // `unauthorized` before its first log line, and `_start`'s catch swallowed it: the
    // realtime channel never connected, and said nothing about it.
    //
    // HTTP kept working throughout, because it reads the store that is actually
    // populated. Two sources of truth for one credential, and only one of them true —
    // the same shape as `WN-206`'s two room ids and `WN-196`'s eight keychains.
    readHeaders: () async =>
        (await ref.read(tokenStoreProvider).read())?.authHeaders ??
        const <String, String>{},
  );
  ref.onDispose(events.dispose);
  return events;
}

/// The call itself (INT-04, `WN-192`).
///
/// **`keepAlive` on purpose.** The room outlives a rebuild of the screen; recreating it
/// would drop the notary mid-sentence every time the widget tree changed.
@Riverpod(keepAlive: true)
SessionVideo sessionVideo(Ref ref) {
  final SessionVideo video = LiveKitSessionVideo();
  ref.onDispose(video.disconnect);
  return video;
}

/// Signing (`WN-209`). Reachable because of BEN-1.
@Riverpod(keepAlive: true)
IenSigningClient ienSigningClient(Ref ref) =>
    HttpIenSigningClient(ref.watch(dioProvider));

/// The appointment's signing status and document.
@Riverpod(keepAlive: true)
IenSigningReader ienSigningReader(Ref ref) =>
    HttpIenSigningReader(ref.watch(dioProvider));

/// The notarial book entry (`WN-218`). The second signature the act needs.
@Riverpod(keepAlive: true)
EnbSigningClient enbSigningClient(Ref ref) =>
    HttpEnbSigningClient(ref.watch(dioProvider));

/// The statement a signer acknowledges before signing (`WN-219`). The gate the server
/// enforces on every ordinary notarial appointment.
@Riverpod(keepAlive: true)
IenAttestationClient ienAttestationClient(Ref ref) =>
    HttpIenAttestationClient(ref.watch(dioProvider));

/// The session's server side (WIR-17). Reachable because of BEN-1.
@Riverpod(keepAlive: true)
SessionRuntime sessionRuntime(Ref ref) =>
    HttpSessionRuntime(ref.watch(dioProvider));

/// VID-2's route — the live session (FR-VID-04..10).
///
/// **Hosts consultations too** (CON-9), view-only: [SigningStage.viewOnly] withholds every
/// signing control. The "notarial" in the name is a naming debt, not a defect; a rename
/// would collide with every other session ticket in flight, so it is noted here instead.
class NotarialSessionRoute extends ConsumerStatefulWidget {
  const NotarialSessionRoute({
    super.key,
    this.notaryName,
    this.ticket,
    this.appointmentId,
    this.withCamera = true,
  });

  final String? notaryName;

  /// Whether to publish this device's camera on joining (NFR-OFF-05).
  ///
  /// **False is a choice, not a fault**, and the difference shows on screen: a camera this
  /// session never published still exists, so the control reads "Camera off" and turns
  /// back on. A camera that was tried and failed reads "No camera" and does not, because
  /// retrying a publish that already failed cannot succeed (`VID2-T09`, WN-089).
  final bool withCamera;

  /// Which appointment this session belongs to (`WN-209`).
  ///
  /// The join token does not say, and signing needs it: the signing status and the
  /// document's file id live on the appointment, not on the session room.
  final String? appointmentId;

  /// What the lobby was given for this room (`WN-192`).
  ///
  /// **Passed in rather than fetched here.** `issueJoinToken` refuses for an appointment
  /// whose lobby check it has not seen pass, and that ordering is the whole of FR-VID-03.
  /// A screen that could mint its own token would be a second door into the same room with
  /// none of the checks in front of it.
  final JoinTicket? ticket;

  /// The consultation's status line for whoever is reading it (PAL-86).
  ///
  /// "Your lawyer goes through your documents with you" is the client's sentence; on the
  /// lawyer's phone "your lawyer" is the reader, so the lawyer gets their own.
  static String consultationSigningLine(AppL10n l10n, {required bool isEnp}) =>
      isEnp
      ? l10n.vidSignConsultationViewOnlyLawyer
      : l10n.vidSignConsultationViewOnly;

  /// Whether the lawyer is offered "Session documents & plotting" (PAL-86).
  ///
  /// Never on a consultation: its documents are view-only reference with no plotting
  /// (CON-9, CON-10), and the consultation-documents button stays.
  static bool offersDocumentPlotting({
    required bool isEnp,
    required bool hasAppointment,
    required bool isConsultation,
  }) => isEnp && hasAppointment && !isConsultation;

  @override
  ConsumerState<NotarialSessionRoute> createState() =>
      _NotarialSessionRouteState();
}

/// Where the completion screen's one-time fetch of the sealed PDF stands (`PAL-20`).
enum _NotarizedFetchState { idle, fetching, ready, failed }

class _NotarialSessionRouteState extends ConsumerState<NotarialSessionRoute> {
  NotarialSessionState _state = const NotarialSessionState();
  bool _available = true;
  bool get _isEnp => widget.ticket?.isEnp == true;
  bool _retryingMedia = false;
  String? _mediaStatus;

  late final RenMeetingClient _meeting = ref.read(renMeetingClientProvider);

  /// Frozen countdown while the notary is away (`meetingPausedAt`).
  late DateTime? _meetingPausedAt = widget.ticket?.meetingPausedAt;
  StreamSubscription<MeetingPause>? _pauseFeed;
  StreamSubscription<RemovedDocument>? _documentRemovedFeed;

  /// The resume in flight, awaited before the event room is joined so the gateway does
  /// not replay `meeting-paused` to the notary who has just come back.
  Future<void>? _resuming;

  /// True once the notary ended the session here: there is nothing left to pause.
  bool _endedHere = false;

  VideoPhase _lastVideoPhase = VideoPhase.idle;
  bool _recordingClaimed = false;
  bool _isRecording = false;
  bool _recordingFailed = false;

  /// What runs each time the call connects, a reconnect included.
  void _onConnected() {
    final String? room = widget.ticket?.sessionRoomId;
    if (room == null) return;
    if (_isEnp) _resuming = _resume(room);
    unawaited(_recordIfBooked(room));
  }

  Future<void> _resume(String room) async {
    try {
      final DateTime? endsAt = await _meeting.resume(room);
      if (!mounted) return;
      setState(() {
        _meetingPausedAt = null;
        if (endsAt != null) _meetingEndsAt = endsAt;
      });
    } on Object catch (error) {
      QDiagnostics.debugPrint('[session] could not resume: $error');
    }
  }

  /// Web's `startRecordingAfterConnect`: one start per connection, riding out
  /// `finalizing`, and giving the slot back on a failure so a reconnect tries again.
  Future<void> _recordIfBooked(String room) async {
    final String? id = widget.appointmentId;
    if (id == null || _recordingClaimed) return;
    _recordingClaimed = true;
    try {
      final SessionAppointment appointment = await ref.read(
        sessionAppointmentProvider(id).future,
      );
      if (!mounted) return;
      if (!appointment.shouldAutoRecord) {
        _recordingClaimed = false;
        return;
      }
      for (int attempt = 1; ; attempt++) {
        final RecordingStart result = await _meeting.startRecording(room);
        if (!mounted) return;
        if (result.reason == 'finalizing' && attempt < recordingMaxAttempts) {
          await Future<void>.delayed(recordingRetryDelay);
          if (!mounted) return;
          continue;
        }
        if (result.canTryAgain) _recordingClaimed = false;
        setState(() {
          _isRecording = result.active;
          _recordingFailed = result.canTryAgain;
        });
        return;
      }
    } on Object catch (error) {
      _recordingClaimed = false;
      QDiagnostics.debugPrint('[session] could not start recording: $error');
      if (mounted) setState(() => _recordingFailed = true);
    }
  }

  /// The consent notice for a recorded room, or why there is no recording.
  String? get _recordingNotice => _isRecording
      ? 'This session is being recorded. By staying in it you consent to the '
            'recording.'
      : _recordingFailed
      ? 'Session recording did not start.'
      : null;

  // No-show prompts (web's `appointment-meeting-content.tsx`). The server re-checks the
  // grace time and whether the other party ever joined.
  bool _otherPartySeen = false;
  bool _noShowAsked = false;

  void _checkNoShow(DateTime now) {
    final JoinTicket? ticket = widget.ticket;
    final String? id = widget.appointmentId;
    if (ticket == null || id == null || _noShowAsked || _otherPartySeen) return;
    final DateTime? startedAt = ticket.sessionStartedAt;
    if (startedAt == null || _state.phase == ConnectionPhase.ended) return;
    final SessionAppointment? appointment = ref
        .read(sessionAppointmentProvider(id))
        .value;
    if (appointment == null) return;
    final bool isClient = ticket.participantRole == 'client';
    if (!_isEnp && !isClient) return;
    if (_isEnp &&
        (appointment.sessionMode == SessionMode.hybrid ||
            ticket.uploaderRequesterOnly ||
            _enb.phase == EnbPhase.completed)) {
      return;
    }
    final String? other = _isEnp ? appointment.clientId : appointment.enpId;
    if (other == null) return;
    if (_room.remotes.any((VideoParticipant p) => p.identity == other)) {
      _otherPartySeen = true;
      return;
    }
    final Duration grace = _isEnp
        ? ticket.clientNoShowGrace
        : ticket.enpNoShowGrace;
    if (now.isBefore(startedAt.add(grace)) ||
        _room.phase != VideoPhase.connected) {
      return;
    }
    _noShowAsked = true;
    _noShowMissing = _isEnp;
    unawaited(_promptNoShow(id, clientMissing: _isEnp));
  }

  /// Set once the no-show prompt has been offered, so "Cancel appointment" stays under
  /// More after "Keep waiting", as on web.
  bool? _noShowMissing;

  /// Web's "Cancel session": the client reads the server's preview first; the notary
  /// reads the Qredit policy and gives a reason.
  Future<void> _cancelSession(String id) async {
    final RequestClient requests = ref.read(requestClientProvider);
    try {
      if (_isEnp) {
        final String? reason = await showDialog<String>(
          context: context,
          builder: (_) => const CancelOngoingSessionDialog(),
        );
        if (reason == null) return;
        await requests.cancel(id, reason: reason);
      } else {
        final AppointmentCancellation? chosen =
            await AppointmentCancelSheet.show(
              context,
              appointmentId: id,
              loadPreview: requests.cancelPreview,
            );
        if (chosen == null) return;
        await requests.cancel(
          id,
          reason: chosen.reason,
          reasonCode: chosen.code,
        );
      }
      _endedHere = true;
      if (mounted) context.go(AppRoutes.home);
    } on Object catch (error) {
      if (mounted) _sayServerError(error);
    }
  }

  SessionAppointment? get _appointmentNow => widget.appointmentId == null
      ? null
      : ref.watch(sessionAppointmentProvider(widget.appointmentId!)).value;

  /// The server reads and writes behind More need a joined session to act on.
  String? get _actionsId => widget.ticket == null ? null : widget.appointmentId;

  bool get _extends {
    final SessionAppointment? appointment = _appointmentNow;
    return appointment != null &&
        !appointment.isConsultation &&
        appointment.sessionMode != SessionMode.inPerson &&
        widget.ticket?.participantRole != 'guest';
  }

  Widget _extensionSection(String id, {bool isNotice = false}) =>
      SessionExtensionSection(
        actions: ref.read(sessionMeetingActionsProvider),
        appointmentId: id,
        isHost: _isEnp,
        isNotice: isNotice,
        onAskClient: () =>
            ref.read(meetingExtensionClientProvider).requestBlock(id),
      );

  List<Widget> _moreSections() {
    final String? id = _actionsId;
    final SessionAppointment? appointment = _appointmentNow;
    if (id == null || appointment == null) return const <Widget>[];
    if (widget.ticket?.participantRole == 'guest') return const <Widget>[];
    final SessionMeetingActions actions = ref.read(
      sessionMeetingActionsProvider,
    );
    final bool consultation = appointment.isConsultation;
    final bool done =
        _journey.stage == SigningStage.complete ||
        _enb.phase == EnbPhase.completed;
    return <Widget>[
      if (_extends) _extensionSection(id),
      if (_isEnp && !consultation) _bookSection(id),
      if (!_isEnp)
        SessionPaymentSection(
          actions: actions,
          appointmentId: id,
          isConsultation: consultation,
        ),
      if (!consultation && appointment.shouldAutoRecord)
        SessionRecordingsSection(
          actions: actions,
          appointmentId: id,
          isHost: _isEnp,
          readBytes: (String file) =>
              DocumentFileReader(ref.read(dioProvider)).bytes(file),
        ),
      if (_noShowMissing case final bool clientMissing when !_otherPartySeen)
        QButton.destructive(
          key: const Key('session-cancel-no-show'),
          label: 'Cancel appointment',
          onPressed: () => _promptNoShow(id, clientMissing: clientMissing),
        ),
      if (!consultation && !done)
        Padding(
          padding: const EdgeInsets.only(top: AppSpacing.md),
          child: QButton.destructive(
            key: const Key('session-cancel'),
            label: 'Cancel session',
            onPressed: () => _cancelSession(id),
          ),
        ),
    ];
  }

  Widget _bookSection(String id) => SessionBookSection(
    load: () async {
      final EnpBookStatus status = await ref
          .read(enpIenSealClientProvider)
          .bookStatus(id);
      return (
        phase: status.phase.name,
        canStart: status.canStart,
        signed: status.signedCount,
        assigned: status.assignedCount,
      );
    },
    statement: () async {
      final String? viewer = ref.read(currentUserProvider)?.id;
      if (viewer == null) return null;
      final LobbyAcknowledgment? found = await ref
          .read(lobbyAttestationClientProvider)
          .load(id, role: 'enp', viewerId: viewer);
      return found?.text;
    },
    start: () async {
      final String? viewer = ref.read(currentUserProvider)?.id;
      if (viewer == null) return;
      await ref
          .read(lobbyAttestationClientProvider)
          .record(id, role: 'enp', viewerId: viewer);
      await ref.read(enpIenSealClientProvider).startBook(id);
      await _refreshSigning();
    },
    signLink: ienBookSignUrl(origin: ienLinkOrigin(null), appointmentId: id),
  );

  Future<void> _promptNoShow(String id, {required bool clientMissing}) async {
    final bool cancel = await QConfirmationDialog.show(
      context,
      title: clientMissing
          ? 'The client has not joined'
          : 'The notary has not joined',
      consequence: clientMissing
          ? 'Cancelling records a client no-show and ends this appointment. '
                'This cannot be undone.'
          : 'Cancelling records a notary no-show and ends this appointment. '
                'This cannot be undone.',
      confirmLabel: 'Cancel appointment',
      cancelLabel: 'Keep waiting',
    );
    if (!cancel || !mounted) return;
    try {
      await _meeting.cancelNoShow(id, clientMissing: clientMissing);
      _endedHere = true;
      if (mounted) context.go(AppRoutes.home);
    } on Object catch (error) {
      if (mounted) _sayServerError(error);
    }
  }

  void _sayServerError(Object error) {
    final Object? body = error is DioException ? error.response?.data : null;
    final Object? message = body is Map ? body['message'] : null;
    ScaffoldMessenger.maybeOf(context)?.showSnackBar(
      SnackBar(
        content: Text(
          message is String && message.isNotEmpty
              ? message
              : FailureCopy.of(context.l10n, FailureMapper.map(error)).body,
        ),
      ),
    );
  }

  String? _coverKey;

  /// The notary covers an unpaid block; the server requires their reason.
  Future<void> _coverExtension() async {
    final String? id = widget.appointmentId;
    if (id == null) return;
    final String? reason = await showDialog<String>(
      context: context,
      builder: (_) => const CoverExtensionDialog(),
    );
    if (reason == null || !mounted) return;
    _coverKey ??= 'enp-cover-${clock.now().microsecondsSinceEpoch}';
    try {
      final DateTime? endsAt = await _meeting.coverExtension(
        id,
        reason: reason,
        idempotencyKey: _coverKey!,
      );
      _coverKey = null;
      if (!mounted) return;
      if (endsAt != null) setState(() => _meetingEndsAt = endsAt);
      await _extensionWatch?.refresh();
    } on Object catch (error) {
      if (mounted) _sayServerError(error);
    }
  }

  /// A removed document must not stay listed, selected or open for signing.
  Future<void> _onDocumentRemoved(String fileObjectId) async {
    unawaited(_share?.refresh());
    _documentsRevision.value++;
    setState(() {
      _documents = <SigningDocument>[
        for (final SigningDocument d in _documents)
          if (d.fileObjectId != fileObjectId) d,
      ];
      _rosters.remove(fileObjectId);
      _attestations.remove(fileObjectId);
      if (_documentFileId == fileObjectId) {
        _documentFileId = null;
        _roster = null;
        _attestation = const SignerAttestation.notRequired();
        _attestationOpen = false;
        _signingOpen = false;
      }
    });
    await _readSigning();
  }

  Future<void> _manageDocuments() async {
    final id = widget.appointmentId;
    if (!_isEnp || id == null) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => EnpSessionDocumentsPanel(
        api: EnpSessionDocuments(ref.read(dioProvider)),
        meetingId: id,
        // The ENP's choice, held against the queue's own preference (MUL-10).
        onSelectDocument: (doc) => _selectDocument(doc, chosenByEnp: true),
        // One store of per-document signer state: the panel reads and draws the same
        // rosters the queue does, so it never has to be thrown away to keep them agreeing.
        rosterOf: (doc) => _rosters[doc],
        readRoster: _readRosterForPanel,
        // The client's shared document arrives while this is open (CON-10).
        refresh: _documentsRevision,
      ),
    );
    if (mounted) await _refreshSigning(awaitProviderSync: true);
  }

  /// Re-reads one document's roster into the session's store, for the ENP's panel.
  ///
  /// Reconciled with the signing provider, as the panel always read it: the ENP opens it to
  /// see where preparation and signing stand, and a cached answer there is the stale one.
  Future<void> _readRosterForPanel(String doc) async {
    final String? id = widget.appointmentId;
    if (id == null) return;
    final MeetingDocumentSigners roster = await ref
        .read(ienSigningClientProvider)
        .signers(meetingId: id, documentId: doc, awaitProviderSync: true);
    if (!mounted) return;
    setState(() {
      _rosters[doc] = roster;
      if (_documentFileId == doc) _roster = roster;
    });
  }

  Future<void> _retryMedia() async {
    if (_retryingMedia) return;
    setState(() {
      _retryingMedia = true;
      _mediaStatus = null;
    });
    try {
      final probe = ref.read(sessionMediaProbeProvider);
      if (!_room.hasCamera) {
        final result = await probe.camera();
        if (!mounted) return;
        if (result.state == CheckState.passed) {
          await _videoRoom.setCamera(on: true);
        }
      }
      if (!_room.hasMicrophone) {
        final result = await probe.microphone();
        if (!mounted) return;
        if (result.state == CheckState.passed) {
          await _videoRoom.setMicrophone(on: true);
        }
      }
      if (mounted &&
          (!_videoRoom.state.hasCamera || !_videoRoom.state.hasMicrophone)) {
        setState(() => _mediaStatus = context.l10n.vidMediaRetryFailed);
      }
    } on Object {
      if (mounted) {
        setState(() => _mediaStatus = context.l10n.vidMediaRetryFailed);
      }
    } finally {
      if (mounted) setState(() => _retryingMedia = false);
    }
  }

  /// The three things `dispose` must release, captured while the widget is still mounted.
  ///
  /// **`ref` is unsafe in `dispose`** — Riverpod asserts on it, because a `Ref` is backed by
  /// a `BuildContext` that is already deactivated by then. `dispose` here read three
  /// providers and threw on all of them, so the wake lock stayed held, the socket stayed
  /// open and — once this screen had a real call — **the camera kept publishing after the
  /// user left a notarial session** (`WN-192`, SEC-03). It surfaced only when the route
  /// first got a test that unmounts it.
  late final WakeLock _wakeLock = ref.read(wakeLockProvider);
  late final SocketSessionEvents _events = ref.read(sessionEventsProvider);
  late final SessionVideo _videoRoom = ref.read(sessionVideoProvider);
  late final Duration _statusPollInterval = ref.read(
    sessionStatusPollIntervalProvider,
  );

  @override
  void initState() {
    super.initState();
    // Touched here so the `late` fields resolve while the element is alive, rather than
    // on first use — which for two of them would be inside `dispose`.
    _wakeLock;
    _events;
    _videoRoom;
    _statusPollInterval;
    _meeting;
    _initConsultationShare();
    _initExtensionWatch();
    _start();
    unawaited(_loadConsultationDocuments());
  }

  /// A consultation's documents, and the booking client's way of adding one (CON-10).
  ///
  /// Built for every appointment and handed to the screen only on a consultation. The
  /// lawyer gets the same controller with sharing off, so the list they read updates when
  /// the client's document arrives.
  ConsultationShareController? _share;

  /// Bumped when the client shares a document, so an open lawyer panel re-reads its list.
  final ValueNotifier<int> _documentsRevision = ValueNotifier<int>(0);

  StreamSubscription<String>? _documentAddedFeed;

  void _initConsultationShare() {
    final String? id = widget.appointmentId;
    if (id == null) return;
    _share = ConsultationShareController(
      appointmentId: id,
      canShare: !_isEnp,
      client: ConsultationShareClient(ref.read(dioProvider)),
      picker: ref.read(documentPickerProvider),
      loadDocuments: () =>
          ref.read(sessionJoinClientProvider).sessionDocuments(id),
    );
    // **Only the lawyer is told** (`linkPrincipalMeetingDocument` emits to the ENP), and
    // only for this appointment: the socket carries other appointments' events too.
    _documentAddedFeed = _events.documentAdded.listen((String added) {
      if (!mounted || !_isEnp || added != id) return;
      unawaited(_share?.refresh());
      _documentsRevision.value++;
    });
  }

  ConsultationDocumentEntry _consultationEntry(SessionDocument doc) =>
      ConsultationDocumentEntry(
        name: doc.name,
        onOpen: doc.isPdf
            ? () => unawaited(_openConsultationDocument(doc))
            : null,
      );

  /// Stops listening to the room when the screen goes.
  StreamSubscription<VideoRoomState>? _video;

  /// Advances the session clock (`QA-SESS-2` F3).
  ///
  /// **The header has always drawn an elapsed time and nothing ever moved it**, so a
  /// twenty-minute notarial act read `00:00:00` throughout and VoiceOver announced it as
  /// "in session for 0 seconds". Confirmed on a live run: still zero at three minutes,
  /// still zero at fourteen.
  Timer? _clock;

  /// Re-asks the server on a bounded interval while parked in a waiting phase
  /// (`session end` fix, following `PAL-20`). Null whenever the phase is not one of
  /// [_pollingPhases] — see [_syncStatusPoll], which is the only place that starts or
  /// stops it.
  Timer? _statusPoll;

  /// Guards against two overlapping reads: a slow response must not be raced by the next
  /// tick starting a second one before the first has answered.
  bool _statusPollBusy = false;

  /// The phases where nothing the video room or the socket says will change on its own.
  ///
  /// Nobody is present in any of these — the notary has not spoken, or this device is
  /// mid-reconnect to its own network — so there is no live view to go stale by asking.
  /// That is what keeps this apart from the "poll instead of socket" shape
  /// `SessionEvents`'s own class doc warns against: this never runs while
  /// [ConnectionPhase.connected].
  static const Set<ConnectionPhase> _pollingPhases = <ConnectionPhase>{
    ConnectionPhase.waitingForNotary,
    ConnectionPhase.notaryNotJoinedYet,
    ConnectionPhase.reconnectingSelf,
  };

  /// Starts or stops [_statusPoll] to match the current phase.
  ///
  /// **Called after every `setState` that can change `_state.phase`**, the same pattern
  /// [_maybePrefetchNotarizedDocument] already uses and for the same reason: a phase
  /// change can arrive from three places (`_onRoomChanged`, `_readState`'s own
  /// `isOver` branch, and — once it lands — this timer's own tick), and each has to leave
  /// the timer in the state that matches where it left `_state.phase`.
  void _syncStatusPoll() {
    final bool shouldPoll = _pollingPhases.contains(_state.phase);
    if (shouldPoll) {
      _statusPoll ??= Timer.periodic(
        _statusPollInterval,
        (Timer _) => unawaited(_pollSessionStatus()),
      );
    } else {
      _statusPoll?.cancel();
      _statusPoll = null;
    }
  }

  /// One tick of [_statusPoll] — the same [_readState] the `sessionEnded` socket event
  /// and the `dropped` room phase already trigger, so a missed notification reaches the
  /// identical path rather than a second one that could disagree with it.
  Future<void> _pollSessionStatus() async {
    if (_statusPollBusy) return;
    _statusPollBusy = true;
    try {
      await _readState();
    } finally {
      _statusPollBusy = false;
    }
  }

  /// When this device actually got into the room.
  ///
  /// **The elapsed time is derived from this, never accumulated by the ticker.** A timer
  /// that adds a second per tick drifts, stops counting when the app is backgrounded, and
  /// would under-report the length of a legal proceeding — the one direction this number
  /// must not be wrong in. Subtracting two wall-clock readings survives all three.
  DateTime? _joinedAt;

  /// Starts the clock the first time the call is genuinely up, and never restarts it.
  ///
  /// A reconnect is not a new session: the act has been running throughout, and resetting
  /// here would shorten the recorded duration every time the network hiccuped.
  void _startClock() {
    if (_joinedAt != null) return;
    _joinedAt = clock.now();
    _clock = Timer.periodic(const Duration(seconds: 1), (Timer _) {
      final DateTime? start = _joinedAt;
      if (!mounted || start == null) return;
      final DateTime now = clock.now();
      final Duration? left = _timeLeftAt(now);
      setState(
        () => _state = _state.copyWith(
          elapsed: now.difference(start),
          timeLeft: left,
        ),
      );
      _extensionWatch?.onTick(left);
      _checkNoShow(now);
      if (_isEnp &&
          (_extensionWatch?.takeNotaryPrompt(_meetingEndsAt, left) ?? false)) {
        unawaited(_askForAnotherBlock());
      }
    });
  }

  /// The REN block's booked end (FLOW-4): the join ticket's, then each block the notary
  /// adds (`session:meeting-time-block`). Null for a session with no booked end.
  late DateTime? _meetingEndsAt = widget.ticket?.meetingEndsAt;

  StreamSubscription<MeetingTimeBlock>? _timeBlockFeed;

  /// The paid 30-minute extension (FLOW-4). Null without an appointment to pay against.
  MeetingExtensionWatch? _extensionWatch;

  void _initExtensionWatch() {
    final String? id = widget.appointmentId;
    if (id == null) return;
    _extensionWatch = MeetingExtensionWatch(
      client: ref.read(meetingExtensionClientProvider),
      appointmentId: id,
    )..addListener(_onExtensionChanged);
  }

  void _onExtensionChanged() {
    if (mounted) setState(() {});
  }

  /// One extension write, its failure said in the room rather than dropped.
  Future<void> _extensionWrite(
    Future<Object?> Function(MeetingExtensionClient client) write,
  ) async {
    try {
      await _extensionWatch?.run(write);
    } on Object catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
        SnackBar(
          content: Text(
            FailureCopy.of(context.l10n, FailureMapper.map(error)).body,
          ),
        ),
      );
    }
  }

  /// Web's "Add another 30 minutes?" at zero, once per block (FLOW-4, Miguel's call:
  /// asked automatically, as web does).
  Future<void> _askForAnotherBlock() async {
    final String? id = widget.appointmentId;
    if (id == null || !mounted) return;
    final AppL10n l10n = context.l10n;
    final bool add = await QConfirmationDialog.show(
      context,
      title: l10n.vidExtPromptTitle,
      consequence: l10n.vidExtPromptBody(MeetingExtension.blockFeePhp),
      confirmLabel: l10n.vidExtPromptAdd,
      cancelLabel: l10n.vidExtPromptNotNow,
      isDestructive: false,
    );
    if (!add || !mounted) return;
    await _extensionWrite(
      (MeetingExtensionClient client) => client.requestBlock(id),
    );
  }

  /// The "Add 30 minutes" card for the dock, or null when nothing is owed.
  Widget? _extensionCard() {
    final MeetingExtensionWatch? watch = _extensionWatch;
    final MeetingExtension? extension = watch?.current;
    final String? id = widget.appointmentId;
    if (watch == null || extension == null || id == null || !extension.owed) {
      return null;
    }
    return SessionExtensionCard(
      extension: extension,
      isNotary: _isEnp,
      busy: watch.busy,
      onPayOnline: () => unawaited(
        _extensionWrite((MeetingExtensionClient client) async {
          final MeetingExtension answer = await client.startOnline(id);
          if (answer.checkoutUrl case final String url) {
            // The gateway's page, outside the app: the call stays up behind it.
            await launchUrl(
              Uri.parse(url),
              mode: LaunchMode.externalApplication,
            );
          }
          return answer;
        }),
      ),
      onPayDirect: () => unawaited(
        _extensionWrite(
          (MeetingExtensionClient client) => client.startDirect(id),
        ),
      ),
      onPayCash: () => unawaited(
        _extensionWrite((MeetingExtensionClient client) => client.payCash(id)),
      ),
      onCashReceived: () => unawaited(
        _extensionWrite(
          (MeetingExtensionClient client) => client.confirmCashReceived(id),
        ),
      ),
      onConfirmReceipt: () => unawaited(
        _extensionWrite(
          (MeetingExtensionClient client) => client.confirmDirect(id),
        ),
      ),
      onRejectReceipt: () => unawaited(_rejectExtensionReceipt(id)),
      onSendReceipt: () => unawaited(_sendExtensionReceipt(id, extension)),
      onCoverMyself: () => unawaited(_coverExtension()),
    );
  }

  /// The receipt form, over the room so the call stays up underneath.
  Future<void> _sendExtensionReceipt(
    String id,
    MeetingExtension extension,
  ) async {
    await Navigator.of(context).push<void>(
      QPage.imperative<void>(
        builder: (BuildContext routeContext) => ExtensionReceiptRoute(
          appointmentId: id,
          extension: extension,
          onDone: (bool _) => Navigator.of(routeContext).pop(),
        ),
      ),
    );
    await _extensionWatch?.refresh();
  }

  Future<void> _rejectExtensionReceipt(String id) async {
    final String? reason = await showDialog<String>(
      context: context,
      builder: (_) => const ExternalPaymentRejectDialog(),
    );
    if (reason == null || !mounted) return;
    await _extensionWrite(
      (MeetingExtensionClient client) => client.rejectDirect(id, reason),
    );
  }

  /// Derived from the server's end time on every tick, never counted down by the ticker,
  /// for the same reason as [_joinedAt]: a backgrounded app would otherwise come back
  /// showing time it does not have.
  Duration? _timeLeftAt(DateTime now) {
    final DateTime? endsAt = _meetingEndsAt;
    if (endsAt == null) return null;
    final Duration left = endsAt.difference(_meetingPausedAt ?? now);
    return left.isNegative ? Duration.zero : left;
  }

  Future<void> _start() async {
    // **Started, not awaited** (`WN-192`). Released in `dispose`, so the pairing still
    // survives every path out of this screen. Awaiting it put a comfort in front of the
    // point: a platform whose wake-lock call never returns held `_start` open and the room
    // was never joined at all. A screen that dims is a nuisance; an appointment that
    // cannot be entered is a lost appointment, and FR-VID-08 is not a precondition of
    // FR-VID-04.
    unawaited(_acquireWakeLock());

    // The call is joined before the server is asked anything, because it is the thing the
    // user came for and every other read here is commentary on it.
    await _joinRoom();

    // **The server's id, not LiveKit's** (`WN-206`). Everything below this line talks to
    // the backend, which wants the session room's uuid. The ticket carries both; a
    // separate `roomName` field used to sit here too and was passed to all of these,
    // which is how one wrong string broke four features at once. It is gone: the LiveKit
    // name is read from the ticket, at the one place that opens the call.
    final String? room = widget.ticket?.sessionRoomId;
    if (room == null) return;

    // WIR-17 — the server's own view, read **once** on entry. Deliberately not polled: a
    // poll would show a notary who left two minutes ago, which in a legal proceeding is
    // worse than showing nothing. Live changes are WIR-18's.
    await _readState();

    // What the notary is waiting for, and which document. Read once on entry; the notary
    // starting signing later arrives as a state change rather than a poll.
    await _readSigning();

    // History first, so a client who joins late reads what was said before they arrived.
    await _loadMessages(room);
    // **Subscribed before connecting**, or a message that lands during the handshake is
    // delivered to nobody (`WN-205`).
    // **Signing changes arrive, rather than being discovered** (`WN-218`). Before this the
    // screen read the roster once on entry and never again, so a signer waiting on two
    // others watched a view that could not change — and a turn that arrived was visible
    // only to whoever thought to try the button. The event carries no detail on purpose;
    // it is a nudge to re-read the answers the server owns.
    _timeBlockFeed = _events.meetingTimeBlocks.listen((MeetingTimeBlock block) {
      if (!mounted ||
          !block.isFor(
            appointmentId: widget.appointmentId,
            sessionRoomId: room,
          )) {
        return;
      }
      setState(() {
        _meetingEndsAt = block.meetingEndsAt;
        _state = _state.copyWith(timeLeft: _timeLeftAt(clock.now()));
      });
      // A new block started (the ₱50 was paid or confirmed): the card should go.
      unawaited(_extensionWatch?.refresh());
    });
    _signingFeed = _events.events.listen((SessionEvent event) {
      if (!mounted) return;
      switch (event) {
        case SessionEvent.signingChanged:
          unawaited(_refreshSigning());
        // **The notary ending the session reaches the phone** (`QA-SESS-2` F4). This
        // listener used to return on anything that was not `signingChanged`, so every
        // connection event the gateway published was dropped on the floor — including
        // this one. The visible cost: a notary who ends the act from the web leaves the
        // client sitting on a live-looking screen until something else happens to
        // disturb it, which in a session whose LiveKit room is not deleted is never.
        //
        // The event is a nudge, not an answer: `_readState` asks the server whether the
        // session is genuinely over, exactly as the `dropped` path already does. A
        // socket message is not authority to tell someone their notarisation finished.
        case SessionEvent.sessionEnded:
          unawaited(_readState());
        // The notary's presence is already drawn from the room's own participant list,
        // which is the stronger signal — it reflects the media path the user is actually
        // watching. These arrive earlier than the room notices, so they are worth a
        // re-read, but they are deliberately not allowed to set the phase themselves.
        case SessionEvent.notaryJoined:
        case SessionEvent.notaryDropped:
        case SessionEvent.selfDropped:
        case SessionEvent.reconnected:
          unawaited(_readState());
        case SessionEvent.recordingStarted:
          setState(() {
            _isRecording = true;
            _recordingFailed = false;
          });
        case SessionEvent.recordingStopped:
          setState(() => _isRecording = false);
      }
    });
    _pauseFeed = _events.meetingPauses.listen((MeetingPause pause) {
      // The notary's own screen never freezes: being here is what resumes it.
      if (!mounted || _isEnp) return;
      setState(() {
        _meetingPausedAt = pause.pausedAt;
        _meetingEndsAt = pause.endsAt ?? _meetingEndsAt;
        _state = _state.copyWith(timeLeft: _timeLeftAt(clock.now()));
      });
    });
    _documentRemovedFeed = _events.documentRemoved.listen((
      RemovedDocument removed,
    ) {
      if (!mounted || removed.appointmentId != widget.appointmentId) return;
      unawaited(_onDocumentRemoved(removed.fileObjectId));
    });
    _chatFeed = _events.chat.listen((SessionMessage message) {
      if (!mounted) return;
      setState(() {
        // Guarded by id: the socket echo and the send's own response are the same
        // message, and a legal record must not show it twice.
        if (_messages.any((SessionMessage m) => m.id == message.id)) return;
        _messages = <SessionMessage>[..._messages, message];
        if (!_chatOpen) _unread++;
      });
    });

    await _resuming;
    if (!mounted) return;
    try {
      await _events.connect(room);
    } on Object {
      // **The live-status socket is not the call** (`WN-200`). This declared the whole
      // session unavailable whenever INT-05's socket failed — so a user whose room had
      // connected a moment earlier was shown "We couldn't start this session" over a
      // working meeting, and left it. The same one-subsystem-takes-down-everything shape
      // as the camera in `WN-193`.
      //
      // The socket carries live status changes; losing it means the screen will not learn
      // that the notary ended the session until `_readState` runs again. That is a
      // degradation, not a failure, and it is not worth throwing away a live call for.
      if (mounted && _room.phase != VideoPhase.connected) {
        setState(() => _available = false);
      }
    }
  }

  Future<void> _acquireWakeLock() async {
    try {
      await _wakeLock.acquire();
    } on Object {
      // Nothing to tell the user, and nothing to stop.
    }
  }

  /// Connects to the room and follows it (`WN-192`).
  ///
  /// **This is what "nothing happens" was.** The lobby minted a token, `_join` awaited it,
  /// and no code anywhere opened a room or navigated to this screen: `livekit_client` was
  /// not a dependency, and nothing in `lib/` pushed `AppRoutes.sessionLive`. Every part of
  /// the call existed except the call.
  Future<void> _joinRoom() async {
    final JoinTicket? ticket = widget.ticket;
    if (ticket == null) {
      // Arrived without a ticket — a deep link, or a restored route. The screen says the
      // session is unavailable and offers the lobby, which is where a ticket comes from.
      if (mounted) setState(() => _available = false);
      return;
    }

    _video = _videoRoom.changes.listen(_onRoomChanged);
    await _videoRoom.connect(ticket, publishCamera: widget.withCamera);
    if (mounted) _onRoomChanged(_videoRoom.state);
  }

  /// Maps the room's phase onto the one VID-2's screen already draws.
  ///
  /// **`failed` is not `ended`.** A session that could not be joined has not concluded, and
  /// telling a user their notarisation is over when the network dropped would send them
  /// away from an appointment that is still waiting for them (FR-VID-04).
  void _onRoomChanged(VideoRoomState room) {
    if (!mounted) return;
    final ConnectionPhase before = _state.phase;
    setState(() {
      _available = room.phase != VideoPhase.failed;
      _state = _state.copyWith(
        // **Ended is final** (PAL-83). The server's end and the other party leaving the
        // call arrive separately: the socket says "ended", then the room empties and,
        // read alone, an empty room is "their connection dropped". Recorded on a release
        // build, the client went ended, back to the call for 0.2 s, then ended again;
        // before the "checking" line it said "connection dropped" until the next poll.
        phase: _state.phase == ConnectionPhase.ended
            ? ConnectionPhase.ended
            : switch (room.phase) {
                VideoPhase.reconnecting => ConnectionPhase.reconnectingSelf,
                VideoPhase.disconnected => ConnectionPhase.ended,
                // **Thrown out is not finished** (`WN-230`). The kicked phase draws the
                // reconnect-failed screen — "your appointment hasn't been lost", with Rejoin —
                // and the server is asked underneath (`_readState`, below) so a session that
                // genuinely ended still says so on its authority rather than the socket's.
                VideoPhase.dropped => ConnectionPhase.reconnectFailed,
                // **Two different empty rooms** (`WN-202`). Nobody has ever been here — the
                // notary has not joined — or someone was and is gone. The old mapping sent both
                // to `waitingForNotary`, whose copy reads "Your notary's connection dropped", so
                // a user whose notary simply had not arrived was told about an incident that
                // never happened. The comment here claimed that was "exactly what it says". It
                // was not; I had not read the string.
                VideoPhase.connected
                    when !_isEnp &&
                        room.remotes.isEmpty &&
                        !room.hasSeenAnyone =>
                  ConnectionPhase.notaryNotJoinedYet,
                VideoPhase.connected when !_isEnp && room.remotes.isEmpty =>
                  ConnectionPhase.waitingForNotary,
                VideoPhase.connected => ConnectionPhase.connected,
                VideoPhase.idle ||
                VideoPhase.connecting ||
                VideoPhase.failed => _state.phase,
              },
        isMicrophoneOn: room.isMicrophoneOn,
        isCameraOn: room.isCameraOn,
        isSpeakerOn: room.isSpeakerOn,
        // Straight through from the SDK that is doing the retrying (`QA-SESS-2` F1). The
        // screen used to read a field with no writer, so the overlay promised an attempt
        // count and drew "Attempt 0 of 3" for the whole reconnect.
        reconnectAttempt: room.reconnectAttempt,
        reconnectAttemptLimit: room.reconnectAttemptLimit,
        // VID-2 AC3's trigger, measured at last (`QA-SESS-2` F2).
        isConnectionWeak: room.isConnectionWeak,
        // Read back from the room, never from the tap (`WN-229`): the system consent
        // dialog decides, and a control drawn as "Stop sharing" over a share the user
        // declined would be the app claiming their screen is exposed when it is not.
        isSharingScreen: room.isSharingScreen,
      );
      _room = room;
      // Sharing stopped: forget the swap, so the next shared screen is shown rather than
      // silently suppressed by a preference the user set minutes ago.
      if (room.sharingScreen == null) _preferCamera = false;
    });
    // The clock starts when the call does, not when the screen was pushed: the lobby, the
    // token mint and the handshake are not part of the act.
    if (room.phase == VideoPhase.connected) _startClock();
    final VideoPhase previousVideo = _lastVideoPhase;
    _lastVideoPhase = room.phase;
    if (room.phase == VideoPhase.connected &&
        previousVideo != VideoPhase.connected) {
      _onConnected();
    }
    // A drop is the one reading the socket cannot settle by itself: the room refused us,
    // but only the server knows whether the session is over. Asked once here — if it
    // answers `completed`, `_readState` flips the screen to ended on its authority.
    if (room.phase == VideoPhase.dropped) unawaited(_readState());
    // PAL-83: the other party leaving and the other party ending the session are the same
    // empty room. Ask the server once, now, and say "checking" until it answers, rather
    // than "their connection dropped" for up to a poll interval on a session that is over.
    if (_state.phase == ConnectionPhase.waitingForNotary &&
        before != ConnectionPhase.waitingForNotary) {
      unawaited(_checkWhetherEnded());
    } else if (_state.phase != ConnectionPhase.waitingForNotary &&
        _state.isCheckingEnd) {
      setState(() => _state = _state.copyWith(isCheckingEnd: false));
    }
    // `VideoPhase.disconnected` maps straight to `ConnectionPhase.ended` above, with no
    // server round trip in between — so the completion prefetch has to be triggered from
    // here too, not only from `_readState`'s own callers (`PAL-20`).
    _readOutcomeAtEnd();
    _maybePrefetchNotarizedDocument();
    // The phase this render just landed on decides whether the fallback poll should be
    // running (`session end` fix). Checked on every room change, not only the ones that
    // enter a waiting phase, because leaving one — reconnected, or thrown out — has to
    // stop it just as reliably.
    _syncStatusPoll();
  }

  VideoRoomState _room = const VideoRoomState();

  /// The session's messages, oldest first (`WN-205`).
  List<SessionMessage> _messages = const <SessionMessage>[];
  StreamSubscription<SessionMessage>? _chatFeed;

  /// Live signing changes (`WN-218`).
  StreamSubscription<SessionEvent>? _signingFeed;
  bool _chatOpen = false;
  bool _sending = false;
  bool _sendFailed = false;

  /// Messages that arrived while the panel was closed.
  int _unread = 0;

  /// Signing (`WN-211`, `WN-218`).
  ///
  /// [_documentFileId] is the document **being signed now**, which in a session carrying
  /// several is a selection rather than a fact (`WN-294`).
  String? _documentFileId;

  /// Where the signer stood on [_documentFileId] at the last sync, null right after it
  /// was selected (MUL-9). The selection leaves a document on the *change* into signed,
  /// so a signer who goes back to look at a signed document keeps it.
  SigningStage? _selectedStageAtLastSync;

  /// Every document booked on this appointment, oldest first (`WN-294`).
  List<SigningDocument> _documents = const <SigningDocument>[];

  /// One roster and one statement per document, keyed on the file id.
  ///
  /// **Held per document rather than for the selected one.** The queue has to know where
  /// the signer stands on *all* of them to decide which to offer, and re-reading the lot
  /// on every selection would spend two requests per tap on answers already in hand.
  final Map<String, MeetingDocumentSigners> _rosters =
      <String, MeetingDocumentSigners>{};
  final Map<String, SignerAttestation> _attestations =
      <String, SignerAttestation>{};

  /// The refresh in flight, and what has been asked of the next one (`MUL-8`).
  ///
  /// **One refresh at a time.** The server sends several signing events for one signature,
  /// and each used to start its own pass over every document, two requests apiece. Events
  /// that land during a pass now collapse into one more pass after it, which still runs,
  /// so a change is never missed; a provider sync asked for meanwhile rides on that pass.
  Future<void>? _refreshing;
  bool _refreshWanted = false;
  bool _refreshWantsSync = false;
  Uri? _signPage;
  String? _signRefusal;
  bool _signingOpen = false;
  bool _signingBusy = false;

  /// This signer's address, held for as long as the screen is (`WN-218`).
  ///
  /// **In memory, and nowhere else.** `Session` deliberately stores tokens and an expiry
  /// and no address, and that is about *persistence* — an address written to the keychain
  /// outlives the reason it was read. This is read once from the profile and used twice:
  /// `initiate-signing` validates it against the account, and the roster is keyed on it.
  /// Re-reading the profile on every roster refresh would be a request per signature
  /// against a value that cannot change mid-session.
  String? _email;

  /// The server's answer about the document: who signs, in what order, how far it has got.
  /// Null until read — which is not the same as empty, and [SigningJourney] distinguishes
  /// them.
  MeetingDocumentSigners? _roster;

  /// The server's answer about the notarial book entry.
  EnbSigningStatus _enb = const EnbSigningStatus.notStarted();

  /// The statement this signer owes before signing (`WN-219`).
  SignerAttestation _attestation = const SignerAttestation.notRequired();
  bool _attestationOpen = false;
  bool _attestationBusy = false;
  String? _attestationFailure;

  /// The book-entry sheet, and what it is doing.
  bool _bookOpen = false;
  bool _bookBusy = false;
  String? _bookFailure;

  /// One line about where signing stands, and whether it is bad news.
  ///
  /// Held rather than derived because two of its states are about something that just
  /// *happened* — a signature recorded, a signing page closed with nothing recorded — and
  /// neither is visible in any server answer a moment later.
  String? _signingNotice;
  bool _signingNoticeIsError = false;

  /// The documents whose sealed PDF is already saved on this phone.
  final Set<String> _downloadedDocs = <String>{};

  /// The selected document's two flags, as the live view and a one-document session
  /// read them.
  bool get _documentDownloaded => _downloadedDocs.contains(_documentFileId);

  /// True between the signing page closing and the server confirming.
  bool _reconciling = false;

  /// True when the user has chosen the camera over a shared screen (`WN-204`).
  ///
  /// **Reset whenever sharing stops**, so a screen that starts again after the user swapped
  /// away still takes the stage. The default is the document, every time it appears: that
  /// is the thing they are being asked to sign.
  bool _preferCamera = false;

  /// The completion screen's one-time fetch of the sealed PDF (`PAL-20`).
  ///
  /// **A roster saying `notarizedPdfReady` is not a phone holding the bytes.** The server
  /// still refuses the fetch to a client after the session ends unless session fees are
  /// settled (`WN-232`), so the completion screen has three real states beyond "the act is
  /// done": still asking, has it, or was refused — and this is which.
  ///
  /// **Per document** (MUL-6): a session carrying several can have one sealed and one
  /// still sealing, or one fetched and one refused, and neither may hide the other.
  final Map<String, _NotarizedFetchState> _sealFetch =
      <String, _NotarizedFetchState>{};

  /// Why a document's fetch failed, when it did. Read for its copy (`FailureCopy.of`) and
  /// its [FailureRecovery] (whether a retry is worth offering).
  final Map<String, QFailure> _sealFailure = <String, QFailure>{};

  /// Each sealed PDF, once fetched and written — cached so View and Download never ask
  /// the server twice for the same bytes (`PAL-20`).
  final Map<String, File> _sealedFiles = <String, File>{};

  _NotarizedFetchState _sealStateOf(String? doc) => doc == null
      ? _NotarizedFetchState.idle
      : (_sealFetch[doc] ?? _NotarizedFetchState.idle);

  /// The selected document's fetch, as a one-document session reads it.
  _NotarizedFetchState get _notarizedFetchState =>
      _sealStateOf(_documentFileId);
  QFailure? get _notarizedFetchFailure => _sealFailure[_documentFileId];

  /// The immediate read when the room empties (PAL-83). The checking line stays up only
  /// for this one read: if the server says the session is over, `_readState` moves to
  /// ended; otherwise, or if the read fails, the screen falls back to the dropped notice
  /// and the 15-second poll carries on as before.
  Future<void> _checkWhetherEnded() async {
    setState(() => _state = _state.copyWith(isCheckingEnd: true));
    await _readState();
    if (!mounted || !_state.isCheckingEnd) return;
    setState(() => _state = _state.copyWith(isCheckingEnd: false));
  }

  /// Reflects the server's status, including the notary having ended the session.
  Future<void> _readState() async {
    final String? room = widget.ticket?.sessionRoomId;
    if (room == null) return;
    try {
      final RemoteSessionState remote = await ref
          .read(sessionRuntimeProvider)
          .state(room);
      if (!mounted) return;
      // An ended session is ended for the user too. Leaving the screen live because the
      // socket has not said otherwise is the ambiguity FR-VID-04 exists to remove.
      if (remote.status.isOver) {
        setState(() => _state = _state.copyWith(phase: ConnectionPhase.ended));
        _readOutcomeAtEnd();
        _maybePrefetchNotarizedDocument();
        // Whatever was polling (this read may itself have been one tick of it) has
        // nothing left to watch for once the phase is `ended`.
        _syncStatusPoll();
      }
    } on Object {
      // The status could not be read. The screen keeps what it has rather than declaring
      // an outcome it does not know.
    }
  }

  /// Whether the completion screen would show right now (`PAL-20`).
  ///
  /// The same condition the screen is given: the call is over, and this signer's journey
  /// is complete with the sealed document ready. Kept as one getter so the trigger below
  /// and the screen's own gate can never read it differently.
  bool get _showsCompletion =>
      _state.phase == ConnectionPhase.ended &&
      ((_journey.stage == SigningStage.complete &&
              _journey.notarizedPdfReady) ||
          // MUL-6: in a session of several, any sealed document is a delivery.
          (_documents.length > 1 && _sealedDocumentIds.isNotEmpty));

  /// How the act stood at the end, for the ended panel (FLOW-4).
  ///
  /// **Signed is shown as soon as it is known; anything else waits for the read taken at
  /// the end.** A normal end needs every book entry signed, so a journey still short of
  /// complete at that moment is usually one the last `signingChanged` has not reached
  /// yet. Saying "unfinished" from it would be the same false claim in the other
  /// direction, so until [_readOutcomeAtEnd] returns the panel claims nothing.
  SessionOutcome get _endedOutcome {
    final SessionOutcome outcome = SessionOutcome.of(
      _journey.stage,
      anySealed: _documents.length > 1 && _sealedDocumentIds.isNotEmpty,
    );
    if (outcome == SessionOutcome.signed) return outcome;
    return _outcomeReadAtEnd ? outcome : SessionOutcome.unknown;
  }

  /// Whether the signing read taken when the session ended has returned.
  bool _outcomeReadAtEnd = false;
  bool _outcomeReadStarted = false;

  /// Reads the signing state once, when the session has just ended (FLOW-4). Both ways
  /// into `ended` call it; only the first does anything. The read's own failures are
  /// caught inside [_refreshSigning], which leaves the last answer standing.
  void _readOutcomeAtEnd() {
    if (_state.phase != ConnectionPhase.ended || _outcomeReadStarted) return;
    _outcomeReadStarted = true;
    unawaited(
      _refreshSigning().whenComplete(() {
        if (mounted) setState(() => _outcomeReadAtEnd = true);
      }),
    );
  }

  /// Starts the one-time fetch the moment [_showsCompletion] would first be true
  /// (`PAL-20`).
  ///
  /// **Called after every state change that could newly satisfy it** — the video room
  /// ending, `_readState`'s server read, and a signing refresh — rather than from
  /// `build()`, which must stay free of side effects. A no-op once a fetch has started or
  /// finished, so calling it defensively from three places costs nothing: this is also
  /// what lets the seal arriving *after* the session already reads as ended still trigger
  /// the fetch, through the same `signingChanged` listener `_refreshSigning` already runs
  /// on.
  ///
  /// **Every sealed document, not only the selected one** (MUL-6). The completion screen
  /// hands over each document in the act; prefetching only the selection left the others
  /// with no file behind their controls.
  void _maybePrefetchNotarizedDocument() {
    if (!_showsCompletion) return;
    for (final String doc in _sealedDocumentIds) {
      if (_sealStateOf(doc) != _NotarizedFetchState.idle) continue;
      unawaited(_fetchNotarizedDocumentForCompletion(doc));
    }
  }

  /// The documents whose seal exists for this signer: complete, with the sealed PDF
  /// ready. The selected one alone when the session's documents are not known.
  Iterable<String> get _sealedDocumentIds {
    if (_documents.isEmpty) {
      return <String>[?_documentFileId];
    }
    return <String>[
      for (final SigningQueueEntry entry in _queue.entries)
        if (entry.journey.stage == SigningStage.complete &&
            entry.journey.notarizedPdfReady)
          entry.fileObjectId,
    ];
  }

  Future<void> _fetchNotarizedDocumentForCompletion(String doc) async {
    setState(() => _sealFetch[doc] = _NotarizedFetchState.fetching);
    try {
      await _fetchNotarizedFile(doc);
      if (!mounted) return;
      setState(() => _sealFetch[doc] = _NotarizedFetchState.ready);
    } on Object catch (error) {
      if (!mounted) return;
      // **One refusal is one document's** (MUL-6): the other document's state is left as
      // it is (the `WN-232` gate applies per document).
      setState(() {
        _sealFailure[doc] = FailureMapper.map(error);
        _sealFetch[doc] = _NotarizedFetchState.failed;
      });
    }
  }

  /// Tries one document's fetch again (`PAL-20`). Offered only when the refusal is one
  /// retrying can fix — see the route's `onRetryDocument` wiring below.
  void _retryNotarizedDocument(String doc) {
    setState(() {
      _sealFetch.remove(doc);
      _sealFailure.remove(doc);
    });
    _maybePrefetchNotarizedDocument();
  }

  @override
  void dispose() {
    // Not awaited: `dispose` cannot be async, and a lock left held is worse than one
    // released a frame late.
    unawaited(_video?.cancel());
    unawaited(_chatFeed?.cancel());
    unawaited(_signingFeed?.cancel());
    unawaited(_documentAddedFeed?.cancel());
    unawaited(_timeBlockFeed?.cancel());
    unawaited(_pauseFeed?.cancel());
    unawaited(_documentRemovedFeed?.cancel());
    // **The notary leaving pauses the meeting**, by every way out of this screen.
    final String? room = widget.ticket?.sessionRoomId;
    if (_isEnp &&
        room != null &&
        _joinedAt != null &&
        !_endedHere &&
        _state.phase != ConnectionPhase.ended) {
      unawaited(
        _meeting.pause(room).catchError((Object error) {
          QDiagnostics.debugPrint('[session] could not pause: $error');
        }),
      );
    }
    _extensionWatch
      ?..removeListener(_onExtensionChanged)
      ..dispose();
    _share?.dispose();
    _documentsRevision.dispose();
    _clock?.cancel();
    _statusPoll?.cancel();
    _wakeLock.release();
    _events.disconnect();
    // **The room is left too.** A camera still publishing after the user walked out of a
    // notarial session is a privacy failure, not a tidiness one (SEC-03).
    unawaited(_videoRoom.disconnect());
    super.dispose();
  }

  /// Turns a control into a real change to the published tracks (`WN-192`).
  ///
  /// **These used to flip booleans against no media.** The buttons drew themselves muted
  /// and the microphone stayed live — the worst possible direction for that bug to fail in,
  /// during a legal proceeding.
  void _toggle(SessionControl control) {
    switch (control) {
      case SessionControl.microphone:
        unawaited(_videoRoom.setMicrophone(on: !_state.isMicrophoneOn));
      case SessionControl.camera:
        unawaited(_videoRoom.setCamera(on: !_state.isCameraOn));
      case SessionControl.speaker:
        unawaited(_videoRoom.setSpeaker(on: !_state.isSpeakerOn));
      case SessionControl.screenShare:
        // The words Android puts in the notification the capture service must post. From
        // the catalogue, because they are as user-visible as anything on the screen.
        final AppL10n l10n = context.l10n;
        unawaited(
          _videoRoom.setScreenShare(
            on: !_state.isSharingScreen,
            notificationTitle: l10n.vidShareServiceTitle,
            notificationBody: l10n.vidShareServiceBody,
          ),
        );
      // Neither of these toggles anything; they are handled by the screen's own
      // callbacks, and reaching here would be a bug rather than a state change.
      case SessionControl.help || SessionControl.leave:
        break;
    }
  }

  Future<void> _loadMessages(String room) async {
    try {
      final List<SessionMessage> history = await ref
          .read(sessionRuntimeProvider)
          .messages(room);
      if (mounted) setState(() => _messages = history);
    } on Object {
      // No history is not no session. The panel opens on what arrives from here.
    }
  }

  /// Sends, and reports whether it went (`WN-205`).
  ///
  /// **Returns false rather than throwing**, so the panel can keep the user's text. A
  /// field emptied by a failed send has thrown away a sentence typed during a notarial
  /// act and told nobody.
  Future<bool> _send(String body) async {
    final String? room = widget.ticket?.sessionRoomId;
    if (room == null) return false;
    setState(() {
      _sending = true;
      _sendFailed = false;
    });
    try {
      final SessionMessage sent = await ref
          .read(sessionRuntimeProvider)
          .sendMessage(room, body);
      if (mounted) {
        setState(() {
          if (!_messages.any((SessionMessage m) => m.id == sent.id)) {
            _messages = <SessionMessage>[..._messages, sent];
          }
        });
      }
      return true;
    } on Object {
      if (mounted) setState(() => _sendFailed = true);
      return false;
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  /// Reads which document this session is about (`WN-211`).
  ///
  /// **No longer gated on `enb_signing_status`.** That field stays `not_started` through the
  /// whole meeting flow, so gating on it hid the button at exactly the moment the notary was
  /// waiting for this signature (`WN-210`). Whether it is this signer's turn is the server's
  /// question, and it answers it when asked.
  Future<void> _readSigning() async {
    final String? id = widget.appointmentId;
    if (id == null) return;
    // **Before the roster, not alongside it** (`WN-218`). The roster is keyed on this
    // signer's address; reading it first would produce a roster nobody could be found in,
    // which reads exactly like "you are not a signer on this document".
    await _signerEmail();
    try {
      final AppointmentSigning read = await ref
          .read(ienSigningReaderProvider)
          .read(id);
      if (mounted) {
        setState(() {
          // **Every document, not the first row** (`WN-294`). `/attachments` answers all
          // of them newest-first, and reading `[0]` meant an appointment with two
          // documents had one the phone could reach — the one uploaded last, which is the
          // one the notary plots last.
          _documents = read.documents;
          // Only an opening selection. `_syncSelection` moves it the moment the rosters
          // say which document is actually waiting for this signer.
          _documentFileId ??= read.documentFileId;
        });
      }
    } on Object catch (error) {
      // **Says so** (`WN-212`). This catch was silent, so reading the wrong field looked
      // exactly like a session with nothing to sign, and the button's absence had no
      // explanation anywhere. A session whose document cannot be read still offers no
      // signing — WN-089 — but it no longer does it quietly.
      QDiagnostics.debugPrint('[signing] could not read the document: $error');
    }
    await _refreshSigning();
  }

  /// This signer's address, read once (`WN-218`).
  Future<String?> _signerEmail() async {
    final String? held = _email;
    if (held != null) return held;
    try {
      final String email = (await ref.read(profileClientProvider).me()).email;
      if (mounted) setState(() => _email = email);
      return email;
    } on Object catch (error) {
      // Without an address the roster cannot be matched and signing cannot be opened.
      // Said out loud rather than swallowed: this is the `WN-212` shape, where a silent
      // catch made a missing control look like a session with nothing in it.
      QDiagnostics.debugPrint('[signing] could not read the profile: $error');
      return null;
    }
  }

  /// Re-reads both of the server's answers about signing (`WN-218`).
  ///
  /// **Two independent reads, and one failing does not lose the other.** The document
  /// roster and the notarial book are different routes with different failure modes; a
  /// combined try would have thrown away a good roster because the book phase was not
  /// open yet.
  ///
  /// [awaitProviderSync] is passed straight through: worth the extra round trip to the
  /// signing provider exactly once, straight after a signing view closes.
  ///
  /// The returned future completes once a pass that started after this call has finished,
  /// so a caller that reads `_roster` afterwards reads an answer at least as new as its
  /// request (`MUL-8`).
  Future<void> _refreshSigning({bool awaitProviderSync = false}) {
    _refreshWanted = true;
    _refreshWantsSync = _refreshWantsSync || awaitProviderSync;
    return _refreshing ??= _drainRefreshes().whenComplete(
      () => _refreshing = null,
    );
  }

  Future<void> _drainRefreshes() async {
    while (_refreshWanted && mounted) {
      final bool sync = _refreshWantsSync;
      _refreshWanted = false;
      _refreshWantsSync = false;
      await _refreshSigningOnce(awaitProviderSync: sync);
    }
  }

  /// Whether nothing on [doc] can change any more, so re-reading it buys nothing (`MUL-8`).
  ///
  /// **Declined, or completed with the seal ready.** Completed alone is not enough: the
  /// notarised PDF and its password arrive on the roster after the last signature, and the
  /// completion screen waits on them. Not-assigned is not final either, since the notary
  /// can still add this signer to the document.
  bool _isSettled(String doc) {
    final MeetingDocumentSigners? roster = _rosters[doc];
    if (roster == null) return false;
    return roster.declined || (roster.completed && roster.notarizedPdfReady);
  }

  Future<void> _refreshSigningOnce({bool awaitProviderSync = false}) async {
    final String? id = widget.appointmentId;
    if (id == null) return;

    // **Every document in the session, not only the selected one** (`WN-294`). Which
    // document to offer is a question about all of them: one whose fields are not plotted
    // yet must yield to one that is ready, and that cannot be known from the roster of the
    // document already on screen.
    //
    // Sequential rather than in parallel: `awaitProviderSync` asks the server to reconcile
    // with the signing provider, and firing those together would have one session's
    // documents racing each other through the same provider. A notarial appointment
    // carries a handful of documents, not a page of them.
    for (final SigningDocument document in _documents) {
      final String doc = document.fileObjectId;
      if (_isSettled(doc)) continue;
      try {
        final MeetingDocumentSigners roster = await ref
            .read(ienSigningClientProvider)
            .signers(
              meetingId: id,
              documentId: doc,
              awaitProviderSync: awaitProviderSync,
            );
        if (!mounted) return;
        setState(() {
          _rosters[doc] = roster;
          if (_documentFileId == doc) _roster = roster;
        });
      } on Object catch (error) {
        // This document keeps whatever it had. A stale roster still names the person it is
        // waiting on; an emptied one would silently retract the only explanation on
        // screen, and one document's failure must not take the others' answers with it.
        QDiagnostics.debugPrint('[signing] could not read the roster: $error');
      }

      try {
        final SignerAttestation attestation = await ref
            .read(ienAttestationClientProvider)
            .read(appointmentId: id, documentFileId: doc);
        if (!mounted) return;
        setState(() {
          _attestations[doc] = attestation;
          if (_documentFileId == doc) _attestation = attestation;
        });
      } on Object catch (error) {
        // Keeps whatever it had. **Not defaulted to "not required"** on a failed read:
        // that would offer a signing control the server is about to refuse, which is the
        // exact experience this step exists to remove.
        QDiagnostics.debugPrint(
          '[signing] could not read the statement: $error',
        );
      }
    }

    try {
      final EnbSigningStatus enb = await ref
          .read(enbSigningClientProvider)
          .status(id);
      if (mounted) setState(() => _enb = enb);
    } on Object catch (error) {
      QDiagnostics.debugPrint(
        '[signing] could not read the book phase: $error',
      );
    }

    _syncSelection();
    _logJourney();
    // Covers both directions: the roster or book phase completing the journey while the
    // call is still ending, and the seal arriving after the screen already reads as ended
    // (`PAL-20`) — the scenario `signingChanged` exists to notify this method about.
    _maybePrefetchNotarizedDocument();
  }

  /// Every document in the session, and where this signer stands on each (`WN-294`).
  SessionSigningQueue get _queue => SessionSigningQueue.from(
    documents: _documents,
    rosters: _rosters,
    attestations: _attestations,
    enb: _enb,
    email: _email ?? '',
    isConsultation: _isConsultation,
  );

  /// Points the screen at the document the server will actually accept (`WN-294`).
  ///
  /// **Moves on its own, and only forwards.** A signer with two documents finishes one and
  /// the session has to offer the next without making them find it; a signer who has
  /// deliberately opened another document must not have it taken away again. So the
  /// selection moves when what is selected is *finished* or gone, and stays put while
  /// there is anything left to do on it — including waiting for the notary, which is a
  /// state they are entitled to sit and watch.
  void _syncSelection() {
    if (_documents.isEmpty) return;
    final SessionSigningQueue queue = _queue;
    if (_documentFileId != null) {
      final SigningQueueEntry? held = queue.entryFor(_documentFileId);
      if (held == null) return;
      // **Just signed is finished, for this signer and this document** (MUL-9). The
      // queue already ranks `documentSigned` with the done stages, but `isOutstanding`
      // reads only the journey's terminal stages, so the selection never left a document
      // the signer had just signed: "Document 1 of 2", no Sign control, and the second
      // document left for them to find. Only on the change into signed: a signer who
      // opens a signed document again chose it, and a refresh must not take it back.
      final SigningStage stage = held.journey.stage;
      final SigningStage? before = _selectedStageAtLastSync;
      _selectedStageAtLastSync = stage;
      // **A notice speaks for the stage it was set in.** It outranks the journey's own
      // line, and only a user action cleared it, so after the client's "Your signature is
      // recorded. The next signer can go ahead." the phone said so through the notary's
      // signature and the end of the act (stg-qlegal 2026-11-02). A reconcile in flight
      // sets its own notice after this read, so it is left alone.
      if (before != null &&
          before != stage &&
          _signingNotice != null &&
          !_reconciling) {
        setState(() {
          _signingNotice = null;
          _signingNoticeIsError = false;
        });
      }
      final bool justSigned =
          stage == SigningStage.documentSigned &&
          before != null &&
          before != SigningStage.documentSigned;
      // **The ENP chose this one from their panel** (MUL-10): to watch it, finished or
      // not, and the queue does not get to take that choice back on the next refresh.
      // Signing it is the exception, the same as for any signer (MUL-9).
      if (_selectionChosenByEnp && !justSigned) return;
      if (held.isOutstanding && !justSigned) return;
    }

    final SigningQueueEntry? next = queue.current;
    if (next == null || next.fileObjectId == _documentFileId) return;
    _selectDocument(next.fileObjectId);
  }

  /// The document list the dock draws (`WN-294`).
  ///
  /// Empty below two documents: the card is not drawn for one, and building rows for a
  /// list that will not appear would put the queue's numbering in front of every ordinary
  /// session's accessibility tree.
  List<SessionDocumentRow> _documentRows() {
    final SessionSigningQueue queue = _queue;
    if (!queue.hasSeveral) return const <SessionDocumentRow>[];
    return <SessionDocumentRow>[
      for (final SigningQueueEntry entry in queue.entries)
        SessionDocumentRow(
          position: entry.position,
          name: entry.document.name,
          state: SessionDocumentState.ofStage(entry.journey.stage),
          isCurrent: entry.fileObjectId == _documentFileId,
          // The open row is not a control. Nothing to go to, and a tap that does nothing
          // is the promise WN-089 forbids.
          onOpen: entry.fileObjectId == _documentFileId
              ? null
              : () => _selectDocument(entry.fileObjectId),
        ),
    ];
  }

  /// Puts [fileObjectId] on screen as the document being signed.
  ///
  /// Everything held about the previous one is dropped rather than carried over: the
  /// signing link, the refusal, the notice and the fetched seal all belong to a document,
  /// and showing one document's refusal over another's name is how a signer is told the
  /// wrong thing about the right file.
  void _selectDocument(String fileObjectId, {bool chosenByEnp = false}) {
    if (!mounted) return;
    _selectionChosenByEnp = chosenByEnp;
    if (_documentFileId == fileObjectId) return;
    setState(() {
      _documentFileId = fileObjectId;
      _selectedStageAtLastSync = null;
      _roster = _rosters[fileObjectId];
      _attestation =
          _attestations[fileObjectId] ?? const SignerAttestation.notRequired();
      _signPage = null;
      _signRefusal = null;
      _signingNotice = null;
      _signingNoticeIsError = false;
      // The sealed copy, its fetch and its two flags are held per document (MUL-6), so
      // selecting another one shows that one's without discarding this one's.
    });
  }

  /// Whether the document on screen was chosen in the ENP's panel (MUL-10), which keeps it
  /// there through refreshes. Any other selection clears it.
  bool _selectionChosenByEnp = false;

  /// The stage the last log line named, so a poll that changes nothing stays quiet.
  SigningStage? _loggedStage;

  /// Says which stage the session action is offering, and on whose answer.
  ///
  /// **The button is a conclusion, and only its inputs explain it** (`WN-226`). Every read
  /// above logs its own failure and nothing logs the result, so "the wrong button is
  /// showing" had no evidence behind it at all: whether the book entry outranked the
  /// roster, whether the roster said it was this signer's turn, whether the server had
  /// emptied `myPending` — none of it reached a log, and each has a different fix.
  ///
  /// Printed only when the stage changes. `_refreshSigning` runs on every socket event and
  /// after every outcome, and a line per poll would bury the transition worth reading.
  void _logJourney() {
    final SigningJourney journey = _journey;
    if (journey.stage == _loggedStage) return;
    _loggedStage = journey.stage;

    final DocumentSigner? me = _roster?.forEmail(_email ?? '');
    QDiagnostics.debugPrint(
      '[signing] stage=${journey.stage.name} '
      'bookEntries=${journey.pendingBookEntries} '
      'myTurn=${me?.turn.name ?? 'none'} '
      'plotted=${_roster?.fieldsPlaced ?? false} '
      'signed=${journey.signedCount}/${journey.totalCount} '
      'statementOutstanding=${_attestation.isOutstanding}',
    );
  }

  /// Opens the statement this signer must acknowledge (`WN-219`).
  Future<void> _openAttestation() async {
    // Read afresh: the notary may have configured the text, or another device may have
    // recorded it, since the last poll.
    await _refreshSigning();
    if (!mounted) return;
    setState(() {
      _attestationOpen = true;
      _attestationFailure = null;
      _signingNotice = null;
      _signingNoticeIsError = false;
    });
  }

  /// Records the acknowledgement, then goes straight on to signing.
  ///
  /// **Continues rather than returning the user to the session.** The acknowledgement is
  /// not a step anyone came here to complete; it is the thing standing between them and
  /// the signature, and making them find the button again afterwards would be a second
  /// screen for one intention.
  Future<void> _confirmAttestation() async {
    final String? id = widget.appointmentId;
    final String? doc = _documentFileId;
    final String? role = _attestation.role;
    final AppL10n l10n = context.l10n;
    if (id == null || doc == null || role == null) return;

    setState(() {
      _attestationBusy = true;
      _attestationFailure = null;
    });
    try {
      final SignerAttestation after = await ref
          .read(ienAttestationClientProvider)
          .record(appointmentId: id, documentFileId: doc, role: role);
      if (!mounted) return;
      setState(() {
        _attestation = after;
        _attestationOpen = false;
      });
      await _openSigning();
    } on Object catch (error) {
      // Approved copy, and the sheet stays open (FND-6). Closing it would throw away an
      // acknowledgement the user has already given and send them back to a button whose
      // only outcome is the same refusal.
      if (mounted) {
        setState(
          () => _attestationFailure = FailureCopy.of(
            l10n,
            FailureMapper.map(error),
          ).body,
        );
      }
    } finally {
      if (mounted) setState(() => _attestationBusy = false);
    }
  }

  /// Where this signer stands, from the answers above.
  SigningJourney get _journey => SigningJourney.from(
    documentFileId: _documentFileId,
    roster: _roster,
    enb: _enb,
    email: _email ?? '',
    attestation: _attestation,
    isConsultation: _isConsultation,
  );

  /// Reads the consultation's documents for the view-only list. Nothing for a
  /// notarisation; a failed read leaves the list empty and says so in the log.
  Future<void> _loadConsultationDocuments() async {
    final String? id = widget.appointmentId;
    if (id == null) return;
    final SessionAppointment facts = await ref.read(
      sessionAppointmentProvider(id).future,
    );
    if (!facts.isConsultation) return;
    try {
      final List<SessionDocument> docs = await ref
          .read(sessionJoinClientProvider)
          .sessionDocuments(id);
      if (mounted) setState(() => _share?.setDocuments(docs));
    } on Object catch (error) {
      QDiagnostics.debugPrint('[consultation] documents not read: $error');
    }
  }

  /// Opens one attached document in the in-app reader, without leaving the call (CON-9).
  Future<void> _openConsultationDocument(SessionDocument doc) async {
    final AppL10n l10n = context.l10n;
    try {
      final List<int> bytes = await DocumentFileReader(
        ref.read(dioProvider),
      ).bytes(doc.fileObjectId);
      final Directory root = await getTemporaryDirectory();
      final File file = File(
        '${root.path}/consultation-${doc.fileObjectId}.pdf',
      );
      await file.writeAsBytes(bytes, flush: true);
      if (!mounted) return;
      await Navigator.of(context).push(
        QPage.imperative<void>(
          builder: (BuildContext context) => NotarizedPdfViewerScreen(
            path: file.path,
            title: doc.name,
            onBack: () => Navigator.of(context).pop(),
          ),
        ),
      );
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        _signingNotice = FailureCopy.of(l10n, FailureMapper.map(error)).body;
        _signingNoticeIsError = true;
      });
    }
  }

  /// Asks the server to open this signer's link.
  ///
  /// The email is read from the profile **at this moment and not kept**: `Session` stores
  /// tokens and an expiry and deliberately no address, and `initiate-signing` validates it
  /// Reads the sealed PDF **in the app**, without leaving the session (`WN-240`,
  /// `WN-265`).
  ///
  /// **The first attempt navigated to the delivery screen and was wrong twice.** That
  /// screen reads `deliveredDocumentsProvider`, which is the list a client is handed after
  /// the act is filed and is empty for a session that has only just finished — a signer
  /// who asked for their document was told there were none. And the route change tore the
  /// live session down: the socket dropped and the signer landed back in the lobby of a
  /// meeting the notary had not ended.
  ///
  /// The second attempt passed the file to the system sheet instead, which does not move
  /// the router but does something worse on this surface: it backgrounds the app, during a
  /// call the signer is still in, to hand a notarial instrument to whatever PDF reader the
  /// phone has — outside the `document_preview` screenshot protection, in front of a
  /// password prompt they had to paste into. And it was the only thing "View document"
  /// did: no way to read the document here, no Download beside it.
  ///
  /// A local [Navigator] push, not the router: the session's route stays mounted beneath
  /// this one, so the socket is untouched — which is what went wrong the first time. The
  /// password is supplied, so nothing is asked for.
  Future<void> _readNotarizedDocument({String? doc, String? title}) async {
    final String? target = doc ?? _documentFileId;
    await _withNotarizedDocument(doc: target, (File file, AppL10n l10n) async {
      if (mounted) {
        await Navigator.of(context).push(
          QPage.imperative<void>(
            builder: (BuildContext context) => NotarizedPdfViewerScreen(
              path: file.path,
              // One document per session, so its own name is not needed to tell it apart
              // from another — unlike the documents list, where the viewer is reached from
              // a row among several.
              title: title ?? l10n.delDocumentTitle,
              password: _passwordOf(target),
              onBack: () => Navigator.of(context).pop(),
            ),
          ),
        );
      }
      return l10n.vidDocumentReady;
    });
  }

  /// Keeps the sealed PDF on the phone, and opens nothing.
  ///
  /// **Download is not Share.** DEL-1's own copy calls it saving to the phone, so the file
  /// is written to the same app-private folder and left there — readable afterwards with
  /// no connection (NFR-OFF-04), which a sheet handing it to another app does not give.
  Future<void> _downloadNotarizedDocument({String? doc}) async {
    final String? target = doc ?? _documentFileId;
    await _withNotarizedDocument(doc: target, (File _, AppL10n l10n) async {
      if (mounted && target != null) {
        setState(() => _downloadedDocs.add(target));
      }
      return l10n.docPreviewDownloaded;
    });
  }

  /// Fetches the sealed PDF, saves it, and lets the caller say what happens next.
  ///
  /// Shared by view and download so the two cannot disagree about which bytes they took,
  /// where they were written, or whether the password came with them. **And, since
  /// `PAL-20`, with the completion screen's own prefetch** — [_fetchNotarizedFile] is the
  /// one place that asks the server, so whichever of the three runs first is the only one
  /// that does.
  Future<void> _withNotarizedDocument(
    Future<String> Function(File file, AppL10n l10n) then, {
    String? doc,
  }) async {
    final String? id = widget.appointmentId;
    doc ??= _documentFileId;
    if (id == null || doc == null) return;
    final AppL10n l10n = context.l10n;

    setState(() {
      _signingNotice = l10n.vidDocumentPreparing;
      _signingNoticeIsError = false;
    });
    try {
      final File file = await _fetchNotarizedFile(doc);
      if (!mounted) return;
      // Before anything opens, so the viewer's password prompt can be pasted into rather
      // than sending the signer back here to read it off the panel.
      final String? password = _passwordOf(doc);
      if (password != null) {
        await ref.read(clipboardWriterProvider).copy(password);
      }

      final String notice = await then(file, l10n);
      if (mounted) {
        setState(() {
          _signingNotice = notice;
          _signingNoticeIsError = false;
        });
      }
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        // The server's reason, in the catalogue's words (`WN-232`) — the code-to-copy
        // branch lives in `FailureCopy.of`, so this surface and the document preview
        // cannot drift apart on the same refusal.
        _signingNotice = FailureCopy.of(l10n, FailureMapper.map(error)).body;
        _signingNoticeIsError = true;
      });
    }
  }

  /// Fetches and writes the sealed PDF exactly once per screen (`PAL-20`).
  ///
  /// **The cache, not a second door to the network.** `_notarizedFile` is set only after a
  /// successful write, so a failed attempt leaves it null and the next call — a retry, a
  /// different button — tries again rather than replaying a refusal.
  Future<File> _fetchNotarizedFile([String? document]) async {
    final String? id = widget.appointmentId;
    final String? doc = document ?? _documentFileId;
    if (id == null || doc == null) throw FailureMapper.of(FailureKind.unknown);
    final File? cached = _sealedFiles[doc];
    if (cached != null) return cached;

    final List<int> bytes = await ref
        .read(ienSigningClientProvider)
        .notarizedPdf(meetingId: id, documentId: doc);

    // App-private, never the shared Documents folder: a notarised instrument sitting
    // where every app can read it is the rule `HttpNotarizedDocumentDownloader` keeps,
    // and it holds just as well for this copy.
    final Directory root = await getApplicationDocumentsDirectory();
    final Directory folder = Directory('${root.path}/notarized');
    if (!folder.existsSync()) folder.createSync(recursive: true);
    final File file = File('${folder.path}/$doc.pdf');
    await file.writeAsBytes(bytes, flush: true);
    _sealedFiles[doc] = file;
    return file;
  }

  /// Every document of a several-document act, as the completion screen hands it over
  /// (MUL-6). Empty for one document, which keeps its own layout.
  ///
  /// A document not yet sealed is listed as preparing rather than left out: the signer
  /// signed it, and its absence would read as lost.
  List<SessionSealedDocument> _sealedDocumentRows(AppL10n l10n) {
    if (_documents.length < 2) return const <SessionSealedDocument>[];
    return <SessionSealedDocument>[
      for (final SigningQueueEntry entry in _queue.entries)
        _sealedDocumentRow(l10n, entry),
    ];
  }

  SessionSealedDocument _sealedDocumentRow(
    AppL10n l10n,
    SigningQueueEntry entry,
  ) {
    final String doc = entry.fileObjectId;
    final String? named = entry.document.name?.trim();
    final String name = named == null || named.isEmpty
        ? l10n.vidDocsUnnamed(entry.position)
        : named;
    final bool sealed =
        entry.journey.stage == SigningStage.complete &&
        entry.journey.notarizedPdfReady;
    final _NotarizedFetchState state = _sealStateOf(doc);
    final QFailure? failure = _sealFailure[doc];
    return SessionSealedDocument(
      fileObjectId: doc,
      name: name,
      isReady: sealed && state == _NotarizedFetchState.ready,
      unavailableReason: !sealed
          ? l10n.vidDocumentPreparing
          : switch (state) {
              _NotarizedFetchState.idle ||
              _NotarizedFetchState.fetching => l10n.vidDocumentPreparing,
              _NotarizedFetchState.ready => null,
              _NotarizedFetchState.failed => FailureCopy.of(
                l10n,
                failure!,
              ).body,
            },
      onRetry:
          sealed &&
              state == _NotarizedFetchState.failed &&
              failure!.recovery != FailureRecovery.contactSupport
          ? () => _retryNotarizedDocument(doc)
          : null,
      onView: sealed
          ? () => unawaited(_readNotarizedDocument(doc: doc, title: name))
          : null,
      onDownload: sealed
          ? () => unawaited(_downloadNotarizedDocument(doc: doc))
          : null,
      downloaded: _downloadedDocs.contains(doc),
    );
  }

  /// A document's sealed-PDF password, from its own roster (`WN-244`), or null.
  String? _passwordOf(String? doc) {
    final MeetingDocumentSigners? roster = doc == null ? null : _rosters[doc];
    return roster?.isPasswordProtected == true
        ? roster!.documentPassword!.trim()
        : null;
  }

  /// against the account anyway — it is a check, not a choice.
  Future<void> _openSigning() async {
    final String? id = widget.appointmentId;
    final String? doc = _documentFileId;
    if (id == null || doc == null) return;
    final AppL10n l10n = context.l10n;
    setState(() {
      _signingOpen = true;
      _signingBusy = true;
      _signRefusal = null;
      _signPage = null;
      // A previous attempt's outcome is not this one's. Left on screen it would sit under
      // a fresh signing page saying the last one was abandoned.
      _signingNotice = null;
      _signingNoticeIsError = false;
    });
    try {
      // The QSIGN page signs in the capacity the roster names: the notary as `enp`, a
      // witness as a witness, everyone else as a principal.
      final QsignSignRole role;
      if (_isEnp) {
        role = QsignSignRole.enp;
      } else {
        final String? email = await _signerEmail();
        if (email == null) throw FailureMapper.of(FailureKind.unknown);
        role = QsignSignRole.from(_roster?.forEmail(email)?.role);
      }
      final Uri page = ref
          .read(qsignPagesProvider)
          .sign(appointmentId: id, documentFileId: doc, role: role);
      if (mounted) setState(() => _signPage = page);
    } on Object catch (error) {
      // The shell's approved copy for whatever it made of the refusal (FND-6). The
      // server's own sentences are more specific — "wait for earlier signers", "you have
      // already signed" — and surfacing them raw is what FND-6 exists to prevent. Owed: a
      // stable code for the turn refusal, which could carry approved copy of its own.
      if (mounted) {
        setState(
          () =>
              _signRefusal = signingRefusalCopy(l10n, FailureMapper.map(error)),
        );
      }
    } finally {
      if (mounted) setState(() => _signingBusy = false);
    }
  }

  /// The user closed the sheet themselves, with no outcome observed (`WN-218`).
  ///
  /// **Not treated as either answer.** The user may have signed on the QSIGN page before
  /// closing it, or may have changed their mind. So the server is asked and its answer
  /// decides. `apps/web` reconciles the same way when its signing tab closes.
  Future<void> _onSigningDismissed() async {
    if (!mounted) return;
    setState(() => _signingOpen = false);
    // Nothing was opened, so there is nothing to reconcile — the sheet was showing a
    // refusal or was still resolving the link.
    if (_signPage == null) return;
    await _reconcileAfterSigning();
  }

  /// The QSIGN page finished and moved off itself.
  ///
  /// **Not a claim that anything was signed.** The page records the signature on the
  /// server before it moves, so the roster is read and its answer is what the signer is
  /// told — the same reconciliation as closing the sheet.
  Future<void> _onSigningFinished() async {
    if (!mounted) return;
    setState(() => _signingOpen = false);
    await _reconcileAfterSigning();
  }

  /// What to tell a signer whose signature was just recorded. "The next signer can go
  /// ahead" is false for the last one (MQA-10, iOS 11/3: the notary, signing last, read
  /// it while the client's screen already said everyone had signed).
  String _recordedNotice(AppL10n l10n, String? email) {
    final MeetingDocumentSigners? roster = _roster;
    if (roster == null || roster.signers.isEmpty) return l10n.vidSignRecorded;
    final String mine = (email ?? '').trim().toLowerCase();
    final bool othersDone =
        roster.completed ||
        roster.signers
            .where((DocumentSigner s) => s.email.trim().toLowerCase() != mine)
            .every((DocumentSigner s) => s.turn == SignerTurn.signed);
    return othersDone ? l10n.vidSignRecordedLast : l10n.vidSignRecorded;
  }

  /// Asks the server whether a signature landed, and records one if it did.
  Future<void> _reconcileAfterSigning() async {
    final AppL10n l10n = context.l10n;
    setState(() => _reconciling = true);
    try {
      await _refreshSigning(awaitProviderSync: true);
      final String? email = _email;
      final DocumentSigner? me = email == null
          ? null
          : _roster?.forEmail(email);
      if (me?.turn == SignerTurn.signed) {
        // The provider already told the server. Nothing left to mark.
        if (mounted) {
          setState(() {
            _signingNotice = _recordedNotice(l10n, email);
            _signingNoticeIsError = false;
          });
        }
        return;
      }
      if (_roster?.declined == true) {
        if (mounted) {
          setState(() {
            _signingNotice = l10n.vidSignDeclinedByParty;
            _signingNoticeIsError = true;
          });
        }
        return;
      }
      // **Not a claim that they signed.** The QSIGN page records a signature on the
      // server itself, so a roster that still says pending means none landed. Nothing is
      // marked from here: the user is told it was not recorded and can open it again.
      if (mounted) {
        setState(() {
          _signingNotice = l10n.vidSignNotRecorded;
          _signingNoticeIsError = true;
        });
      }
    } finally {
      if (mounted) setState(() => _reconciling = false);
    }
  }

  /// Opens the notarial book entry (`WN-218`).
  Future<void> _openBookEntry() async {
    // Read afresh rather than trusting what the last poll said: the entry ids in
    // `myPending` are what the submission is addressed to, and a stale one is a request
    // against an entry that has already been signed.
    await _refreshSigning();
    if (!mounted) return;
    setState(() {
      _bookOpen = true;
      _bookFailure = null;
      _signingNotice = null;
      _signingNoticeIsError = false;
    });
  }

  /// Signs the notarial book entry, and with it every entry this signer owes.
  Future<void> _submitBookEntry(String requestId, QSignature? signature) async {
    final String? id = widget.appointmentId;
    final AppL10n l10n = context.l10n;
    if (id == null) return;

    setState(() {
      _bookBusy = true;
      _bookFailure = null;
    });
    try {
      String? image;
      if (signature != null) {
        image = await encodeSignatureAsPngDataUrl(signature);
        if (image == null) {
          // The mark could not be encoded. Refusing here beats sending nothing and
          // letting the server answer "Signature image is required" — which is true and
          // tells the user nothing they can act on.
          if (mounted) setState(() => _bookFailure = l10n.enbSignatureLost);
          return;
        }
      }

      final EnbSigningStatus after = await ref
          .read(enbSigningClientProvider)
          .sign(
            meetingId: id,
            requestId: requestId,
            acknowledgment: EnbAcknowledgment.text,
            signatureImageData: image,
          );
      if (!mounted) return;
      setState(() {
        _enb = after;
        _bookOpen = false;
        _signingNotice = l10n.enbSigned;
        _signingNoticeIsError = false;
      });
      await _refreshSigning();
    } on Object catch (error) {
      // **Asked before it is reported** (2026-10-14, session 8f825f73). A sign that timed
      // out on the phone can still land on the server, and every retry is then refused
      // with a 400 the shell words as "Please check the details you entered". If the
      // status no longer owes this entry, the signature is recorded.
      EnbSigningStatus? now;
      try {
        now = await ref.read(enbSigningClientProvider).status(id);
      } on Object {
        now = null;
      }
      if (!mounted) return;
      if (now != null && !now.owes(requestId)) {
        setState(() {
          _enb = now!;
          _bookOpen = false;
          _signingNotice = l10n.enbSigned;
          _signingNoticeIsError = false;
        });
        await _refreshSigning();
        return;
      }
      // Approved copy, and the sheet stays open (FND-6). Closing it on a failure would
      // throw away an acknowledgement the user has already given and a mark they have
      // already drawn.
      if (mounted) {
        setState(
          () => _bookFailure = FailureCopy.of(
            l10n,
            FailureMapper.map(error),
          ).body,
        );
      }
    } finally {
      if (mounted) setState(() => _bookBusy = false);
    }
  }

  /// The line the screen shows about signing, and whether it is bad news (`WN-218`).
  ///
  /// A notice about something that just happened outranks the derived state: "your
  /// signature is recorded" is worth more than "waiting for the notary" in the second
  /// after it becomes true, and the derived line returns as soon as anything else moves.
  ({String? text, bool isError}) _signingStatusLine(AppL10n l10n) {
    if (_reconciling) {
      return (text: _signingNotice ?? l10n.vidSignRecording, isError: false);
    }
    final String? notice = _signingNotice;
    if (notice != null) return (text: notice, isError: _signingNoticeIsError);

    final SigningJourney journey = _journey;
    return switch (journey.stage) {
      SigningStage.declined => (
        text: l10n.vidSignDeclinedByParty,
        isError: true,
      ),
      SigningStage.notAssigned => (
        text: l10n.vidSignNotAssigned,
        isError: false,
      ),
      // Not an error: the notary is mid-preparation and the signer has nothing to fix.
      SigningStage.awaitingPlot => (
        text: _isEnp ? l10n.vidEnpAwaitingPlot : l10n.vidSignAwaitingPlot,
        isError: false,
      ),
      SigningStage.waitingForTurn => (
        text: journey.nextSigner == null
            ? l10n.vidSignWaitingTurnUnknown
            : l10n.vidSignWaitingTurn(journey.nextSigner!.displayName),
        isError: false,
      ),
      // **The notary is named when the notary is the wait** (`WN-233`). The book entry
      // now opens only once the whole act is signed, so a party who has finished sits
      // here with no control on screen. "1 of 2 signatures done" is true but does not say
      // who the other one is, or that anything follows it.
      SigningStage.documentSigned => (
        text: (journey.nextSigner?.isNotary ?? false)
            ? l10n.vidSignWaitingNotary
            : journey.totalCount > 0
            ? l10n.vidSignProgress(journey.signedCount, journey.totalCount)
            : l10n.vidSignRecorded,
        isError: false,
      ),
      SigningStage.complete => (text: l10n.vidSignAllDone, isError: false),
      // PAL-86: "Your lawyer goes through your documents" is the client's line; the
      // lawyer reading it is that lawyer.
      SigningStage.viewOnly => (
        text: NotarialSessionRoute.consultationSigningLine(l10n, isEnp: _isEnp),
        isError: false,
      ),
      // Nothing to say: either the control speaks for itself, or there is no document and
      // signing is not part of this session at all.
      // **Says why a second signature is being asked for** (`WN-228`). This stage arrives
      // the instant the user's own document signature lands — the server opens the book
      // entry then, without waiting for the notary — so the action silently changed from
      // "Sign now" to "Sign the notarial book" with nothing on screen explaining it, and
      // read as the app asking for the same signature twice.
      SigningStage.signBookEntry => (
        text: journey.coversMultipleBookEntries
            ? '${l10n.enbNextStep} ${l10n.enbCoversAll(journey.pendingBookEntries)}'
            : l10n.enbNextStep,
        isError: false,
      ),
      SigningStage.acknowledge ||
      SigningStage.signDocument ||
      SigningStage.unknown ||
      SigningStage.noDocument => (text: null, isError: false),
    };
  }

  /// Whoever is sharing a screen, among the people who are not us.
  VideoParticipant? get _sharer {
    for (final VideoParticipant p in _room.remotes) {
      if (p.isSharingScreen) return p;
    }
    return null;
  }

  /// Whether the shared screen currently holds the main view.
  bool get _showingScreenShare => _sharer != null && !_preferCamera;

  /// The main stage: the shared screen when there is one and the user has not swapped
  /// away, otherwise the first remote's camera (`WN-204`).
  Widget? get _mainView {
    if (_showingScreenShare) {
      return ParticipantVideo(participant: _sharer!, showScreenShare: true);
    }
    // A camera that is off draws nothing, so the named placeholder stands in.
    final VideoParticipant? primary = _primary;
    if (primary == null || !primary.hasVideo) return null;
    return ParticipantVideo(participant: primary);
  }

  /// Who holds the main stage: a pinned person, else the notary, else whoever is there,
  /// as web's compact layout picks.
  VideoParticipant? get _primary {
    final List<VideoParticipant> remotes = _room.remotes;
    final String? enpId = widget.appointmentId == null
        ? null
        : ref
              .read(sessionAppointmentProvider(widget.appointmentId!))
              .value
              ?.enpId;
    for (final String? wanted in <String?>[_pinned, enpId]) {
      for (final VideoParticipant p in remotes) {
        if (p.identity == wanted) return p;
      }
    }
    return remotes.firstOrNull;
  }

  /// The person the user pinned to the main stage.
  String? _pinned;

  SessionStageTile _tile(VideoParticipant p) => SessionStageTile(
    id: p.identity,
    name: p.name.trim().isEmpty ? 'Participant' : p.name,
    isMuted: p.isMuted,
    isSpeaking: p.isSpeaking,
    video: p.hasVideo ? ParticipantVideo(participant: p) : null,
  );

  /// Everyone off the main stage, once there are three or more in the call.
  List<SessionStageTile> get _strip {
    if (_room.remotes.length < 2) return const <SessionStageTile>[];
    final String? shown = _primary?.identity;
    return <SessionStageTile>[
      for (final VideoParticipant p in _room.remotes)
        if (p.identity != shown) _tile(p),
    ];
  }

  /// Every document of the act, one or many, for the Documents panel.
  List<SessionDocumentRow> _panelDocuments() => <SessionDocumentRow>[
    for (final SigningQueueEntry entry in _queue.entries)
      SessionDocumentRow(
        position: entry.position,
        name: entry.document.name,
        state: SessionDocumentState.ofStage(entry.journey.stage),
        isCurrent: entry.fileObjectId == _documentFileId,
        onOpen: entry.fileObjectId == _documentFileId
            ? null
            : () => _selectDocument(entry.fileObjectId),
      ),
  ];

  /// The tile beside it — whichever of the two is not on the stage. Null when nobody is
  /// sharing, because a tile that duplicates the main view is noise.
  Widget? get _secondaryView {
    final VideoParticipant? sharer = _sharer;
    if (sharer == null) return null;
    return _showingScreenShare
        ? ParticipantVideo(participant: sharer)
        : ParticipantVideo(participant: sharer, showScreenShare: true);
  }

  /// Whether this session is a consultation (CON-8). False until the shared read answers,
  /// and false if it fails — the notarisation presentation is the stricter one.
  bool get _isConsultation => switch (widget.appointmentId) {
    final String id =>
      ref.watch(sessionAppointmentProvider(id)).value?.isConsultation ?? false,
    null => false,
  };

  @override
  Widget build(BuildContext context) => Scaffold(
    body: NotarialSessionScreen(
      extension: _extensionCard(),
      recordingNotice: _recordingNotice,
      recordingFailed: !_isRecording && _recordingFailed,
      isConsultation: _isConsultation,
      isHost: _isEnp,
      consultationDocuments: <ConsultationDocumentEntry>[
        for (final SessionDocument doc
            in _share?.documents ?? const <SessionDocument>[])
          _consultationEntry(doc),
      ],
      consultationShare: _isConsultation ? _share : null,
      consultationEntryOf: _consultationEntry,
      state: _state,
      notaryName: _isEnp && _room.remotes.isEmpty
          ? context.l10n.vidEnpWaitingParticipants
          : _isEnp
          ? _primary!.name
          : widget.notaryName ?? '',
      // Not on a consultation (PAL-86): its documents are view-only reference with no
      // plotting (CON-9, CON-10); the consultation-documents button remains.
      onManageDocuments:
          NotarialSessionRoute.offersDocumentPlotting(
            isEnp: _isEnp,
            hasAppointment: widget.appointmentId != null,
            isConsultation: _isConsultation,
          )
          ? _manageDocuments
          : null,
      onRetryMedia: _retryingMedia ? null : _retryMedia,
      onMediaSettings: () => ref.read(sessionMediaProbeProvider).openSettings(),
      mediaStatus: _mediaStatus,
      isAvailable: _available,
      onToggle: _toggle,
      // **Opens the support sheet, and navigates nowhere** (`WN-203`).
      //
      // `go` ended the session, because it replaces the stack and `dispose` leaves the
      // room (`WN-201`). `push` then did nothing at all: `/help` is a branch of the
      // bottom-nav shell, and a full-screen route outside the shell cannot push one — so
      // the fix for the first bug produced a dead button.
      //
      // `SupportScope` is mounted above the Navigator precisely so help can reach a user
      // in a full-screen state; FND-4's note names the video session as the case. The
      // sheet paints over the call without touching it.
      //
      // The other three exits below stay `go` on purpose — leaving, rejoining and
      // finishing are all meant to end this screen. Help never was.
      onHelp: () => SupportScope.openFrom(context, surface: 'session_control'),
      onLeave: () => context.go(AppRoutes.home),
      onEndSession: _isEnp && widget.appointmentId != null
          ? () async {
              await HttpSessionEndClient(
                ref.read(dioProvider),
              ).end(widget.appointmentId!);
              _endedHere = true;
            }
          : null,
      // **The appointment travels back with them** (`WN-191`). `go(sessionLobby)` with no
      // appointment returned a lobby that could not work: the liveness row reports unknown
      // because there is nothing to ask the server about, the "Verify my identity" action
      // is withheld for the same reason, and Join returns early on the null id — so the one
      // control on the screen does nothing, which is the outcome WN-089 exists to forbid.
      onRejoin: () => context.go(
        widget.appointmentId == null
            ? AppRoutes.sessionLobby
            : AppRoutes.sessionLobbyFor(widget.appointmentId!),
      ),
      onDone: () => context.go(AppRoutes.documents),
      // The notary's tile. Null while nobody else is in the room, which is the state the
      // screen already draws as waiting rather than as a blank rectangle.
      video: _mainView,
      mainTile: _showingScreenShare || _primary == null
          ? null
          : _tile(_primary!),
      strip: _strip,
      onPin: (String id) => setState(() => _pinned = id),
      documents: _isEnp ? const <SessionDocumentRow>[] : _panelDocuments(),
      secondaryView: _secondaryView,
      onSwapView: _sharer == null
          ? null
          : () => setState(() => _preferCamera = !_preferCamera),
      swapLabel: _sharer == null
          ? null
          : _showingScreenShare
          ? context.l10n.vidSwapToCamera
          : context.l10n.vidSwapToScreen,
      isShowingScreenShare: _showingScreenShare,
      unreadMessages: _unread,
      // **Whether the completion screen replaces the plain "it's over" state** (`PAL-20`).
      // Both are needed: the notary seals and the file follows, so a session can finish
      // for this signer before the server has produced the PDF.
      endedOutcome: _endedOutcome,
      notarizedPdfReady: _journey.notarizedPdfReady,
      // **Whether the phone has actually got the bytes** (`PAL-20`), independent of the
      // two above: the server can still refuse the fetch (`WN-232` — a client's session
      // fee unsettled), and that refusal has nothing to do with whether the act is done.
      isDocumentReady: _notarizedFetchState == _NotarizedFetchState.ready,
      documentUnavailableReason: switch (_notarizedFetchState) {
        _NotarizedFetchState.idle ||
        _NotarizedFetchState.fetching => context.l10n.vidDocumentPreparing,
        _NotarizedFetchState.ready => null,
        _NotarizedFetchState.failed => FailureCopy.of(
          context.l10n,
          _notarizedFetchFailure!,
        ).body,
      },
      // **No retry for a refusal retrying cannot fix** (`PAL-20`). `FailureRecovery`
      // already draws this line everywhere else in the app (`QErrorView`'s own three
      // endings): `contactSupport` is what a named 403 — the session-fee gate, or a
      // certified-true-copy code if that gate is ever reinstated — maps to, and asking
      // the server again gets the identical refusal.
      onRetryDocument:
          _notarizedFetchState == _NotarizedFetchState.failed &&
              _notarizedFetchFailure!.recovery != FailureRecovery.contactSupport
          ? () => _retryNotarizedDocument(_documentFileId!)
          : null,
      // **Every document of the act, where there is more than one** (MUL-6).
      sealedDocuments: _sealedDocumentRows(context.l10n),
      // **Whichever signature is actually owed** (`WN-218`). The act has two, and the
      // server says which one is next: the document while it is this signer's turn, then
      // the notarial book entry once it has one waiting. Nothing is offered while the
      // document is waiting on somebody else — that is the server's own answer, not a
      // guess, which is what separates it from the gate `WN-210` had to remove.
      onSign: switch (_journey) {
        final SigningJourney j when j.canSignBookEntry => _openBookEntry,
        final SigningJourney j when j.needsAcknowledgement && !_reconciling =>
          _openAttestation,
        final SigningJourney j when j.canSignDocument && !_reconciling =>
          _openSigning,
        _ => null,
      },
      // **Which document is being signed, in a session carrying several** (`WN-294`).
      // Empty for the ordinary one-document appointment, where the list would be chrome
      // around a fact nobody needs told.
      documentQueue: _documentRows(),
      // The acknowledgement keeps the same label as signing on purpose: it is not a
      // separate errand the user chose, it is the first screen of the one they did.
      signActionLabel: _journey.canSignBookEntry
          ? context.l10n.enbOpen
          : context.l10n.vidSignNow,
      onViewDocument:
          _journey.stage == SigningStage.complete && _journey.notarizedPdfReady
          ? () => unawaited(_readNotarizedDocument())
          : null,
      onDownloadDocument:
          _journey.stage == SigningStage.complete && _journey.notarizedPdfReady
          ? () => unawaited(_downloadNotarizedDocument())
          : null,
      documentDownloaded: _documentDownloaded,
      signingStatus: _signingStatusLine(context.l10n).text,
      signingStatusIsError: _signingStatusLine(context.l10n).isError,
      signing: _attestationOpen
          ? SigningAttestationSheet(
              attestation: _attestation,
              isBusy: _attestationBusy,
              failure: _attestationFailure,
              // **Returned, not `unawaited`.** `_attestationBusy` is set in a `setState`,
              // which disables the control on the *next* frame — so two taps inside one
              // frame both recorded the acknowledgment. `QSingleTap` refuses the second
              // in the same frame, which is the only thing that can.
              onConfirm: () => _confirmAttestation(),
              onClose: () => setState(() => _attestationOpen = false),
            )
          : _signingOpen
          ? SessionSigningSheet(
              page: _signPage,
              refusal: _signRefusal,
              isBusy: _signingBusy,
              // The page's own ending, not a tap: no control is held open for it.
              onFinished: () => unawaited(_onSigningFinished()),
              onClose: () => _onSigningDismissed(),
            )
          : _bookOpen
          ? EnbBookSigningSheet(
              status: _enb,
              isBusy: _bookBusy,
              failure: _bookFailure,
              // The notarial book entry, guarded the same way and for the same reason:
              // `_bookBusy` arrives a frame late, and this writes the register.
              onSign: (String requestId, QSignature? signature) =>
                  _submitBookEntry(requestId, signature),
              onClose: () => setState(() => _bookOpen = false),
            )
          : null,
      onCloseChat: () => setState(() => _chatOpen = false),
      appointmentTitle: widget.appointmentId == null
          ? null
          : ref
                .watch(sessionAppointmentProvider(widget.appointmentId!))
                .value
                ?.title,
      isGuest: widget.ticket?.participantRole == 'guest',
      people: <SessionPerson>[
        for (final VideoParticipant p in <VideoParticipant>[
          ?_room.local,
          ..._room.remotes,
        ])
          SessionPerson(
            name: p.name.trim().isEmpty ? 'Participant' : p.name,
            isYou: p.isLocal,
            isNotary: p.isLocal && _isEnp,
            isMuted: p.isMuted,
          ),
      ],
      notice: switch (_actionsId) {
        final String id when _extends => _extensionSection(id, isNotice: true),
        _ => null,
      },
      moreSections: _moreSections(),
      onOpenChat: widget.ticket == null
          ? null
          : () => setState(() {
              _chatOpen = true;
              // Opening is reading: the count is about what arrived unseen.
              _unread = 0;
            }),
      chat: _chatOpen
          ? SessionChatPanel(
              messages: _messages,
              selfUserId: _room.local?.identity ?? '',
              isSending: _sending,
              failedToSend: _sendFailed,
              onSend: _send,
              onClose: () => setState(() => _chatOpen = false),
            )
          : null,
      selfView: _room.local?.hasVideo == true
          ? ParticipantVideo(participant: _room.local!)
          : null,
      hasCamera: _room.hasCamera,
      hasMicrophone: _room.hasMicrophone,
      // Offered only when there is video to give up: an audio-only session cannot fall
      // back to audio only, and a camera this device does not have is not a lever.
      onSwitchToAudioOnly: _room.hasCamera && _state.isCameraOn
          ? () => unawaited(_videoRoom.setCamera(on: false))
          : null,
      // **Absent, never disabled, where the platform cannot do it** (`WN-229`, `WN-089`).
      canShareScreen: ScreenShareSupport.isAvailable,
    ),
  );
}
