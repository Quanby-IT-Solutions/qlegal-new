import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/session/data/session_runtime.dart';

/// Where a session has got to — `SessionStatusEnum`.
enum RemoteSessionStatus {
  scheduled('scheduled'),
  active('active'),
  completed('completed'),
  cancelled('cancelled'),

  /// A value this build does not know. **Never treated as live**: showing a session as
  /// running because its status was unrecognised is how a user sits in an empty room.
  unrecognised('');

  const RemoteSessionStatus(this.wireName);

  final String wireName;

  bool get isLive => this == RemoteSessionStatus.active;

  /// Whether the notary has ended it. `cancelled` counts — from the user's side both mean
  /// the session is over and nothing more will happen in it.
  bool get isOver =>
      this == RemoteSessionStatus.completed ||
      this == RemoteSessionStatus.cancelled;

  static RemoteSessionStatus fromWire(String? value) {
    for (final RemoteSessionStatus status in values) {
      if (status != RemoteSessionStatus.unrecognised &&
          status.wireName == value) {
        return status;
      }
    }
    return RemoteSessionStatus.unrecognised;
  }
}

/// The server's view of the session (`NotarialSessionSchema`).
class RemoteSessionState {
  const RemoteSessionState({
    required this.id,
    required this.status,
    this.roomName,
    this.startedAt,
    this.endedAt,
    this.hasRecording = false,
  });

  final String id;
  final RemoteSessionStatus status;
  final String? roomName;
  final DateTime? startedAt;
  final DateTime? endedAt;

  /// Whether a recording exists. **Not whether one is running** — `recordingUrl` is set
  /// once the file is finalised, which happens after the session ends.
  final bool hasRecording;

  static RemoteSessionState? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    final Object? url = json['recordingUrl'];
    return RemoteSessionState(
      id: id,
      status: RemoteSessionStatus.fromWire(json['status'] as String?),
      roomName: json['livekitRoomName'] as String?,
      startedAt: DateTime.tryParse(json['startedAt'] as String? ?? ''),
      endedAt: DateTime.tryParse(json['endedAt'] as String? ?? ''),
      hasRecording: url is String && url.isNotEmpty,
    );
  }
}

/// What happened when recording was asked for.
///
/// The server answers with a reason word rather than a bare boolean, and they are kept
/// apart: *not configured in this environment* and *the session already ended* are both
/// "no recording", and only one of them is worth telling an operator about.
enum RecordingOutcome {
  started,
  alreadyRunning,
  notConfigured,
  sessionOver,
  failed;

  bool get isRecording =>
      this == RecordingOutcome.started ||
      this == RecordingOutcome.alreadyRunning;

  static RecordingOutcome fromWire(
    String? reason, {
    required bool active,
  }) => switch (reason) {
    'started' => RecordingOutcome.started,
    'already_active' => RecordingOutcome.alreadyRunning,
    'not_configured' => RecordingOutcome.notConfigured,
    'ended' || 'finalized' => RecordingOutcome.sessionOver,
    'failed' => RecordingOutcome.failed,
    // No reason given. The boolean is the only thing left, and an absent reason is not
    // a licence to claim success.
    _ => active ? RecordingOutcome.alreadyRunning : RecordingOutcome.failed,
  };
}

/// One in-session message (`SessionChatMessageSchema`).
class SessionMessage {
  const SessionMessage({
    required this.id,
    required this.senderId,
    required this.senderName,
    required this.body,
    required this.sentAt,
  });

  final String id;
  final String senderId;
  final String senderName;
  final String body;
  final DateTime sentAt;

  static SessionMessage? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? body = json['body'];
    if (id is! String || id.isEmpty) return null;
    if (body is! String || body.isEmpty) return null;
    return SessionMessage(
      id: id,
      senderId: json['senderUserId'] as String? ?? '',
      senderName: json['senderName'] as String? ?? '',
      body: body,
      // Falls back to the epoch rather than to "now": a message with an unreadable time
      // sorted as the newest would put itself above messages that came after it.
      sentAt:
          DateTime.tryParse(json['createdAt'] as String? ?? '') ??
          DateTime.fromMillisecondsSinceEpoch(0),
    );
  }
}

/// The live session's server side (WIR-17, FR-VID-04..10).
abstract interface class SessionRuntime {
  /// Where the session has got to, asked on demand.
  ///
  /// **Not polled.** Polling would show a notary who left two minutes ago, which in a
  /// legal proceeding is worse than showing nothing — the reason `SessionEvents` refuses
  /// rather than polls, and the reason WIR-18 exists.
  Future<RemoteSessionState> state(String sessionRoomId);

  /// Starts server-side recording, **only** with a receipt proving the disclosure was
  /// acknowledged and stored (SEC-08).
  Future<RecordingOutcome> startRecording(
    String sessionRoomId, {
    required DisclosureReceipt acknowledgement,
  });

  Future<List<SessionMessage>> messages(String sessionRoomId);

  Future<SessionMessage> sendMessage(String sessionRoomId, String body);
}

/// The shipped implementation (WIR-17). Reachable because of BEN-1.
class HttpSessionRuntime implements SessionRuntime {
  const HttpSessionRuntime(this._dio);

  final Dio _dio;

  static String sessionEndpoint(String id) =>
      '${ApiConstants.versionedUrl}/sessions/$id';
  static String recordingStartEndpoint(String id) =>
      '${sessionEndpoint(id)}/recording/start';
  static String messagesEndpoint(String id) =>
      '${sessionEndpoint(id)}/messages';

  @override
  Future<RemoteSessionState> state(String sessionRoomId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      sessionEndpoint(sessionRoomId),
    );
    final Object? body = response.data;
    final RemoteSessionState? state = body is Map<String, Object?>
        ? RemoteSessionState.fromJson(body)
        : null;
    // A session the app cannot describe is not one it may draw as live.
    if (state == null) throw FailureMapper.of(FailureKind.server);
    return state;
  }

  /// Starts recording.
  ///
  /// **The receipt is the gate, and it is a type rather than a flag.** SEC-08 requires the
  /// acknowledgement to be *recorded*, and the way that requirement usually fails is a
  /// boolean set by the screen that showed the notice rather than by the store that kept
  /// it. Only [RecordingDisclosureRecorder.record] can produce a [DisclosureReceipt], so a
  /// consent that could not be stored cannot be presented here.
  @override
  Future<RecordingOutcome> startRecording(
    String sessionRoomId, {
    required DisclosureReceipt acknowledgement,
  }) async {
    if (acknowledgement.appointmentId.isEmpty) {
      throw FailureMapper.of(FailureKind.validation);
    }
    final Response<Object?> response = await _dio.post<Object?>(
      recordingStartEndpoint(sessionRoomId),
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    return RecordingOutcome.fromWire(
      body['reason'] as String?,
      active: body['recordingActive'] == true,
    );
  }

  @override
  Future<List<SessionMessage>> messages(String sessionRoomId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      messagesEndpoint(sessionRoomId),
    );
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?> ? body['data'] : body;
    if (rows is! List) return const <SessionMessage>[];
    return rows
        .whereType<Map<String, Object?>>()
        .map(SessionMessage.fromJson)
        .nonNulls
        .toList()
      // Oldest first: a conversation read bottom-up is not a conversation.
      ..sort(
        (SessionMessage a, SessionMessage b) => a.sentAt.compareTo(b.sentAt),
      );
  }

  @override
  Future<SessionMessage> sendMessage(String sessionRoomId, String body) async {
    final String trimmed = body.trim();
    // The server's own bounds (`SendSessionChatInputSchema`), checked here so an empty or
    // over-long message is a disabled control rather than a rejected request.
    if (trimmed.isEmpty || trimmed.length > messageMaxLength) {
      throw FailureMapper.of(FailureKind.validation);
    }
    final Response<Object?> response = await _dio.post<Object?>(
      messagesEndpoint(sessionRoomId),
      data: <String, Object?>{'body': trimmed},
    );
    final Object? data = response.data;
    final SessionMessage? sent = data is Map<String, Object?>
        ? SessionMessage.fromJson(data)
        : null;
    // A message the server accepted but the app cannot read would vanish from the
    // conversation the user is having.
    if (sent == null) throw FailureMapper.of(FailureKind.server);
    return sent;
  }

  static const int messageMaxLength = 4000;
}

/// Used where the session must not be reached. Refuses.
class UnavailableSessionRuntime implements SessionRuntime {
  const UnavailableSessionRuntime();

  @override
  Future<RemoteSessionState> state(String sessionRoomId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<RecordingOutcome> startRecording(
    String sessionRoomId, {
    required DisclosureReceipt acknowledgement,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<List<SessionMessage>> messages(String sessionRoomId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<SessionMessage> sendMessage(String sessionRoomId, String body) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
