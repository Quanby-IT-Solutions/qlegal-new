import 'dart:async';

import 'package:socket_io_client/socket_io_client.dart' as io;

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

/// Tells the user a message arrived, wherever they are in the app (NOT-1, `WN-150`).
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
class MessageAlerts {
  MessageAlerts({
    required PushDelivery delivery,
    required Future<String?> Function() readToken,
    required LockScreenPreview Function() redactedPreview,
    required PushPayload Function(String conversationId, DateTime at)
    buildPayload,
    required Future<bool> Function(String conversationId) isUnread,
    void Function(String conversationId)? onConversationUpdated,
    io.Socket Function(String uri, Map<String, Object?> options)? connect,
    DateTime Function()? now,
  }) : _delivery = delivery,
       _isUnread = isUnread,
       _onUpdated = onConversationUpdated,
       _readToken = readToken,
       _redacted = redactedPreview,
       _buildPayload = buildPayload,
       _connect = connect ?? io.io,
       _now = now ?? DateTime.now;

  final PushDelivery _delivery;
  final Future<String?> Function() _readToken;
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
  final io.Socket Function(String uri, Map<String, Object?> options) _connect;
  final DateTime Function() _now;

  io.Socket? _socket;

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

  /// Opens the channel. Safe to call twice.
  ///
  /// **Silent when there is no session.** This is started by the session's own lifecycle,
  /// and a signed-out user having no channel is the ordinary case rather than a fault.
  Future<void> start() async {
    if (_socket != null) return;

    final String? token = await _readToken();
    if (token == null || token.isEmpty) return;

    final io.Socket socket = _connect(namespaceUrl, <String, Object?>{
      'path': '/socket.io',
      'transports': <String>['websocket'],
      'autoConnect': false,
      // A header, never a query parameter: this token is a session capability and a query
      // string lands in access logs (SEC-03) — the same rule `SocketSessionEvents` follows.
      'extraHeaders': <String, String>{'Authorization': 'Bearer $token'},
      'reconnection': true,
    });
    _socket = socket;

    socket
      ..on(conversationUpdated, _onConversationUpdated)
      // **Legible on a device, because nothing else here is** (`WN-129`'s lesson). A
      // channel that silently fails to connect looks identical to one with nothing to say,
      // and `WN-151` was exactly that for two epics. Debug-only, through the SEC-03 seam.
      ..onConnect(
        (Object? _) => QDiagnostics.debugPrint('[messages] channel open'),
      )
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
    unawaited(_raise(conversationId));
  }

  Future<void> _raise(String conversationId) async {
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
