import 'dart:async';

import 'package:socket_io_client/socket_io_client.dart' as io;

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/session/data/session_runtime.dart';

/// Whether the live channel is actually live.
///
/// **Its own state, shown to the user.** WIR-18's third criterion is that the app must not
/// quietly fall back to polling when the socket drops: a stale view in a legal proceeding
/// is worse than an honest disconnected one, so the disconnection is a thing the screen
/// says rather than a thing it hides.
enum LiveChannelState {
  /// Never connected — the socket could not be reached at all.
  unavailable,
  connecting,
  live,

  /// Dropped, and trying again with backoff.
  reconnecting;

  bool get isLive => this == LiveChannelState.live;
}

/// The `/events` gateway's own event names.
///
/// Transcribed from the gateway's emits. Kept as constants rather than typed inline: a
/// misspelling in a string literal is a subscription that silently never fires, which is
/// indistinguishable from a server that never emitted.
abstract final class LiveEvents {
  static const String joinSession = 'join-session';
  static const String leaveSession = 'leave-session';
  static const String joined = 'ws:joined';
  static const String error = 'ws:error';

  static const String recordingNotice = 'session:recording-notice';
  static const String meetingPaused = 'session:meeting-paused';
  static const String meetingResumed = 'session:meeting-resumed';
  static const String sessionChat = 'session:chat';
  static const String appointmentUpdated = 'appointments:updated';
  static const String directMessage = 'dm:message';

  /// The signing order on a meeting document moved (`WN-218`).
  ///
  /// Emitted by `meeting-signers.service.ts` to every participant and to the session room.
  /// Without it the app learned that its turn had arrived only when the user thought to
  /// try — which for a signer waiting on two others is a screen that never changes.
  static const String meetingSigningUpdated = 'session:meeting-signing-updated';

  /// The notarial book phase moved: opened, an entry signed, completed (`WN-218`).
  ///
  /// Emitted by `meeting-enb-signing.service.ts`. This is how a signer learns the notary
  /// has opened the book, which is otherwise invisible from the client side.
  static const String enbSigning = 'session:enb-signing';

  /// The booking client shared a document into the session (CON-10).
  ///
  /// Emitted to the lawyer by `linkPrincipalMeetingDocument` in `appointments.service.ts` as
  /// `{appointmentId, fileObjectId, uploadedByUserId}`, after the file is linked. Without
  /// it the lawyer's list would show the document only after leaving and reopening it.
  static const String meetingDocumentAdded =
      'appointments:meeting-document-added';

  /// A REN meeting's booked end moved: the notary added a block (FLOW-4). Emitted to the
  /// client and the notary by `sessions.service.ts` and `appointments.service.ts`.
  static const String meetingTimeBlock = 'session:meeting-time-block';

  /// The notary ended the meeting; sent to everyone still in the room.
  static const String sessionEnded = 'session:ended';

  /// A document was taken off the meeting.
  static const String meetingDocumentRemoved =
      'appointments:meeting-document-removed';
}

/// A document removed from a meeting, from `appointments:meeting-document-removed`.
typedef RemovedDocument = ({String appointmentId, String fileObjectId});

/// A pause or resume: [pausedAt] is null once resumed, and [endsAt] is the meeting's
/// end as the server now has it, paused time added.
typedef MeetingPause = ({DateTime? pausedAt, DateTime? endsAt});

/// The realtime session channel over Socket.IO (WIR-18, INT-05, FR-VID-05).
///
/// The gateway's handshake resolves the session with the **same `getSession` call** the
/// HTTP layer uses, so whatever authenticates HTTP authenticates it too — the same
/// `Session.authHeaders` (bearer, and the cookie on a backend without BEN-1) are sent as
/// handshake headers rather than as a query parameter, which would put a session
/// capability in server access logs (SEC-03).
class SocketSessionEvents implements SessionEvents {
  SocketSessionEvents({
    required Future<Map<String, String>> Function() readHeaders,
    io.Socket Function(String url, Map<String, Object?> options)? connect,
  }) : _readHeaders = readHeaders,
       _connect = connect ?? _defaultConnect;

  /// The session's credential headers (`Session.authHeaders`), read at connect time.
  final Future<Map<String, String>> Function() _readHeaders;
  final io.Socket Function(String url, Map<String, Object?> options) _connect;

  static io.Socket _defaultConnect(String url, Map<String, Object?> options) =>
      io.io(url, options);

  /// Messages as they arrive (`WN-205`). Broadcast, so the screen can subscribe and
  /// unsubscribe without closing the channel for anyone else.
  final StreamController<SessionMessage> _chat =
      StreamController<SessionMessage>.broadcast();

  final StreamController<String> _documentAdded =
      StreamController<String>.broadcast();

  final StreamController<MeetingTimeBlock> _timeBlocks =
      StreamController<MeetingTimeBlock>.broadcast();

  final StreamController<RemovedDocument> _documentRemoved =
      StreamController<RemovedDocument>.broadcast();

  final StreamController<MeetingPause> _pauses =
      StreamController<MeetingPause>.broadcast();

  Stream<RemovedDocument> get documentRemoved => _documentRemoved.stream;

  Stream<MeetingPause> get meetingPauses => _pauses.stream;

  final StreamController<SessionEvent> _events =
      StreamController<SessionEvent>.broadcast();
  final StreamController<LiveChannelState> _states =
      StreamController<LiveChannelState>.broadcast();

  io.Socket? _socket;
  String? _roomId;
  String? _userId;
  LiveChannelState _state = LiveChannelState.unavailable;

  /// The namespace, and the path the gateway serves it on.
  /// The realtime namespace, built from the API **origin** rather than its base URL.
  ///
  /// **`baseUrl` ends in `/api`, and Socket.IO reads a URI's path as the namespace**
  /// (`WN-151`). `'$baseUrl/events'` therefore asked for `/api/events`, and the gateway
  /// declares `namespace: '/events'` at the root — so every connection was refused as an
  /// unknown namespace. Verified against the running server: `/socket.io/` handshakes with
  /// `200`, `/api/socket.io/` is a `404`.
  ///
  /// The origin is the same derivation `ApiConstants.passwordResetRedirect` already uses,
  /// two lines from where this went wrong.
  static String get namespaceUrl =>
      '${Uri.parse(ApiConstants.baseUrl).origin}/events';

  @override
  Stream<SessionEvent> get events => _events.stream;

  @override
  Stream<SessionMessage> get chat => _chat.stream;

  @override
  Stream<String> get documentAdded => _documentAdded.stream;

  @override
  Stream<MeetingTimeBlock> get meetingTimeBlocks => _timeBlocks.stream;

  /// The channel's own health, for the screen that must say when it is not live.
  Stream<LiveChannelState> get channelState => _states.stream;

  LiveChannelState get state => _state;

  /// Connects and joins the session room.
  ///
  /// Throws when there is no credential: an unauthenticated handshake is disconnected by the
  /// gateway, and reporting a connection that will be dropped a moment later would show a
  /// live view that is not live.
  @override
  Future<void> connect(String roomName) async {
    final Map<String, String> headers = await _readHeaders();
    if (headers.isEmpty) {
      throw FailureMapper.of(FailureKind.unauthorized);
    }

    _roomId = roomName;
    _emitState(LiveChannelState.connecting);

    final io.Socket socket = _connect(namespaceUrl, <String, Object?>{
      'path': '/socket.io',
      'transports': <String>['websocket'],
      // Explicit, so a connect that races the token read cannot happen.
      'autoConnect': false,
      // Headers, never a query parameter: a query string lands in access logs, and these
      // are session capabilities (SEC-03). The cookie travels too (MQA-5 F1): the
      // deployed backend disconnects a bearer-only handshake.
      'extraHeaders': headers,
      // Backoff rather than a tight loop — the failure this guards against is correlated,
      // exactly as `NetworkPolicy`'s jitter does for HTTP.
      'reconnection': true,
      'reconnectionDelay': reconnectionDelay.inMilliseconds,
      'reconnectionDelayMax': reconnectionDelayMax.inMilliseconds,
      'randomizationFactor': 0.5,
    });
    _socket = socket;

    // **This channel used to fail without a word** (`WN-207`). It has three ways to go
    // wrong — the transport, the gateway's own auth, and room membership — and reported
    // none of them, so "chat isn't live" was indistinguishable from "chat is broken". The
    // room id is logged; the token never is (SEC-03).
    socket
      ..onConnect((Object? _) {
        QDiagnostics.debugPrint('[socket] connected, joining $roomName');
        _emitState(LiveChannelState.live);
        socket.emit(LiveEvents.joinSession, <String, Object?>{
          'roomId': roomName,
        });
      })
      ..on('ws:joined', (Object? data) {
        QDiagnostics.debugPrint('[socket] joined: $data');
      })
      ..onDisconnect((Object? _) {
        QDiagnostics.debugPrint('[socket] disconnected');
        _emitState(LiveChannelState.reconnecting);
      })
      ..onConnectError((Object? error) {
        QDiagnostics.debugPrint('[socket] could not connect: $error');
        _emitState(LiveChannelState.unavailable);
      })
      // The gateway's own error channel, not the transport's. `unauthenticated` and
      // `session_forbidden` mean this client will never receive this room's events, so
      // the screen must stop claiming a live view — every other code is one bad message,
      // not a dead channel.
      ..on(LiveEvents.error, (Object? data) {
        final Object? code = data is Map ? data['code'] : null;
        QDiagnostics.debugPrint('[socket] gateway refused: $code');
        if (code == 'unauthenticated' || code == 'session_forbidden') {
          _emitState(LiveChannelState.unavailable);
        }
      })
      ..on(LiveEvents.meetingPaused, (Object? data) {
        if (!accepts(data)) return;
        _addPause(data, paused: true);
        _handle(data, SessionEvent.notaryDropped);
      })
      ..on(LiveEvents.meetingResumed, (Object? data) {
        if (!accepts(data)) return;
        _addPause(data, paused: false);
        _handle(data, SessionEvent.notaryJoined);
      })
      // `acknowledged` changes nothing about whether the room is being recorded.
      ..on(LiveEvents.recordingNotice, (Object? data) {
        switch (data is Map ? data['status'] : null) {
          case 'started':
            _handle(data, SessionEvent.recordingStarted);
          case 'stopped':
            _handle(data, SessionEvent.recordingStopped);
        }
      })
      ..on(
        LiveEvents.sessionEnded,
        (Object? data) => _handle(data, SessionEvent.sessionEnded),
      )
      ..on(LiveEvents.meetingDocumentRemoved, (Object? data) {
        if (data is! Map) return;
        final Object? appointment = data['appointmentId'];
        final Object? file = data['fileObjectId'];
        if (appointment is String &&
            file is String &&
            !_documentRemoved.isClosed) {
          _documentRemoved.add((
            appointmentId: appointment,
            fileObjectId: file,
          ));
        }
      })
      // Both signing events collapse to one nudge: the response to either is to re-read
      // the roster and the book phase from the server, which owns both answers.
      ..on(
        LiveEvents.meetingSigningUpdated,
        (Object? data) => _handle(data, SessionEvent.signingChanged),
      )
      ..on(
        LiveEvents.enbSigning,
        (Object? data) => _handle(data, SessionEvent.signingChanged),
      )
      ..on(
        LiveEvents.appointmentUpdated,
        (Object? data) => _handleAppointment(data),
      )
      // The client shared a document (CON-10). The payload names the appointment; the
      // screen compares it with its own, because this socket also hears about others.
      ..on(LiveEvents.meetingDocumentAdded, (Object? data) {
        final Object? id = data is Map ? data['appointmentId'] : null;
        if (id is String && id.isNotEmpty && !_documentAdded.isClosed) {
          _documentAdded.add(id);
        }
      })
      ..on(LiveEvents.meetingTimeBlock, (Object? data) {
        final MeetingTimeBlock? block = MeetingTimeBlock.fromJson(data);
        if (block != null && !_timeBlocks.isClosed) _timeBlocks.add(block);
      })
      // **`session:chat` was declared and never subscribed** (`WN-205`). The event name
      // sat in `LiveEvents` from the start; nothing listened, so a message the notary
      // typed reached the device and was dropped on the floor.
      ..on(LiveEvents.sessionChat, (Object? data) {
        if (data is! Map) return;
        final SessionMessage? message = SessionMessage.fromJson(
          Map<String, Object?>.from(data),
        );
        // An unreadable payload is not a message. Emitting a blank one would put an empty
        // bubble in a legal proceeding's transcript.
        QDiagnostics.debugPrint(
          '[socket] chat message ${message == null ? 'unreadable' : message.id}',
        );
        if (message != null && !_chat.isClosed) _chat.add(message);
      });

    socket.connect();
  }

  @override
  Future<void> disconnect() async {
    final io.Socket? socket = _socket;
    if (socket != null && _roomId != null) {
      socket.emit(LiveEvents.leaveSession, <String, Object?>{
        'roomId': _roomId,
      });
    }
    socket?.dispose();
    _socket = null;
    _roomId = null;
    _emitState(LiveChannelState.unavailable);
  }

  /// Whose events this client will act on.
  ///
  /// The gateway's `emitToUserScoped` already rejects cross-user emits and records the
  /// attempt. This is the second half of that: **an event addressed to somebody else is
  /// dropped here too.** Two independent checks, because a client that trusts the server's
  /// addressing is one server bug away from showing one user another's session.
  void trustOnly(String userId) => _userId = userId;

  static const Duration reconnectionDelay = Duration(seconds: 1);
  static const Duration reconnectionDelayMax = Duration(seconds: 10);

  void _emitState(LiveChannelState next) {
    if (_state == next) return;
    _state = next;
    if (!_states.isClosed) _states.add(next);
  }

  /// Whether a payload is addressed to this user and this room.
  bool accepts(Object? data) {
    if (data is! Map) return true;
    final Object? userId = data['userId'];
    if (_userId != null && userId is String && userId != _userId) return false;
    final Object? room = data['sessionRoomId'] ?? data['roomId'];
    if (_roomId != null && room is String && room != _roomId) return false;
    return true;
  }

  void _addPause(Object? data, {required bool paused}) {
    DateTime? read(String key) => data is Map && data[key] is String
        ? DateTime.tryParse(data[key] as String)
        : null;
    if (_pauses.isClosed) return;
    _pauses.add((
      pausedAt: paused ? read('pausedAt') ?? DateTime.now() : null,
      endsAt: read('meetingEndsAt'),
    ));
  }

  void _handle(Object? data, SessionEvent event) {
    if (!accepts(data)) return;
    if (!_events.isClosed) _events.add(event);
  }

  /// An appointment update that says the session is over ends it here too.
  void _handleAppointment(Object? data) {
    if (!accepts(data)) return;
    final Object? status = data is Map ? data['status'] : null;
    if (status == 'ended' || status == 'cancelled') {
      if (!_events.isClosed) _events.add(SessionEvent.sessionEnded);
    }
  }

  /// Releases both streams. Separate from [disconnect], which a screen calls on every
  /// exit — closing the streams there would make the object single-use.
  Future<void> dispose() async {
    await disconnect();
    await _events.close();
    await _chat.close();
    await _documentAdded.close();
    await _timeBlocks.close();
    await _documentRemoved.close();
    await _pauses.close();
    await _states.close();
  }
}
