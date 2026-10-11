import 'package:mobile/features/messages/data/qchat.dart';

/// QChat's live events, over the app's one realtime connection (QC-2, PAL-113).
///
/// Implemented by `MessageAlerts`, which already holds the authenticated socket for
/// message banners and record alerts: one connection, not a second.
abstract interface class DmEvents {
  /// Messages arriving in [conversationId] while something is listening.
  ///
  /// **Listening joins the conversation's room, and cancelling leaves it.** The server
  /// emits `dm:message` to the conversation's room, not to the user (`emitToDm`), and a
  /// socket is only in that room after it sends `join-dm`, which is what web sends when a
  /// thread opens. A socket that merely connects hears `dm:conversation-updated` and never
  /// one `dm:message`. Room membership does not survive a reconnect, so the rooms still
  /// being listened to are joined again each time the connection comes back.
  Stream<DirectMessage> messagesIn(String conversationId);

  /// The id of each conversation that changed (`dm:conversation-updated`), for a list
  /// that wants to re-read its rows.
  Stream<String> get conversationUpdates;

  /// Each time someone read a conversation (`dm:read`, QC-6).
  ///
  /// **Heard without joining a room.** `markRead` emits to the conversation's room *and*
  /// to the other participant's user room, which every connected socket is already in, so
  /// the event arrives with no thread open and arrives twice with one open. Applying a
  /// read is idempotent, so the duplicate costs nothing. It also arrives for the user's
  /// own reads (they are in the room); [DmRead.readerUserId] tells them apart.
  Stream<DmRead> get reads;
}

/// One `dm:read`: [readerUserId] has read [conversationId] up to [readAt].
///
/// [readAt] is the server's clock, as every message's `createdAt` is, so comparing the
/// two never mixes the phone's clock in.
class DmRead {
  const DmRead({
    required this.conversationId,
    required this.readerUserId,
    required this.readAt,
  });

  final String conversationId;
  final String readerUserId;
  final DateTime readAt;

  /// Null for a payload missing any part: a read with no time cannot say which messages
  /// it covers, and guessing "all of them" would claim a message was seen when it was not.
  static DmRead? fromJson(Map<Object?, Object?> json) {
    final Object? conversationId = json['conversationId'];
    final Object? reader = json['readerUserId'];
    final DateTime? at = DateTime.tryParse(json['readAt'] as String? ?? '');
    if (conversationId is! String || conversationId.isEmpty) return null;
    if (reader is! String || reader.isEmpty) return null;
    if (at == null) return null;
    return DmRead(
      conversationId: conversationId,
      readerUserId: reader,
      readAt: at,
    );
  }
}
