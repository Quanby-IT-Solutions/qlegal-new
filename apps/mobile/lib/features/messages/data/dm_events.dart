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
}
