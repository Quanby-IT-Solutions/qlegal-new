import 'dart:async';

import 'package:flutter/foundation.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/messages/data/qchat.dart';

/// Where a message the user wrote stands before the server has it (QC-10).
enum OutgoingState {
  /// On its way now.
  sending,

  /// Held while the app is offline; it goes by itself when the connection is back.
  waiting,

  /// The send failed with a connection; one tap sends it again.
  failed,
}

/// A message the user wrote that the server has not confirmed (QC-10).
@immutable
class OutgoingMessage {
  const OutgoingMessage({
    required this.localId,
    required this.conversationId,
    required this.body,
    required this.queuedAt,
    required this.state,
  });

  /// Never sent to the server: it names this attempt on this device only.
  final String localId;
  final String conversationId;
  final String body;
  final DateTime queuedAt;
  final OutgoingState state;

  OutgoingMessage withState(OutgoingState next) => OutgoingMessage(
    localId: localId,
    conversationId: conversationId,
    body: body,
    queuedAt: queuedAt,
    state: next,
  );
}

/// Messages the user wrote that are not on the server yet (QC-10, PAL-121).
///
/// **The upload queue's rule, on the same monitor** (`UploadManager`, NFR-OFF-02). A send
/// that fails while the device is offline is not a failure: it waits, and goes when the
/// [ConnectivityMonitor] says the connection is back. A send that fails with a connection
/// is held as failed, with its text, until the user retries it. Nothing is retried on
/// its own while online: a write sent twice is two messages, which is why `NetworkPolicy`
/// refuses to auto-retry one.
///
/// **One copy, however it lands.** A send can fail on the phone and still have reached
/// the server (a timeout after the server stored it). The server's copy then arrives on the
/// live connection or in the next fetch, carrying no trace of this attempt, so [reconcile]
/// matches it by sender, conversation and text, sent no earlier than the attempt began, and
/// drops the held copy. Retry is ignored while an attempt is in flight, and **asks the
/// server first**: a tap on Try again before the server's copy has arrived would otherwise
/// post the same words twice.
class DmOutbox extends ChangeNotifier {
  DmOutbox({
    required Future<DirectMessage> Function(String conversationId, String body)
    send,
    required ConnectivityMonitor connectivity,
    Future<List<DirectMessage>> Function(String conversationId)? recent,
    String Function()? selfId,
    DateTime Function()? now,
  }) : _send = send,
       _recent = recent,
       _selfId = selfId,
       _connectivity = connectivity,
       _now = now ?? DateTime.now {
    _connectivity.addListener(_onConnectivityChanged);
  }

  final Future<DirectMessage> Function(String conversationId, String body)
  _send;
  final ConnectivityMonitor _connectivity;
  final DateTime Function() _now;

  /// The newest messages of a conversation, read before a retry (see the class comment).
  final Future<List<DirectMessage>> Function(String conversationId)? _recent;

  /// The signed-in user, whose messages a held copy can be matched against.
  final String Function()? _selfId;

  final List<OutgoingMessage> _items = <OutgoingMessage>[];
  final StreamController<(String, DirectMessage)> _sent =
      StreamController<(String, DirectMessage)>.broadcast();
  int _next = 0;

  /// Each message the server accepted from this outbox, with its conversation, including
  /// those sent by themselves on reconnection, so an open thread can show them.
  Stream<(String, DirectMessage)> get sent => _sent.stream;

  /// What is held for [conversationId], oldest first.
  List<OutgoingMessage> pendingFor(String conversationId) =>
      List<OutgoingMessage>.unmodifiable(
        _items.where((OutgoingMessage m) => m.conversationId == conversationId),
      );

  /// Sends [body], or holds it.
  ///
  /// Answers the server's message when it went, and null when it is held (waiting or
  /// failed) and shown in the thread instead. A refusal for content ([MessageBlocked])
  /// is rethrown and nothing is held: retrying the same words cannot succeed, so they
  /// belong back in the composer (QC-5).
  Future<DirectMessage?> submit(String conversationId, String body) async {
    final OutgoingMessage item = OutgoingMessage(
      localId: 'local-${_next++}',
      conversationId: conversationId,
      body: body,
      queuedAt: _now(),
      state: _connectivity.isOffline
          ? OutgoingState.waiting
          : OutgoingState.sending,
    );
    _items.add(item);
    notifyListeners();
    if (item.state == OutgoingState.waiting) {
      _connectivity.check().ignore();
      return null;
    }
    return _attempt(item.localId, rethrowBlocked: true);
  }

  /// Sends a failed message again. Ignored for one already on its way.
  ///
  /// **The server is asked first.** A send that failed on the phone may have landed, and
  /// its copy may not have come back yet; if the thread's newest page has it, the held
  /// copy is dropped and nothing is sent. A failed check is not a reason to withhold the
  /// retry the user asked for.
  Future<void> retry(String localId) async {
    final int at = _indexOf(localId);
    if (at < 0 || _items[at].state == OutgoingState.sending) return;
    final OutgoingMessage item = _items[at];
    _replace(localId, OutgoingState.sending);
    final Future<List<DirectMessage>> Function(String)? recent = _recent;
    final String self = _selfId?.call() ?? '';
    if (recent != null && self.isNotEmpty) {
      try {
        for (final DirectMessage m in await recent(item.conversationId)) {
          reconcile(m, conversationId: item.conversationId, selfId: self);
        }
      } on Object {
        // Unknown is not "already there": send it.
      }
      if (_indexOf(localId) < 0) return;
    }
    await _attempt(localId);
  }

  /// [arrived] is on the server: a held copy of the same words, by the same sender in the
  /// same conversation, written no later than it, is that message and is dropped.
  void reconcile(
    DirectMessage arrived, {
    required String conversationId,
    required String selfId,
  }) {
    if (selfId.isEmpty || arrived.senderId != selfId) return;
    final int at = _items.indexWhere(
      (OutgoingMessage m) =>
          m.conversationId == conversationId &&
          m.body.trim() == arrived.content.trim() &&
          !arrived.sentAt.isBefore(m.queuedAt.subtract(_clockSlack)),
    );
    if (at < 0) return;
    _items.removeAt(at);
    notifyListeners();
  }

  /// How far the phone's clock may run ahead of the server's before a match is missed.
  static const Duration _clockSlack = Duration(minutes: 2);

  Future<DirectMessage?> _attempt(
    String localId, {
    bool rethrowBlocked = false,
  }) async {
    _replace(localId, OutgoingState.sending);
    final OutgoingMessage item = _items[_indexOf(localId)];
    try {
      final DirectMessage sent = await _send(item.conversationId, item.body);
      _remove(localId);
      _sent.add((item.conversationId, sent));
      return sent;
    } on MessageBlocked {
      _remove(localId);
      if (rethrowBlocked) rethrow;
      return null;
    } on Object catch (error) {
      final bool offline =
          _connectivity.isOffline ||
          FailureMapper.map(error).kind == FailureKind.offline;
      _replace(localId, offline ? OutgoingState.waiting : OutgoingState.failed);
      // Starts the monitor's recheck, so the recovery that releases a waiting message is
      // noticed rather than waited for (the upload queue's own fix).
      if (offline) _connectivity.check().ignore();
      return null;
    }
  }

  void _onConnectivityChanged() {
    if (_connectivity.isOffline) return;
    for (final OutgoingMessage m in List<OutgoingMessage>.of(_items)) {
      if (m.state == OutgoingState.waiting) unawaited(_attempt(m.localId));
    }
  }

  int _indexOf(String localId) =>
      _items.indexWhere((OutgoingMessage m) => m.localId == localId);

  void _replace(String localId, OutgoingState state) {
    final int at = _indexOf(localId);
    if (at < 0) return;
    _items[at] = _items[at].withState(state);
    notifyListeners();
  }

  void _remove(String localId) {
    final int at = _indexOf(localId);
    if (at < 0) return;
    _items.removeAt(at);
    notifyListeners();
  }

  @override
  void dispose() {
    _connectivity.removeListener(_onConnectivityChanged);
    unawaited(_sent.close());
    super.dispose();
  }
}
