import 'dart:async';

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
import 'package:mobile/features/session/data/socket_session_events.dart';
import 'package:mobile/features/session/data/device_lobby_probes.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/session/presentation/widgets/session_chat_panel.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';

part 'notarial_session_route.g.dart';

/// Keeps the screen awake for the session (FR-VID-08).
@Riverpod(keepAlive: true)
WakeLock wakeLock(Ref ref) => const DeviceWakeLock();

/// Records the SEC-08 acknowledgement of the recording disclosure.
@Riverpod(keepAlive: true)
RecordingDisclosureRecorder recordingDisclosureRecorder(Ref ref) =>
    const UnavailableRecordingDisclosureRecorder();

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
    readToken: () async =>
        (await ref.read(tokenStoreProvider).read())?.accessToken,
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

/// The session's server side (WIR-17). Reachable because of BEN-1.
@Riverpod(keepAlive: true)
SessionRuntime sessionRuntime(Ref ref) =>
    HttpSessionRuntime(ref.watch(dioProvider));

/// VID-2's route — the live session (FR-VID-04..10).
class NotarialSessionRoute extends ConsumerStatefulWidget {
  const NotarialSessionRoute({
    super.key,
    this.notaryName,
    this.ticket,
    this.appointmentId,
  });

  final String? notaryName;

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

  @override
  ConsumerState<NotarialSessionRoute> createState() =>
      _NotarialSessionRouteState();
}

class _NotarialSessionRouteState extends ConsumerState<NotarialSessionRoute> {
  NotarialSessionState _state = const NotarialSessionState();
  bool _available = true;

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

  @override
  void initState() {
    super.initState();
    // Touched here so the `late` fields resolve while the element is alive, rather than
    // on first use — which for two of them would be inside `dispose`.
    _wakeLock;
    _events;
    _videoRoom;
    _start();
  }

  /// Stops listening to the room when the screen goes.
  StreamSubscription<VideoRoomState>? _video;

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
    await _videoRoom.connect(ticket);
    if (mounted) _onRoomChanged(_videoRoom.state);
  }

  /// Maps the room's phase onto the one VID-2's screen already draws.
  ///
  /// **`failed` is not `ended`.** A session that could not be joined has not concluded, and
  /// telling a user their notarisation is over when the network dropped would send them
  /// away from an appointment that is still waiting for them (FR-VID-04).
  void _onRoomChanged(VideoRoomState room) {
    if (!mounted) return;
    setState(() {
      _available = room.phase != VideoPhase.failed;
      _state = _state.copyWith(
        phase: switch (room.phase) {
          VideoPhase.reconnecting => ConnectionPhase.reconnectingSelf,
          VideoPhase.disconnected => ConnectionPhase.ended,
          // **Two different empty rooms** (`WN-202`). Nobody has ever been here — the
          // notary has not joined — or someone was and is gone. The old mapping sent both
          // to `waitingForNotary`, whose copy reads "Your notary's connection dropped", so
          // a user whose notary simply had not arrived was told about an incident that
          // never happened. The comment here claimed that was "exactly what it says". It
          // was not; I had not read the string.
          VideoPhase.connected
              when room.remotes.isEmpty && !room.hasSeenAnyone =>
            ConnectionPhase.notaryNotJoinedYet,
          VideoPhase.connected when room.remotes.isEmpty =>
            ConnectionPhase.waitingForNotary,
          VideoPhase.connected => ConnectionPhase.connected,
          VideoPhase.idle ||
          VideoPhase.connecting ||
          VideoPhase.failed => _state.phase,
        },
        isMicrophoneOn: room.isMicrophoneOn,
        isCameraOn: room.isCameraOn,
        isSpeakerOn: room.isSpeakerOn,
      );
      _room = room;
      // Sharing stopped: forget the swap, so the next shared screen is shown rather than
      // silently suppressed by a preference the user set minutes ago.
      if (room.sharingScreen == null) _preferCamera = false;
    });
  }

  VideoRoomState _room = const VideoRoomState();

  /// The session's messages, oldest first (`WN-205`).
  List<SessionMessage> _messages = const <SessionMessage>[];
  StreamSubscription<SessionMessage>? _chatFeed;
  bool _chatOpen = false;
  bool _sending = false;
  bool _sendFailed = false;

  /// Messages that arrived while the panel was closed.
  int _unread = 0;

  /// Signing (`WN-211`).
  String? _documentFileId;
  String? _signUrl;
  String? _signRefusal;
  bool _signingOpen = false;
  bool _signingBusy = false;

  /// True when the user has chosen the camera over a shared screen (`WN-204`).
  ///
  /// **Reset whenever sharing stops**, so a screen that starts again after the user swapped
  /// away still takes the stage. The default is the document, every time it appears: that
  /// is the thing they are being asked to sign.
  bool _preferCamera = false;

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
      }
    } on Object {
      // The status could not be read. The screen keeps what it has rather than declaring
      // an outcome it does not know.
    }
  }

  @override
  void dispose() {
    // Not awaited: `dispose` cannot be async, and a lock left held is worse than one
    // released a frame late.
    unawaited(_video?.cancel());
    unawaited(_chatFeed?.cancel());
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
    try {
      final AppointmentSigning read = await ref
          .read(ienSigningReaderProvider)
          .read(id);
      if (mounted) setState(() => _documentFileId = read.documentFileId);
    } on Object catch (error) {
      // **Says so** (`WN-212`). This catch was silent, so reading the wrong field looked
      // exactly like a session with nothing to sign, and the button's absence had no
      // explanation anywhere. A session whose document cannot be read still offers no
      // signing — WN-089 — but it no longer does it quietly.
      QDiagnostics.debugPrint('[signing] could not read the document: $error');
    }
  }

  /// Asks the server to open this signer's link.
  ///
  /// The email is read from the profile **at this moment and not kept**: `Session` stores
  /// tokens and an expiry and deliberately no address, and `initiate-signing` validates it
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
      _signUrl = null;
    });
    try {
      final String email = (await ref.read(profileClientProvider).me()).email;
      final String link = await ref
          .read(ienSigningClientProvider)
          .openSigningLink(meetingId: id, documentId: doc, email: email);
      if (mounted) setState(() => _signUrl = link);
    } on Object catch (error) {
      // The shell's approved copy for whatever it made of the refusal (FND-6). The
      // server's own sentences are more specific — "wait for earlier signers", "you have
      // already signed" — and surfacing them raw is what FND-6 exists to prevent. Owed: a
      // stable code for the turn refusal, which could carry approved copy of its own.
      if (mounted) {
        setState(
          () => _signRefusal = FailureCopy.of(
            l10n,
            FailureMapper.map(error),
          ).body,
        );
      }
    } finally {
      if (mounted) setState(() => _signingBusy = false);
    }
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
    if (_room.remotes.isEmpty) return null;
    return ParticipantVideo(participant: _room.remotes.first);
  }

  /// The tile beside it — whichever of the two is not on the stage. Null when nobody is
  /// sharing, because a tile that duplicates the main view is noise.
  Widget? get _secondaryView {
    final VideoParticipant? sharer = _sharer;
    if (sharer == null) return null;
    return _showingScreenShare
        ? ParticipantVideo(participant: sharer)
        : ParticipantVideo(participant: sharer, showScreenShare: true);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: NotarialSessionScreen(
      state: _state,
      notaryName: widget.notaryName ?? '',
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
      onRejoin: () => context.go(AppRoutes.sessionLobby),
      onDone: () => context.go(AppRoutes.documents),
      // The notary's tile. Null while nobody else is in the room, which is the state the
      // screen already draws as waiting rather than as a blank rectangle.
      video: _mainView,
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
      // Offered only once the notary has started signing and a document is known.
      // Offered whenever this session has a document. Whether it is this signer's turn
      // is the server's to answer, and the sheet shows its answer (`WN-211`).
      onSign: _documentFileId == null ? null : _openSigning,
      signing: _signingOpen
          ? SessionSigningSheet(
              signUrl: _signUrl,
              refusal: _signRefusal,
              isBusy: _signingBusy,
              onClose: () => setState(() => _signingOpen = false),
            )
          : null,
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
    ),
  );
}
