import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/features/messages/data/dm_events.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/notifications/domain/record_alerts.dart';

/// Tells the user a message arrived, wherever they are in the app (NOT-1, `WN-150`).
///
/// **And, since 2026-10-06, that a session, document or identity check moved.** Sean asked
/// for every switch on the notification settings screen to have something behind it; the
/// server already emits those moments to the same user room, so the same connection hears
/// them. Which events, and when each is news, is `recordAlertFor`'s.
///
/// **Why this exists separately from `SocketSessionEvents`.** That class joins a notarial
/// session's room and reports what happens inside it, so it only hears anything while the
/// user is in a session. The backend emits `dm:conversation-updated` with
/// `emitToUser(participantId, …)`, and its gateway calls `client.join(userRoom(userId))` on
/// connect — so a client that merely connects, joining no room at all, receives every
/// message addressed to its user. That is the whole mechanism, and it needs no push
/// credentials: `INT-08` is required to reach a **closed** app, not a running one.
///
/// **What it deliberately does not carry.** The event's `lastMessagePreview` is not put in
/// the notification. `PushPayload.lockScreen` redacts to the app name and a neutral
/// sentence because a preview "tells everyone in the jeepney what the user is doing"
/// (FR-NOT-06) — and a preview that only appears when unlocked would still have been sent
/// to the OS, where the app no longer controls it. The notification says a message arrived;
/// the message is in the app.
///
/// **It is also QChat's live channel** (QC-2): an open thread hears its messages through
/// [messagesIn] on this same connection.
class MessageAlerts implements DmEvents {
  MessageAlerts({
    required PushDelivery delivery,
    required Future<Map<String, String>> Function() readHeaders,
    required LockScreenPreview Function() redactedPreview,
    required PushPayload Function(String conversationId, DateTime at)
    buildPayload,
    required Future<bool> Function(String conversationId) isUnread,
    void Function(String conversationId)? onConversationUpdated,
    Future<PushPayload?> Function(String event, Object? data, DateTime at)?
    buildRecordPayload,
    LockScreenPreview Function()? recordPreview,
    void Function(String event)? onRecordUpdated,
    void Function(PushPayload payload)? announceSession,
    io.Socket Function(String uri, Map<String, Object?> options)? connect,
    DateTime Function()? now,
    bool Function()? isForeground,
  }) : _delivery = delivery,
       _isForeground = isForeground ?? _bindingSaysForeground,
       _isUnread = isUnread,
       _onUpdated = onConversationUpdated,
       _readHeaders = readHeaders,
       _redacted = redactedPreview,
       _buildPayload = buildPayload,
       _buildRecordPayload = buildRecordPayload,
       _recordPreview = recordPreview,
       _onRecordUpdated = onRecordUpdated,
       _announceSession = announceSession,
       _connect = connect ?? io.io,
       _now = now ?? DateTime.now;

  final PushDelivery _delivery;

  /// The session's credential headers (`Session.authHeaders`), read at start.
  final Future<Map<String, String>> Function() _readHeaders;
  final LockScreenPreview Function() _redacted;

  /// What the notification *says*, supplied by a caller that has the string catalogue.
  ///
  /// **This class decides when, never what.** The words are LOC-1's and live in the ARB;
  /// a socket listener that hardcoded English would put it on a lock screen in the one
  /// place NFR-LOC-01 cannot reach.
  final PushPayload Function(String conversationId, DateTime at) _buildPayload;

  /// Whether [conversationId] actually has something unread for this user (`WN-268`).
  ///
  /// **The event does not say who wrote.** `dm:conversation-updated` is emitted to *both*
  /// participants — `messages.service.ts` sends it to the peer and then to the sender —
  /// because it is a "your conversation list changed" signal. Web treats it as exactly
  /// that and invalidates a query; mobile raised a banner, so pressing "Chat with us"
  /// notified the user about the context note they had just sent themselves.
  ///
  /// The payload carries no sender to filter on, so the server is asked instead: a message
  /// you sent leaves nothing unread for you.
  final Future<bool> Function(String conversationId) _isUnread;

  /// Told about every conversation update, news or not (NTF-23): the centre's message
  /// cards are derived from the server's unread list, so they are stale the moment a
  /// conversation changes, whether or not a banner is raised for it.
  final void Function(String conversationId)? _onUpdated;

  /// The card for a record event (`RecordAlertEvents`), or `null` when it is not news.
  ///
  /// **The same connection, not a second one.** Sessions, documents and identity results
  /// are emitted to the user's room exactly as messages are, so one socket hears them all;
  /// a channel per category would be five connections to the same room. Absent, the
  /// channel carries messages only, which is what every existing caller expects.
  final Future<PushPayload?> Function(String event, Object? data, DateTime at)?
  _buildRecordPayload;

  /// What a locked screen shows for a record event: "you have an update", never "a new
  /// message", which would be untrue (FR-NOT-06 redaction, different words).
  final LockScreenPreview Function()? _recordPreview;

  /// Told after **every** record event, news or not, so the screens that show a record's
  /// status re-read it: the centre's inbox, and the documents list a "Your session is
  /// complete" tap lands on. An event that raises nothing (`approved`) still changed the
  /// row (found on the device, 2026-10-06). Given the event, so a caller can re-read only
  /// what that event changed: `identity:updated` is the profile, not the documents.
  final void Function(String event)? _onRecordUpdated;

  /// Speaks a Session alert inside the app (CON-DEV-17 item 2).
  ///
  /// The banner is the device's notification, which the platform drops without a word when
  /// notification permission is off, and which TalkBack did not read while the client sat
  /// on the accepted quote. A session moment (the lawyer opened the room, the session
  /// ended) is the one a client must not miss, so it is also announced to the screen
  /// reader wherever they are in the app. Not ruled by the banner switches: those decide
  /// what interrupts from outside the app, and this is said only to someone already in it.
  final void Function(PushPayload payload)? _announceSession;
  final io.Socket Function(String uri, Map<String, Object?> options) _connect;
  final DateTime Function() _now;

  /// Whether the app is on screen now (QC-DEV-1). Injected for tests.
  final bool Function() _isForeground;

  /// The binding's own answer. **Only a known "resumed" counts**: no binding, or a state
  /// not reported yet, is not on screen, so the banner goes as it always did.
  static bool _bindingSaysForeground() {
    try {
      return WidgetsBinding.instance.lifecycleState ==
          AppLifecycleState.resumed;
    } on Object {
      return false;
    }
  }

  io.Socket? _socket;

  /// The conversations an open thread is listening to, and how many listeners each has.
  ///
  /// Kept across a dropped or restarted connection: these are what the app wants to hear,
  /// and each new connection joins them again ([DmEvents.messagesIn]).
  final Map<String, int> _rooms = <String, int>{};

  final StreamController<Map<Object?, Object?>> _directMessages =
      StreamController<Map<Object?, Object?>>.broadcast();
  final StreamController<String> _conversationUpdates =
      StreamController<String>.broadcast();
  final StreamController<DmRead> _reads = StreamController<DmRead>.broadcast();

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

  /// The server's own event name, emitted per participant rather than per conversation.
  static const String conversationUpdated = 'dm:conversation-updated';

  /// A message, emitted to the conversation's room only (QC-2).
  static const String directMessage = 'dm:message';

  /// Someone read a conversation (QC-6), emitted to its room and to the other participant.
  static const String dmRead = 'dm:read';

  /// What a socket sends to enter and leave a conversation's room (`events.gateway.ts`).
  static const String joinDm = 'join-dm';
  static const String leaveDm = 'leave-dm';

  /// Opens the channel. Safe to call twice.
  ///
  /// **Silent when there is no session.** This is started by the session's own lifecycle,
  /// and a signed-out user having no channel is the ordinary case rather than a fault.
  Future<void> start() async {
    if (_socket != null) return;

    final Map<String, String> headers = await _readHeaders();
    if (headers.isEmpty) return;

    final io.Socket socket = _connect(namespaceUrl, <String, Object?>{
      'path': '/socket.io',
      'transports': <String>['websocket'],
      'autoConnect': false,
      // Headers, never a query parameter: these are session capabilities and a query
      // string lands in access logs (SEC-03) — the same rule `SocketSessionEvents` follows,
      // with the same cookie for a backend without bearer (MQA-5 F1).
      'extraHeaders': headers,
      'reconnection': true,
    });
    _socket = socket;

    socket.on(conversationUpdated, _onConversationUpdated);
    socket.on(directMessage, _onDirectMessage);
    socket.on(dmRead, _onRead);
    if (_buildRecordPayload != null) {
      for (final String event in RecordAlertEvents.all) {
        socket.on(event, (Object? data) => _onRecordEvent(event, data));
      }
    }
    socket
      // **Legible on a device, because nothing else here is** (`WN-129`'s lesson). A
      // channel that silently fails to connect looks identical to one with nothing to say,
      // and `WN-151` was exactly that for two epics. Debug-only, through the SEC-03 seam.
      ..onConnect((Object? _) {
        QDiagnostics.debugPrint('[messages] channel open');
        // Every connect, not only the first: a reconnect is a new socket server-side,
        // in no room at all, and an open thread would go quiet without a word.
        for (final String id in _rooms.keys) {
          socket.emit(joinDm, <String, String>{'conversationId': id});
        }
      })
      ..onConnectError(
        (Object? e) => QDiagnostics.debugPrint('[messages] cannot open: $e'),
      )
      // **"Dropped", not "closed"** (`WN-154`). This fires when the transport goes away on
      // its own — a lost network, a server restart — and `reconnection: true` will try
      // again. A deliberate close is reported by `stop`, because `stop` removes this
      // handler before disposing and could never have reported itself through it.
      ..onDisconnect(
        (Object? _) => QDiagnostics.debugPrint('[messages] channel dropped'),
      );
    socket.connect();
  }

  /// Closes it. Called on sign-out, so a signed-out device stops being told things.
  Future<void> stop() async {
    final io.Socket? socket = _socket;
    _socket = null;
    if (socket == null) return;
    // **All of them, not just the message one.** `dispose` tears the socket down anyway,
    // but leaving three lifecycle handlers attached to something we consider finished is
    // how a "closed" channel goes on logging — and the test that caught this was asserting
    // exactly that the channel is finished.
    socket.clearListeners();
    socket.dispose();
    // **Said here, not by a disconnect handler.** The first version logged this from
    // `onDisconnect`, which `clearListeners` above has just removed — so a channel that
    // closed correctly reported nothing, and a device log showed `[session] signed out`
    // with no closure after it, which reads exactly like the listener never firing
    // (`WN-154`). Whether we closed the channel is this method's own fact.
    QDiagnostics.debugPrint('[messages] channel closed');
  }

  void _onConversationUpdated(Object? data) {
    if (data is! Map<Object?, Object?>) return;
    final Object? conversationId = data['conversationId'];
    if (conversationId is! String || conversationId.isEmpty) return;

    QDiagnostics.debugPrint(
      '[messages] update for conversation $conversationId',
    );
    _onUpdated?.call(conversationId);
    _conversationUpdates.add(conversationId);
    unawaited(_raise(conversationId));
  }

  void _onDirectMessage(Object? data) {
    if (data is Map<Object?, Object?>) _directMessages.add(data);
  }

  void _onRead(Object? data) {
    if (data is! Map<Object?, Object?>) return;
    final DmRead? read = DmRead.fromJson(data);
    if (read != null) _reads.add(read);
  }

  @override
  Stream<String> get conversationUpdates => _conversationUpdates.stream;

  @override
  Stream<DmRead> get reads => _reads.stream;

  @override
  Stream<DirectMessage> messagesIn(String conversationId) {
    StreamSubscription<Map<Object?, Object?>>? source;
    late final StreamController<DirectMessage> out;
    out = StreamController<DirectMessage>(
      onListen: () {
        source = _directMessages.stream.listen((Map<Object?, Object?> data) {
          if (data['conversationId'] != conversationId) return;
          final DirectMessage? message = DirectMessage.fromJson(
            Map<String, Object?>.from(data),
          );
          if (message != null) out.add(message);
        });
        _join(conversationId);
      },
      onCancel: () async {
        await source?.cancel();
        _leave(conversationId);
      },
    );
    return out.stream;
  }

  void _join(String conversationId) {
    final int listeners = (_rooms[conversationId] ?? 0) + 1;
    _rooms[conversationId] = listeners;
    // Sent now only on a live connection; otherwise the next connect joins it.
    final io.Socket? socket = _socket;
    if (listeners == 1 && socket != null && socket.connected) {
      socket.emit(joinDm, <String, String>{'conversationId': conversationId});
    }
  }

  void _leave(String conversationId) {
    final int listeners = (_rooms[conversationId] ?? 0) - 1;
    if (listeners > 0) {
      _rooms[conversationId] = listeners;
      return;
    }
    _rooms.remove(conversationId);
    final io.Socket? socket = _socket;
    if (socket != null && socket.connected) {
      socket.emit(leaveDm, <String, String>{'conversationId': conversationId});
    }
  }

  void _onRecordEvent(String event, Object? data) {
    QDiagnostics.debugPrint('[alerts] $event');
    unawaited(_raiseRecord(event, data));
  }

  Future<void> _raiseRecord(String event, Object? data) async {
    final builder = _buildRecordPayload;
    if (builder == null) return;
    try {
      final DateTime at = _now();
      final PushPayload? payload = await builder(event, data, at);
      if (payload == null) {
        QDiagnostics.debugPrint(
          '[alerts] $event is not news here; none raised',
        );
        return;
      }
      if (payload.category == NotificationCategory.session) {
        _announceSession?.call(payload);
      }
      // The gateway writes the card, then rules on the banner: switch, quiet hours, and
      // the session category's consented override. Nothing is decided here.
      await _delivery.deliver(
        payload,
        at: at,
        locked: true,
        redacted: (_recordPreview ?? _redacted)(),
      );
      QDiagnostics.debugPrint(
        '[alerts] passed to the presenter: ${payload.id}',
      );
    } on Object catch (error) {
      QDiagnostics.debugPrint('[alerts] could not raise $event: $error');
    } finally {
      // After delivery, so a centre that re-reads finds the card just written.
      _onRecordUpdated?.call(event);
    }
  }

  Future<void> _raise(String conversationId) async {
    // **The thread on screen is not news** (QC-DEV-1, PAL-123). An open thread listens to
    // its conversation ([messagesIn]) and marks each arrival read, but the unread check
    // below can reach the server before that mark does, and the answer was then "unread"
    // for a message the user was looking at. Only while the app is on screen: a thread
    // left open behind the home screen is not being read.
    if (_rooms.containsKey(conversationId) && _isForeground()) {
      QDiagnostics.debugPrint(
        '[messages] $conversationId is open on screen; no alert raised',
      );
      return;
    }
    try {
      // **Your own message is not news** (`WN-268`). Asked before anything is built, so a
      // send costs one question and no banner.
      if (!await _isUnread(conversationId)) {
        QDiagnostics.debugPrint(
          '[messages] nothing unread in $conversationId; no alert raised',
        );
        return;
      }
      final DateTime at = _now();
      await _delivery.deliver(
        // Keyed on the conversation, not the message: a second message in a thread the
        // user has not opened replaces the first rather than stacking, which is what a
        // person expects of a conversation.
        _buildPayload(conversationId, at),
        at: at,
        // **Always the redacted preview.** Treated as locked whatever the device is doing:
        // once a notification is handed to the OS the app no longer decides who sees it,
        // and the unlocked variant exists for a screen this class never has (FR-NOT-06).
        locked: true,
        redacted: _redacted(),
      );
      // **"Delivered to the presenter", not "the user saw it"** (`WN-155`). This line used
      // to read `alert raised`, which sounded like a banner had appeared — and a device log
      // showing it beside no banner sent the search to the wrong place. What this knows is
      // that the gateway allowed it and the presenter was called; the presenter says what
      // the OS then did.
      QDiagnostics.debugPrint(
        '[messages] passed to the presenter for $conversationId',
      );
    } on Object catch (error) {
      QDiagnostics.debugPrint('[messages] could not raise an alert: $error');
    }
  }
}
