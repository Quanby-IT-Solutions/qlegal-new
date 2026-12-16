import 'dart:typed_data';

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/support/support_context.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/messages/data/message_filter.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';

/// Somebody the user can message (`DmPeerSchema`): a support contact or a notary.
class DmPeer {
  const DmPeer({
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

  static DmPeer? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    final Object? name = json['name'];
    return DmPeer(
      id: id,
      // A contact with no name is still someone who can help; hiding them would leave the
      // user with no chat at all.
      name: name is String && name.trim().isNotEmpty ? name.trim() : id,
      supportTag: json['supportTag'] as String?,
      existingConversationId: json['existingConversationId'] as String?,
    );
  }
}

/// One QChat conversation (`ConversationSchema`), with support or with a person.
class DmConversation {
  const DmConversation({
    required this.id,
    this.unreadCount = 0,
    this.lastMessageAt,
    this.lastMessagePreview,
    this.participantNames = const <String>[],
    this.participantIds = const <String>[],
    this.participantVerified = const <bool>[],
    this.superAdminArchivedAt,
  });

  final String id;
  final int unreadCount;
  final DateTime? lastMessageAt;
  final String? lastMessagePreview;
  final List<String> participantNames;

  /// Parallel to [participantNames], and what decides which of them is *not* you.
  final List<String> participantIds;

  /// Parallel to [participantIds]: whether each has a verified identity (QC-7).
  final List<bool> participantVerified;

  /// When a Superadmin archived the thread (web `superAdminArchivedAt`). Null otherwise.
  final DateTime? superAdminArchivedAt;

  bool get hasUnread => unreadCount > 0;

  /// Whether this conversation is in the Archived segment (spec §4.10 / web filter).
  bool get isArchived => superAdminArchivedAt != null;

  /// The other party's name (`WN-259`).
  ///
  /// **Mirrors web's `getPeerName` exactly**, including its fallback: the first
  /// participant whose id is not the reader's, and index 0 when every id matches or none
  /// is known. Naming the sender is the difference between "your notary wrote to you" and
  /// "the Q-Legal team sent you a message", which is what the notification used to say
  /// whoever had actually written.
  String? peerNameFor(String? selfId) {
    if (participantNames.isEmpty) return null;
    final int index = _peerIndex(selfId);
    return index < participantNames.length ? participantNames[index] : null;
  }

  /// The other party's id, by the same rule as [peerNameFor] (QC-7).
  String? peerIdFor(String? selfId) {
    final int index = _peerIndex(selfId);
    return index < participantIds.length ? participantIds[index] : null;
  }

  /// Whether the other party's identity is verified (QC-7). False when the server did not
  /// say: a missing answer is never shown as a verification.
  bool peerVerifiedFor(String? selfId) {
    final int index = _peerIndex(selfId);
    return index < participantVerified.length && participantVerified[index];
  }

  int _peerIndex(String? selfId) {
    final int found = participantIds.indexWhere((String id) => id != selfId);
    return found >= 0 ? found : 0;
  }

  /// Whether the preview is a commission-hearing notice, which web shows verbatim.
  ///
  /// **The one message whose text web puts in the notification**, and the reason every
  /// other one does not: a preview is the message itself, and a notification is read on a
  /// lock screen, over a shoulder, in a jeepney. A hearing notice is a scheduling
  /// instruction with a time in it and is useless summarised.
  bool get isHearingNotice {
    final String preview = lastMessagePreview?.trim() ?? '';
    return preview.startsWith('Commission summary hearing') ||
        preview.contains('virtual summary hearing');
  }

  /// The preview as a list may show it: anything written after "password:" is masked
  /// (MQA-7 F1). The server's notarized-document message carries the PDF password in its
  /// text, so the Messages list printed it for anyone looking at the screen. The message
  /// itself is unchanged; keeping the password out of it is the server's fix.
  String? get safePreview {
    final String? preview = lastMessagePreview?.trim();
    return preview == null ? null : maskSecrets(preview);
  }

  /// Replaces the value after a "password:" label with dots, keeping the label so the
  /// reader still knows the message has one.
  static String maskSecrets(String text) => text.replaceAllMapped(
    RegExp(r'(password\s*[:=]\s*)(\S+)', caseSensitive: false),
    (Match m) => '${m[1]}••••••',
  );

  /// The hearing preview, truncated the way web truncates it.
  String? get hearingPreview {
    if (!isHearingNotice) return null;
    final String preview = lastMessagePreview!.trim();
    return preview.length > 120 ? '${preview.substring(0, 117)}…' : preview;
  }

  static DmConversation? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    final Object? unread = json['unreadCount'];
    return DmConversation(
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
      participantIds: <String>[
        for (final Object? id
            in (json['participantIds'] as List<Object?>?) ?? const <Object?>[])
          if (id is String && id.trim().isNotEmpty) id.trim(),
      ],
      // Kept positional, never filtered: it is read by the index of a participant id.
      participantVerified: <bool>[
        for (final Object? v
            in (json['participantVerified'] as List<Object?>?) ??
                const <Object?>[])
          v == true,
      ],
      superAdminArchivedAt: DateTime.tryParse(
        json['superAdminArchivedAt'] as String? ?? '',
      ),
    );
  }
}

/// The other party's public profile (`DmPeerProfileSchema`, QC-7).
///
/// **Identity, a bio and a join date; nothing else** (D-3, Miguel, 2026-10-11). Web's
/// details panel also lists shared documents and prefilled forms, which are secretary and
/// accounting workflows with no mobile counterpart. The email the server also returns is
/// deliberately not kept: the sheet is for "who is this", and an address shown here is one
/// more place a client's or notary's contact detail is put on screen.
class DmPeerProfile {
  const DmPeerProfile({
    required this.id,
    required this.name,
    required this.role,
    this.supportTag,
    this.isVerified = false,
    this.bio,
    this.joinedAt,
  });

  final String id;
  final String name;

  /// The server's role: `ENP`, `Client`, `Admin`, `Sales`, `Accounting`, `Warehouse`,
  /// `User` or `System`.
  final String role;

  /// The support team's own label ("Tech issues"), set for support contacts only.
  final String? supportTag;
  final bool isVerified;
  final String? bio;
  final DateTime? joinedAt;

  /// The system account's join date is the epoch, which is a placeholder, not a date.
  bool get hasJoinDate =>
      joinedAt != null && joinedAt!.millisecondsSinceEpoch > 0;

  static DmPeerProfile? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    final Object? name = json['name'];
    final Object? bio = json['bio'];
    final Object? tag = json['supportTag'];
    return DmPeerProfile(
      id: id,
      name: name is String && name.trim().isNotEmpty ? name.trim() : id,
      role: json['role'] as String? ?? 'User',
      supportTag: tag is String && tag.trim().isNotEmpty ? tag.trim() : null,
      isVerified: json['isVerified'] == true,
      bio: bio is String && bio.trim().isNotEmpty ? bio.trim() : null,
      joinedAt: DateTime.tryParse(json['joinedAt'] as String? ?? ''),
    );
  }
}

/// One message in a QChat thread (`MessageSchema`).
class DirectMessage {
  const DirectMessage({
    required this.id,
    required this.senderId,
    required this.senderName,
    required this.content,
    required this.sentAt,
    this.isRead = false,
    this.isSystem = false,
    this.fileUrl,
    this.ticketId,
    this.ticketCode,
  });

  final String id;
  final String senderId;
  final String senderName;
  final String content;
  final DateTime sentAt;
  final bool isRead;

  /// The attachment's address (`/v1/files/{id}`), when the message carries one (QC-3).
  ///
  /// **Read, because web sends them.** This field was dropped, so a file sent from web
  /// arrived on the phone as its name in plain text, with nothing to open.
  final String? fileUrl;

  /// The file id inside [fileUrl], which is what the app fetches it by.
  String? get fileObjectId {
    final String? url = fileUrl;
    if (url == null) return null;
    final RegExpMatch? match = RegExp(r'/v1/files/([^/?#]+)').firstMatch(url);
    final String? id = match?.group(1);
    return id == null || id.isEmpty ? null : Uri.decodeComponent(id);
  }

  bool get hasAttachment => fileObjectId != null;

  /// The support ticket this message is about, as the server linked it (QC-8).
  final int? ticketId;
  final String? ticketCode;

  /// The code to show, or null. **Only the server's own pair**: a code with no ticket id,
  /// or an id with no code, shows nothing, as on web, and a code is never made up from the
  /// conversation or the id.
  String? get ticketReference {
    final String code = ticketCode?.trim() ?? '';
    return ticketId != null && code.isNotEmpty ? code : null;
  }

  /// What the attachment is called, as web names it: the message text, which is the file
  /// name web sends, unless it is the server's own stand-in ("Shared a file"). Null then,
  /// and the screen says "Attachment".
  String? get attachmentName {
    if (!hasAttachment) return null;
    final String text = content.trim();
    return text.isEmpty || text == sharedFilePlaceholder ? null : text;
  }

  /// Whether to draw the attachment as a picture. Decided by the name, as web decides it
  /// (`isDmImageAttachment`): the message carries no media type.
  bool get isImageAttachment => RegExp(
    r'\.(png|jpe?g|gif|webp|bmp)$',
    caseSensitive: false,
  ).hasMatch(attachmentName ?? '');

  /// Text to show beside the attachment, if any: never the file name (it is already on
  /// the attachment) and never the server's stand-in. Web's rule (`showCaption`).
  String? get caption {
    if (!hasAttachment) return content;
    final String text = content.trim();
    if (text.isEmpty || text == sharedFilePlaceholder) return null;
    if (RegExp(r'^[\w.\- ()\[\]]+\.\w{2,8}$').hasMatch(text)) return null;
    return text;
  }

  /// What the server stores as the text of a file sent with none (`messages.service.ts`).
  static const String sharedFilePlaceholder = 'Shared a file';

  /// `system` and `notification` types. Rendered differently: a platform notice presented
  /// as something a person typed is a message the user will reply to and get no answer.
  final bool isSystem;

  /// This message, read by its recipient (QC-6).
  DirectMessage asRead() => DirectMessage(
    id: id,
    senderId: senderId,
    senderName: senderName,
    content: content,
    sentAt: sentAt,
    isRead: true,
    isSystem: isSystem,
    fileUrl: fileUrl,
    ticketId: ticketId,
    ticketCode: ticketCode,
  );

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
      fileUrl: switch (json['fileUrl']) {
        final String url when url.trim().isNotEmpty => url.trim(),
        _ => null,
      },
      ticketId: switch (json['ticketId']) {
        final int id => id,
        final num id => id.toInt(),
        _ => null,
      },
      ticketCode: json['ticketCode'] as String?,
    );
  }
}

/// One page of a thread (QC-4): oldest first, and whether an older page exists.
class DmMessagePage {
  const DmMessagePage({
    required this.items,
    this.hasMore = false,
    this.nextCursor,
  });

  final List<DirectMessage> items;
  final bool hasMore;

  /// The oldest message id on this page: what the next, older page is asked with.
  final String? nextCursor;
}

/// QChat, the platform's direct messaging (WIR-19, FR-SUP-01..03, INT-09; QC-1).
///
/// **Named for the product, not for one of its sources** (QC-1). This began as support
/// messaging and was called `SupportMessages`; the same routes carry a client's
/// conversation with their notary, and support contacts are one source of peers within it.
abstract interface class QChat {
  /// The support contacts available to message. Empty is a real answer — see
  /// [PlatformSupportChat].
  Future<List<DmPeer>> supportPeers();

  /// Gets or creates the conversation with [peerId].
  Future<DmConversation> open(String peerId);

  /// [peerUserId]'s public profile (QC-7), or null when the server will not show it (no
  /// such person, or one this user may not message).
  Future<DmPeerProfile?> peerProfile(String peerUserId);

  /// One page of [conversationId], oldest first: the newest page, or with [before] the
  /// page of messages older than that message id (QC-4).
  Future<DmMessagePage> messages(String conversationId, {String? before});

  /// Sends [body]; with [fileUrl], as a file message (QC-3).
  Future<DirectMessage> send(
    String conversationId,
    String body, {
    String? fileUrl,
  });

  /// Uploads [file] to [conversationId] and answers its `fileUrl` (QC-3).
  ///
  /// Checks [DmAttachmentRules] first, so a refused file never leaves the device.
  Future<String> uploadAttachment(
    String conversationId,
    ChosenDocument file, {
    void Function(int sent, int total)? onProgress,
  });

  /// An attachment's bytes, by its file id.
  Future<Uint8List> attachment(String fileObjectId);

  /// The content filter's terms, for warning about a draft before it is sent (QC-5).
  Future<List<DmFilterTerm>> filterTerms();

  Future<void> markRead(String conversationId);

  /// Every conversation this user is in, newest activity first (`WN-260`).
  ///
  /// The list web's Messages page is built from. [unread] is a filter over it rather than
  /// a second request, because they are the same endpoint and the same payload.
  Future<List<DmConversation>> conversations();

  /// Conversations with unread replies, for NOT-1's notification centre.
  Future<List<DmConversation>> unread();
}

/// The shipped implementation (WIR-19). Reachable because of BEN-1.
///
/// **The platform's own DM system, not a chat vendor.** `INT-09` is recorded as "chat
/// vendor unselected"; these routes make that selection unnecessary rather than pending.
class HttpQChat implements QChat {
  const HttpQChat(this._dio);

  final Dio _dio;

  static String get peersEndpoint =>
      '${ApiConstants.versionedUrl}/messages/peers/support';
  static String get openEndpoint =>
      '${ApiConstants.versionedUrl}/messages/conversations/open';
  static String get peerProfileEndpoint =>
      '${ApiConstants.versionedUrl}/messages/peers/profile';
  static String get sendEndpoint => '${ApiConstants.versionedUrl}/messages';
  static String get conversationsEndpoint =>
      '${ApiConstants.versionedUrl}/messages/conversations';
  static String messagesEndpoint(String id) => '$conversationsEndpoint/$id';
  static String get attachmentUploadEndpoint =>
      '${ApiConstants.versionedUrl}/files/dm-attachment';
  static String get filterTermsEndpoint =>
      '${ApiConstants.versionedUrl}/messages/filter-terms';
  static String fileEndpoint(String fileObjectId) =>
      '${ApiConstants.versionedUrl}/files/${Uri.encodeComponent(fileObjectId)}';
  static String readEndpoint(String id) => '$conversationsEndpoint/$id/read';

  /// `DM_MESSAGE_MAX_LENGTH`, checked here so an over-long message is a disabled control
  /// rather than a rejected request.
  static const int messageMaxLength = 4000;

  @override
  Future<List<DmPeer>> supportPeers() async {
    final Response<Object?> response = await _dio.get<Object?>(peersEndpoint);
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?> ? body['data'] : body;
    if (rows is! List) return const <DmPeer>[];
    return rows
        .whereType<Map<String, Object?>>()
        .map(DmPeer.fromJson)
        .nonNulls
        .toList();
  }

  @override
  Future<DmConversation> open(String peerId) async {
    final Response<Object?> response = await _dio.post<Object?>(
      openEndpoint,
      data: <String, Object?>{'peerUserId': peerId},
    );
    final Object? body = response.data;
    final DmConversation? conversation = body is Map<String, Object?>
        ? DmConversation.fromJson(body)
        : null;
    // A conversation with no id is one the user could never return to.
    if (conversation == null) throw FailureMapper.of(FailureKind.server);
    return conversation;
  }

  @override
  Future<DmPeerProfile?> peerProfile(String peerUserId) async {
    final Response<Object?> response = await _dio.post<Object?>(
      peerProfileEndpoint,
      data: <String, Object?>{'peerUserId': peerUserId},
    );
    final Object? body = response.data;
    return body is Map<String, Object?> ? DmPeerProfile.fromJson(body) : null;
  }

  /// How many messages a page asks for: the contract's default, said explicitly.
  static const int pageSize = 50;

  @override
  Future<DmMessagePage> messages(
    String conversationId, {
    String? before,
  }) async {
    final Response<Object?> response = await _dio.get<Object?>(
      messagesEndpoint(conversationId),
      // **Both of the contract's paging inputs** (QC-4). Neither was sent, so every
      // thread was its newest fifty messages and nothing said there were more.
      queryParameters: <String, Object?>{'limit': pageSize, 'before': ?before},
    );
    final Object? body = response.data;
    // The route returns `{ items, hasMore, nextCursor }` — newest page first.
    final Map<String, Object?>? page = body is Map<String, Object?>
        ? body
        : null;
    final Object? rows = page != null ? page['items'] : body;
    final List<DirectMessage> items = rows is! List
        ? <DirectMessage>[]
        : (rows
              .whereType<Map<String, Object?>>()
              .map(DirectMessage.fromJson)
              .nonNulls
              .toList()
            // Oldest first for reading. The server pages newest-first, which is right
            // for fetching and wrong for display.
            ..sort(
              (DirectMessage a, DirectMessage b) =>
                  a.sentAt.compareTo(b.sentAt),
            ));
    final Object? cursor = page?['nextCursor'];
    return DmMessagePage(
      items: items,
      // No cursor is no further page, whatever `hasMore` says: there would be nothing
      // to ask for it with.
      hasMore:
          page?['hasMore'] == true && cursor is String && cursor.isNotEmpty,
      nextCursor: cursor is String && cursor.isNotEmpty ? cursor : null,
    );
  }

  @override
  Future<DirectMessage> send(
    String conversationId,
    String body, {
    String? fileUrl,
  }) async {
    final String trimmed = body.trim();
    if (trimmed.isEmpty || trimmed.length > messageMaxLength) {
      throw FailureMapper.of(FailureKind.validation);
    }
    final Response<Object?> response;
    try {
      response = await _dio.post<Object?>(
        sendEndpoint,
        data: <String, Object?>{
          'conversationId': conversationId,
          'content': trimmed,
          // The server's own coercion, said rather than left to it (QC-3).
          'type': fileUrl == null ? 'text' : 'file',
          'fileUrl': ?fileUrl,
        },
      );
    } on DioException catch (error) {
      // **A refusal that names its reason is not a generic failure** (QC-5).
      final MessageBlocked? blocked = MessageBlocked.from(error.response?.data);
      if (blocked != null) throw blocked;
      rethrow;
    }
    final Object? data = response.data;
    final DirectMessage? sent = data is Map<String, Object?>
        ? DirectMessage.fromJson(data)
        : null;
    // A message the server took but the app cannot read would vanish from the thread.
    if (sent == null) throw FailureMapper.of(FailureKind.server);
    return sent;
  }

  @override
  Future<String> uploadAttachment(
    String conversationId,
    ChosenDocument file, {
    void Function(int sent, int total)? onProgress,
  }) async {
    if (DmAttachmentRules.check(file) != null) {
      throw FailureMapper.of(FailureKind.validation);
    }
    final FormData form = FormData.fromMap(<String, Object?>{
      'file': await MultipartFile.fromFile(
        file.path,
        filename: file.displayName,
        contentType: DioMediaType.parse(file.mimeType),
      ),
      // Required by the route, and not in the ticket: the server checks the uploader is
      // in this conversation (`files.controller.ts` `uploadDmAttachment`).
      'conversation_id': conversationId,
    });
    final Response<Object?> response = await _dio.post<Object?>(
      attachmentUploadEndpoint,
      data: form,
      onSendProgress: onProgress,
    );
    final Object? body = response.data;
    final Object? id = body is Map<String, Object?>
        ? body['fileObjectId']
        : null;
    // A 2xx with no id is a file the message could never point at.
    if (id is! String || id.isEmpty) throw FailureMapper.of(FailureKind.server);
    // Web's address for it (`dmFileUrlFromObjectId`), so either side can open it.
    return fileEndpoint(id);
  }

  @override
  Future<List<DmFilterTerm>> filterTerms() async {
    final Response<Object?> response = await _dio.get<Object?>(
      filterTermsEndpoint,
    );
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?> ? body['data'] : body;
    if (rows is! List) return const <DmFilterTerm>[];
    return rows
        .whereType<Map<String, Object?>>()
        .map(DmFilterTerm.fromJson)
        .nonNulls
        .toList();
  }

  @override
  Future<Uint8List> attachment(String fileObjectId) async {
    final Response<List<int>> response = await _dio.get<List<int>>(
      fileEndpoint(fileObjectId),
      options: Options(responseType: ResponseType.bytes),
    );
    final List<int>? bytes = response.data;
    if (bytes == null) throw FailureMapper.of(FailureKind.server);
    return Uint8List.fromList(bytes);
  }

  @override
  Future<void> markRead(String conversationId) async {
    await _dio.post<Object?>(readEndpoint(conversationId));
  }

  @override
  Future<List<DmConversation>> conversations() async {
    final Response<Object?> response = await _dio.get<Object?>(
      conversationsEndpoint,
    );
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?> ? body['data'] : body;
    if (rows is! List) return const <DmConversation>[];
    final List<DmConversation> all = rows
        .whereType<Map<String, Object?>>()
        .map(DmConversation.fromJson)
        .nonNulls
        .toList();
    // Newest activity first, the order web sorts its own list by. A conversation with no
    // timestamp sorts last rather than jumping the queue.
    all.sort((DmConversation a, DmConversation b) {
      final int at = a.lastMessageAt?.millisecondsSinceEpoch ?? 0;
      final int bt = b.lastMessageAt?.millisecondsSinceEpoch ?? 0;
      return bt.compareTo(at);
    });
    return all;
  }

  @override
  Future<List<DmConversation>> unread() async =>
      (await conversations()).where((DmConversation c) => c.hasUnread).toList();
}

/// Used where support cannot be messaged. Refuses.
class UnavailableQChat implements QChat {
  const UnavailableQChat();

  @override
  Future<List<DmPeer>> supportPeers() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<DmConversation> open(String peerId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<DmPeerProfile?> peerProfile(String peerUserId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<DmMessagePage> messages(
    String conversationId, {
    String? before,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<DirectMessage> send(
    String conversationId,
    String body, {
    String? fileUrl,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<String> uploadAttachment(
    String conversationId,
    ChosenDocument file, {
    void Function(int sent, int total)? onProgress,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<Uint8List> attachment(String fileObjectId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<List<DmFilterTerm>> filterTerms() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> markRead(String conversationId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<List<DmConversation>> conversations() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<List<DmConversation>> unread() async =>
      throw FailureMapper.of(FailureKind.unknown);
}

/// The server refused a message for its content (`MESSAGE_BLOCKED`, QC-5).
class MessageBlocked implements Exception {
  const MessageBlocked(this.terms);

  /// The terms that blocked it, as the server named them. May be empty.
  final List<String> terms;

  /// The refusal in a response body, or null when it is some other error.
  ///
  /// Looked for where web looks (`isMessageBlockedError`): the oRPC error's `data`, the
  /// top level, and a nested `error`, so a change of envelope does not turn it back into
  /// "something went wrong".
  static MessageBlocked? from(Object? body) {
    if (body is! Map) return null;
    for (final Object? place in <Object?>[body['data'], body, body['error']]) {
      if (place is Map && place['code'] == code) {
        final Object? blocked = place['blocked'];
        return MessageBlocked(<String>[
          if (blocked is List)
            for (final Object? term in blocked)
              if (term is String && term.trim().isNotEmpty) term.trim(),
        ]);
      }
    }
    return null;
  }

  /// `MESSAGE_BLOCKED_ERROR_CODE` in `messages.service.ts`.
  static const String code = 'MESSAGE_BLOCKED';
}

/// Why an attachment was refused before upload (QC-3).
enum DmAttachmentRefusal { unsupported, tooLarge }

/// QChat's own attachment limits (QC-3, decision D-2).
///
/// **The chat's, not the document picker's.** Miguel's ruling (2026-10-10): reuse the
/// picker (camera and files) but judge the file by what web accepts in a chat
/// (`upload-dm-attachment.ts`): 10 MB, PDF, Word and five image types. The documents
/// flow takes any image, so a HEIC photo it would accept is refused here, as web refuses
/// it. Checked before upload, so a refused file never leaves the device.
abstract final class DmAttachmentRules {
  /// `DM_ATTACHMENT_MAX_BYTES`, the server's own limit.
  static const int maxBytes = 10 * 1024 * 1024;

  static const Set<String> mimeTypes = <String>{
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/bmp',
  };

  /// Null when [file] may be sent.
  static DmAttachmentRefusal? check(ChosenDocument file) {
    if (!mimeTypes.contains(file.mimeType.toLowerCase())) {
      return DmAttachmentRefusal.unsupported;
    }
    if (file.sizeBytes <= 0 || file.sizeBytes > maxBytes) {
      return DmAttachmentRefusal.tooLarge;
    }
    return null;
  }
}

/// Opens a support conversation, with the user's context attached (FR-SUP-03).
///
/// **The context is a first message, not metadata.** FR-SUP-03's requirement is that the
/// user is "not asked to explain where they are"; the platform's DM system has no context
/// field, so the only way an agent sees it is to say it. It is sent as a `system` message
/// so the thread shows it as a note rather than as something the user typed.
class PlatformSupportChat {
  const PlatformSupportChat(this._messages);

  final QChat _messages;

  /// Opens a conversation with the first available peer, and posts the context note.
  ///
  /// Returns null when nobody is available. **Not an exception**: an empty support roster
  /// is a real state, and FND-4's hotline is the channel that still works.
  Future<DmConversation?> start(SupportContext context) async {
    final List<DmPeer> available = await _messages.supportPeers();
    if (available.isEmpty) return null;

    final DmPeer peer = available.first;

    // **An existing thread is reopened, not reintroduced** (`WN-269`). `open` gets *or
    // creates*, and the note was posted every time — so pressing "Chat with us" three
    // times filed three "Opened from …" lines into the same conversation, ahead of
    // whatever the user actually wanted to say. The server already tells us whether a
    // thread exists; the field was parsed and never read.
    final String? existing = peer.existingConversationId?.trim();
    if (existing != null && existing.isNotEmpty) {
      return DmConversation(id: existing);
    }

    final DmConversation conversation = await _messages.open(peer.id);
    // **And not onto a thread that already has messages** (`WN-297`). The roster is a
    // snapshot: two opens racing each other — the spammed control, or a second device —
    // both read "no conversation yet", and the server's `open` answers the same existing
    // thread to both. The conversation it answers with says whether anything has been
    // said in it, so the note is skipped without a second request.
    final bool isUsed =
        conversation.lastMessageAt != null ||
        (conversation.lastMessagePreview?.isNotEmpty ?? false);
    if (isUsed) return conversation;
    try {
      // Once, on the conversation this call created. It is the agent's "where are you",
      // and a first line — not a running commentary on every visit to the Help screen.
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
  DmConversation conversation, {
  required String title,
}) => AppNotification(
  id: supportConversationNotificationId(conversation.id),
  // **`message`, the category the banner for the same reply uses** (NTF-5). This said
  // `account` from before `message` existed (`WN-150`), so one reply was two categories:
  // switching Messages off silenced the banner and left a card labelled as an account
  // notice. A person writing to this user is a message, not the system telling them
  // something.
  category: NotificationCategory.message,
  title: title,
  // **Not the preview** (`WN-259`). This carried `lastMessagePreview` verbatim, which is
  // how a notary's message reading "…document password: AMcF-dKuw4vX…" arrived as the
  // body of a notification. Web puts the message text in the card for exactly one kind —
  // a commission-hearing notice, which is a scheduling instruction and useless
  // summarised — and names the sender for everything else. The message itself is in the
  // thread the card opens.
  body: conversation.hearingPreview ?? '',
  receivedAt: conversation.lastMessageAt ?? DateTime.now(),
  // **The conversation that replied, not the help menu** (`WN-255`). This used to be a
  // bare `/help`, which lands on "How can we help?" — a list of channels, with the thread
  // the notification is about nowhere on it. Worse, the Chat control there calls
  // `PlatformSupportChat.start`, which opens a conversation with the *first available
  // peer* and posts a fresh context note: a user following a reply could end up in a
  // different thread than the one that replied to them.
  deepLink: helpConversationDeepLink(conversation.id),
);

/// Where Help opens when no conversation is named. A path, resolved against the FR-NAV-07
/// registry.
const String helpDeepLink = '/help';

/// Stored support cards, rewritten to one card per conversation under `message` (NTF-5).
///
/// **The inbox on disk can hold cards from before two changes.** `WN-256` re-keyed new
/// cards from `dm:<id>` to `support-reply-<id>`, and until NTF-5 a card was saved as
/// `account` (mark-read writes the merged list back, derived cards included). Merging by
/// id alone would then show one conversation twice, or once under the wrong switch. Each
/// conversation keeps its newest card, with its read state; everything else is untouched.
NotificationInbox withCanonicalSupportCards(NotificationInbox inbox) {
  final List<AppNotification> out = <AppNotification>[];
  final Map<String, int> slot = <String, int>{};
  for (final AppNotification n in inbox.notifications) {
    final String? conversationId = supportConversationIdFromNotificationId(
      n.id,
    );
    if (conversationId == null) {
      out.add(n);
      continue;
    }
    final AppNotification card = AppNotification(
      id: supportConversationNotificationId(conversationId),
      category: NotificationCategory.message,
      title: n.title,
      body: n.body,
      receivedAt: n.receivedAt,
      isRead: n.isRead,
      deepLink: n.deepLink,
    );
    final int? at = slot[card.id];
    if (at == null) {
      slot[card.id] = out.length;
      out.add(card);
    } else if (card.receivedAt.isAfter(out[at].receivedAt)) {
      out[at] = card;
    }
  }
  return NotificationInbox(out);
}

/// The inbox id every notification about [conversationId] shares (`WN-256`).
///
/// **One conversation is one card.** Two things announce a support message: the socket
/// alert, which fires the moment it arrives and knows only that *something* came, and this
/// merged entry, which is read from `unread()` and carries the server's own preview. They
/// were keyed `dm:<id>` and `support-reply-<id>` — two ids for one event, so
/// `NotificationInbox.merge` could not collapse them and the centre showed the same reply
/// twice: once with the message in it and once saying "New message" and going nowhere.
///
/// Sharing the id makes the merge do what it was written to do. The live entry wins, which
/// is the right way round — it has the preview and the read state follows the thread.
String supportConversationNotificationId(String conversationId) =>
    'support-reply-$conversationId';

/// The first web link in [content], or null when there is none (`WN-271`).
///
/// **Because the server sends links as prose.** A signing request arrives as
/// "Open this link to sign:" followed by a bare URL on its own line — composed for an
/// email, where a client can click it. On a phone it rendered as plain `Text`: not
/// tappable, not even selectable, so the one action the message exists to offer could not
/// be taken.
///
/// Deliberately conservative. Only `http` and `https`, only the first match, and trailing
/// punctuation is trimmed — a sentence ending "…/sign." must not produce a URL with a full
/// stop in it. Anything it cannot read confidently is left as text, which is the state the
/// message was already in.
Uri? firstLinkIn(String content) {
  for (final String word in content.split(RegExp(r'\s+'))) {
    // Punctuation around the address belongs to the sentence: "(https://…/a)" and
    // "…/sign." are a link in brackets and a link ending a sentence, not addresses with
    // brackets and full stops in them.
    final String candidate = word
        .replaceAll(RegExp(r'^[(\[<]+'), '')
        .replaceAll(RegExp(r'[)\]>.,;:]+$'), '');
    if (!candidate.startsWith('http://') && !candidate.startsWith('https://')) {
      continue;
    }
    final Uri? uri = Uri.tryParse(candidate);
    if (uri != null && uri.host.isNotEmpty) return uri;
  }
  return null;
}

/// The legacy id direct-message alerts were stored under before `WN-256`.
const String _legacyDmIdPrefix = 'dm:';

/// The conversation an inbox entry is about, read back out of its id (`WN-258`).
///
/// **Because the inbox is on disk, and disk outlives a fix.** The deep link is written
/// into each entry at the moment it arrives and then persisted; a "New message" card
/// stored before the link existed has `deepLink: null` forever, because `merge` only
/// rewrites a row when a *new* event with the same id arrives. Rebuilding the app does not
/// heal it — the user taps the same dead card and concludes nothing was fixed.
///
/// The id already carries the conversation, so the destination can be recomputed rather
/// than migrated. Legacy `dm:` ids are read too: they are what every card stored before
/// `WN-256` is keyed by.
///
/// Null for an id that names no conversation, which is every other kind of notification.
String? supportConversationIdFromNotificationId(String notificationId) {
  const String replyPrefix = 'support-reply-';
  for (final String prefix in <String>[replyPrefix, _legacyDmIdPrefix]) {
    if (!notificationId.startsWith(prefix)) continue;
    final String id = notificationId.substring(prefix.length).trim();
    if (id.isNotEmpty) return id;
  }
  return null;
}

/// The query the Messages screen reads to open one conversation directly.
const String conversationQueryKey = 'conversation';

/// Kept for the callers that still say `help…`; the name moved with the destination.
@Deprecated('Use conversationQueryKey — the destination is /messages (WN-260).')
const String helpConversationQueryKey = conversationQueryKey;

/// Mobile's Messages surface, which is where a conversation now opens (`WN-260`).
const String messagesDeepLink = '/messages';

/// Where a reply in [conversationId] sends the user (`WN-255`, retargeted by `WN-260`).
///
/// **`/messages?conversation=<id>`, which is web's own address for it.** This pointed at
/// Help, because the thread began life as a state of the Help screen — so a message from
/// a notary about a client's own deed opened under "Help", filed beside the hotline and
/// the FAQ. Web has a Messages page and links to it; mobile now has the same, reached as
/// a pushed route rather than a fifth tab, so Annex A-2's four-destination bar is
/// untouched.
/// The in-app route for one conversation. The same path a notification links to, so Help
/// and the notification centre cannot open the same thread two different ways.
String messagesConversationRoute(String conversationId) =>
    helpConversationDeepLink(conversationId);

String helpConversationDeepLink(String conversationId) =>
    '$messagesDeepLink?$conversationQueryKey=${Uri.encodeQueryComponent(conversationId)}';
