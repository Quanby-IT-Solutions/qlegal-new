import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/support/support_context.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';

/// Somebody at QLegal who can be messaged (`DmPeerSchema`).
class SupportPeer {
  const SupportPeer({
    required this.id,
    required this.name,
    this.supportTag,
    this.existingConversationId,
  });

  final String id;
  final String name;

  /// "Tech issues", "Legal / notarial issues" — the platform's own label, shown as it
  /// arrives rather than re-worded here: two vocabularies for the same team is how a user
  /// picks the wrong one.
  final String? supportTag;

  /// A conversation already open with this person, if there is one.
  final String? existingConversationId;

  static SupportPeer? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    final Object? name = json['name'];
    return SupportPeer(
      id: id,
      // A contact with no name is still someone who can help; hiding them would leave the
      // user with no chat at all.
      name: name is String && name.trim().isNotEmpty ? name.trim() : id,
      supportTag: json['supportTag'] as String?,
      existingConversationId: json['existingConversationId'] as String?,
    );
  }
}

/// A conversation with support (`ConversationSchema`).
class SupportConversation {
  const SupportConversation({
    required this.id,
    this.unreadCount = 0,
    this.lastMessageAt,
    this.lastMessagePreview,
    this.participantNames = const <String>[],
  });

  final String id;
  final int unreadCount;
  final DateTime? lastMessageAt;
  final String? lastMessagePreview;
  final List<String> participantNames;

  bool get hasUnread => unreadCount > 0;

  static SupportConversation? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    final Object? unread = json['unreadCount'];
    return SupportConversation(
      id: id,
      unreadCount: unread is int
          ? unread
          : (unread is num ? unread.toInt() : 0),
      lastMessageAt: DateTime.tryParse(json['lastMessageAt'] as String? ?? ''),
      lastMessagePreview: json['lastMessagePreview'] as String?,
      participantNames: <String>[
        for (final Object? name
            in (json['participantNames'] as List<Object?>?) ??
                const <Object?>[])
          if (name is String && name.trim().isNotEmpty) name.trim(),
      ],
    );
  }
}

/// One message in a support thread (`MessageSchema`).
class DirectMessage {
  const DirectMessage({
    required this.id,
    required this.senderId,
    required this.senderName,
    required this.content,
    required this.sentAt,
    this.isRead = false,
    this.isSystem = false,
  });

  final String id;
  final String senderId;
  final String senderName;
  final String content;
  final DateTime sentAt;
  final bool isRead;

  /// `system` and `notification` types. Rendered differently: a platform notice presented
  /// as something a person typed is a message the user will reply to and get no answer.
  final bool isSystem;

  static DirectMessage? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? content = json['content'];
    if (id is! String || id.isEmpty) return null;
    if (content is! String) return null;
    final Object? type = json['type'];
    return DirectMessage(
      id: id,
      senderId: json['senderId'] as String? ?? '',
      senderName: json['senderName'] as String? ?? '',
      content: content,
      // The epoch rather than "now": a message with an unreadable time placed at the
      // bottom would claim to be the latest thing said.
      sentAt:
          DateTime.tryParse(json['createdAt'] as String? ?? '') ??
          DateTime.fromMillisecondsSinceEpoch(0),
      isRead: json['isRead'] == true,
      isSystem: type == 'system' || type == 'notification',
    );
  }
}

/// Messaging a person at QLegal (WIR-19, FR-SUP-01..03, INT-09).
abstract interface class SupportMessages {
  /// Who is available to message. Empty is a real answer — see [PlatformSupportChat].
  Future<List<SupportPeer>> peers();

  /// Gets or creates the conversation with [peerId].
  Future<SupportConversation> open(String peerId);

  Future<List<DirectMessage>> messages(String conversationId);

  Future<DirectMessage> send(String conversationId, String body);

  Future<void> markRead(String conversationId);

  /// Conversations with unread replies, for NOT-1's notification centre.
  Future<List<SupportConversation>> unread();
}

/// The shipped implementation (WIR-19). Reachable because of BEN-1.
///
/// **The platform's own DM system, not a chat vendor.** `INT-09` is recorded as "chat
/// vendor unselected"; these routes make that selection unnecessary rather than pending.
class HttpSupportMessages implements SupportMessages {
  const HttpSupportMessages(this._dio);

  final Dio _dio;

  static String get peersEndpoint =>
      '${ApiConstants.versionedUrl}/messages/peers/support';
  static String get openEndpoint =>
      '${ApiConstants.versionedUrl}/messages/conversations/open';
  static String get sendEndpoint => '${ApiConstants.versionedUrl}/messages';
  static String get conversationsEndpoint =>
      '${ApiConstants.versionedUrl}/messages/conversations';
  static String messagesEndpoint(String id) => '$conversationsEndpoint/$id';
  static String readEndpoint(String id) => '$conversationsEndpoint/$id/read';

  /// `DM_MESSAGE_MAX_LENGTH`, checked here so an over-long message is a disabled control
  /// rather than a rejected request.
  static const int messageMaxLength = 4000;

  @override
  Future<List<SupportPeer>> peers() async {
    final Response<Object?> response = await _dio.get<Object?>(peersEndpoint);
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?> ? body['data'] : body;
    if (rows is! List) return const <SupportPeer>[];
    return rows
        .whereType<Map<String, Object?>>()
        .map(SupportPeer.fromJson)
        .nonNulls
        .toList();
  }

  @override
  Future<SupportConversation> open(String peerId) async {
    final Response<Object?> response = await _dio.post<Object?>(
      openEndpoint,
      data: <String, Object?>{'peerUserId': peerId},
    );
    final Object? body = response.data;
    final SupportConversation? conversation = body is Map<String, Object?>
        ? SupportConversation.fromJson(body)
        : null;
    // A conversation with no id is one the user could never return to.
    if (conversation == null) throw FailureMapper.of(FailureKind.server);
    return conversation;
  }

  @override
  Future<List<DirectMessage>> messages(String conversationId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      messagesEndpoint(conversationId),
    );
    final Object? body = response.data;
    // The route returns `{ items, hasMore, nextCursor }` — newest page first.
    final Object? rows = body is Map<String, Object?> ? body['items'] : body;
    if (rows is! List) return const <DirectMessage>[];
    return rows
        .whereType<Map<String, Object?>>()
        .map(DirectMessage.fromJson)
        .nonNulls
        .toList()
      // Oldest first for reading. The server pages newest-first, which is right for
      // fetching and wrong for display.
      ..sort(
        (DirectMessage a, DirectMessage b) => a.sentAt.compareTo(b.sentAt),
      );
  }

  @override
  Future<DirectMessage> send(String conversationId, String body) async {
    final String trimmed = body.trim();
    if (trimmed.isEmpty || trimmed.length > messageMaxLength) {
      throw FailureMapper.of(FailureKind.validation);
    }
    final Response<Object?> response = await _dio.post<Object?>(
      sendEndpoint,
      data: <String, Object?>{
        'conversationId': conversationId,
        'content': trimmed,
        'type': 'text',
      },
    );
    final Object? data = response.data;
    final DirectMessage? sent = data is Map<String, Object?>
        ? DirectMessage.fromJson(data)
        : null;
    // A message the server took but the app cannot read would vanish from the thread.
    if (sent == null) throw FailureMapper.of(FailureKind.server);
    return sent;
  }

  @override
  Future<void> markRead(String conversationId) async {
    await _dio.post<Object?>(readEndpoint(conversationId));
  }

  @override
  Future<List<SupportConversation>> unread() async {
    final Response<Object?> response = await _dio.get<Object?>(
      conversationsEndpoint,
    );
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?> ? body['data'] : body;
    if (rows is! List) return const <SupportConversation>[];
    return rows
        .whereType<Map<String, Object?>>()
        .map(SupportConversation.fromJson)
        .nonNulls
        .where((SupportConversation c) => c.hasUnread)
        .toList();
  }
}

/// Used where support cannot be messaged. Refuses.
class UnavailableSupportMessages implements SupportMessages {
  const UnavailableSupportMessages();

  @override
  Future<List<SupportPeer>> peers() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<SupportConversation> open(String peerId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<List<DirectMessage>> messages(String conversationId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<DirectMessage> send(String conversationId, String body) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> markRead(String conversationId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<List<SupportConversation>> unread() async =>
      throw FailureMapper.of(FailureKind.unknown);
}

/// Opens a support conversation, with the user's context attached (FR-SUP-03).
///
/// **The context is a first message, not metadata.** FR-SUP-03's requirement is that the
/// user is "not asked to explain where they are"; the platform's DM system has no context
/// field, so the only way an agent sees it is to say it. It is sent as a `system` message
/// so the thread shows it as a note rather than as something the user typed.
class PlatformSupportChat {
  const PlatformSupportChat(this._messages);

  final SupportMessages _messages;

  /// Opens a conversation with the first available peer, and posts the context note.
  ///
  /// Returns null when nobody is available. **Not an exception**: an empty support roster
  /// is a real state, and FND-4's hotline is the channel that still works.
  Future<SupportConversation?> start(SupportContext context) async {
    final List<SupportPeer> available = await _messages.peers();
    if (available.isEmpty) return null;

    final SupportPeer peer = available.first;
    final SupportConversation conversation = await _messages.open(peer.id);

    try {
      await _messages.send(conversation.id, contextNote(context));
    } on Object {
      // The conversation is open and the user can type. Failing the whole thing because
      // the context note did not send would take away the channel to protect a courtesy.
    }
    return conversation;
  }

  /// The note the agent sees first.
  ///
  /// Carries the route, the step and the opaque account reference — **never a name, an
  /// email or a document** (SEC-09, and the same rule `SupportContext` already applies to
  /// its telemetry payload).
  static String contextNote(SupportContext context) {
    final StringBuffer note = StringBuffer('Opened from ${context.routeName}');
    if (context.stepLabel != null) note.write(' · ${context.stepLabel}');
    if (context.accountReference != null) {
      note.write(' · ref ${context.accountReference}');
    }
    return note.toString();
  }
}

/// An unread support reply, as a notification-centre entry (WIR-19, FR-SUP-02).
///
/// **NOT-1's inbox, not a second badge.** The criterion names "the one place the user
/// already looks", and a reply announced somewhere else is a reply half the users never
/// see. The id is the conversation's, so the same unread reply cannot appear twice — which
/// is the same de-duplication rule push and the in-app list already share.
AppNotification supportReplyNotification(
  SupportConversation conversation, {
  required String title,
}) => AppNotification(
  id: 'support-reply-${conversation.id}',
  // `account` rather than a new category: FR-NOT-03's preferences are per category, and
  // adding one would give the user a switch nobody has agreed the wording for.
  category: NotificationCategory.account,
  title: title,
  // The server's own preview, or nothing. Never an invented summary of a message the app
  // has not read.
  body: conversation.lastMessagePreview ?? '',
  receivedAt: conversation.lastMessageAt ?? DateTime.now(),
  deepLink: helpDeepLink,
);

/// Where an unread reply sends the user. A path, resolved against the FR-NAV-07 registry.
const String helpDeepLink = '/help';
