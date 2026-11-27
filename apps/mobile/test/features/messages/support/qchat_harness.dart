import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import 'package:mobile/core/analytics/analytics_scope.dart';
import 'package:mobile/core/analytics/analytics_service.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/shell/shell_provider.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/messages/data/dm_events.dart';
import 'package:mobile/features/messages/data/message_filter.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../../core/shell/in_memory_secure_store.dart';

/// The shared QChat test harness (QC-11, PAL-122).
///
/// Every QChat ticket's tests go through here: one fake client that records what it was
/// asked, one pump that builds the Messages route the way the app does (theme, string
/// catalogue, analytics scope, the providers the route reads), so no ticket grows its own
/// slightly different rig.

/// A QChat client that answers from memory and records every call.
class FakeQChat implements QChat {
  FakeQChat({
    List<DmPeer> supportPeers = const <DmPeer>[],
    this.supportPeersFail = false,
    List<DmConversation> conversations = const <DmConversation>[],
    Map<String, List<DirectMessage>> threads =
        const <String, List<DirectMessage>>{},
    this.openAnswer,
  }) : _supportPeers = supportPeers,
       conversationList = conversations,
       _threads = threads;

  final List<DmPeer> _supportPeers;
  bool supportPeersFail;

  /// What `conversations` answers; a test may replace it between calls.
  List<DmConversation> conversationList;

  /// When set, `messages` waits for it: a thread fetch held in flight.
  Completer<void>? holdThreads;
  final Map<String, List<DirectMessage>> _threads;

  /// What `open` answers. Null answers a conversation named `opened-<peerId>`.
  DmConversation? Function(String peerId)? openAnswer;

  int supportPeersCalls = 0;
  final List<String> opened = <String>[];
  final List<String> threadsRead = <String>[];
  final List<(String, String)> sent = <(String, String)>[];

  /// The `fileUrl` each send carried, parallel to [sent].
  final List<String?> sentFileUrls = <String?>[];

  /// Every upload asked for, by display name.
  final List<String> uploaded = <String>[];

  /// When true, an upload fails as a dropped connection would.
  bool uploadFails = false;

  /// What `attachment` answers, by file id. A missing id fails.
  Map<String, Uint8List> files = <String, Uint8List>{};
  final List<String> markedRead = <String>[];

  @override
  Future<List<DmPeer>> supportPeers() async {
    supportPeersCalls++;
    if (supportPeersFail) throw FailureMapper.of(FailureKind.offline);
    return _supportPeers;
  }

  @override
  Future<DmConversation> open(String peerId) async {
    opened.add(peerId);
    return openAnswer?.call(peerId) ??
        DmConversation(id: 'opened-$peerId', participantIds: <String>[peerId]);
  }

  /// What `peerProfile` answers, by peer id; [profileFails] makes it fail instead.
  Map<String, DmPeerProfile> profiles = <String, DmPeerProfile>{};
  bool profileFails = false;
  final List<String> profilesAsked = <String>[];

  @override
  Future<DmPeerProfile?> peerProfile(String peerUserId) async {
    profilesAsked.add(peerUserId);
    if (profileFails) throw FailureMapper.of(FailureKind.offline);
    return profiles[peerUserId];
  }

  /// Every `before` cursor a thread read was asked with, in order (null: newest page).
  final List<String?> pagesAsked = <String?>[];

  /// Older pages by the cursor that asks for them (QC-4): the items, and the next cursor
  /// (null: that page is the oldest). A cursor with no entry fails, as a dropped
  /// connection would.
  Map<String, (List<DirectMessage>, String?)> olderPages =
      <String, (List<DirectMessage>, String?)>{};

  /// The newest page's next cursor; null means the thread has no older page.
  String? firstCursor;

  @override
  Future<DmMessagePage> messages(
    String conversationId, {
    String? before,
  }) async {
    threadsRead.add(conversationId);
    pagesAsked.add(before);
    await holdThreads?.future;
    if (before == null) {
      return DmMessagePage(
        items: _threads[conversationId] ?? const <DirectMessage>[],
        hasMore: firstCursor != null,
        nextCursor: firstCursor,
      );
    }
    final (List<DirectMessage>, String?)? page = olderPages[before];
    if (page == null) throw FailureMapper.of(FailureKind.offline);
    return DmMessagePage(
      items: page.$1,
      hasMore: page.$2 != null,
      nextCursor: page.$2,
    );
  }

  /// When set, `send` fails with it (after recording the attempt in [sendAttempts]).
  FailureKind? sendFailsWith;

  /// When set, `send` waits for it before answering.
  Completer<void>? holdSend;

  /// Every send asked for, failed or not.
  int sendAttempts = 0;

  @override
  Future<DirectMessage> send(
    String conversationId,
    String body, {
    String? fileUrl,
  }) async {
    final MessageBlocked? refusal = refuseWith;
    if (refusal != null) throw refusal;
    sendAttempts++;
    await holdSend?.future;
    final FailureKind? failure = sendFailsWith;
    if (failure != null) throw FailureMapper.of(failure);
    sent.add((conversationId, body));
    sentFileUrls.add(fileUrl);
    return DirectMessage(
      id: 'sent-${sent.length}',
      senderId: 'me',
      senderName: 'Me',
      content: body,
      sentAt: DateTime.utc(2026, 10, 10, 12),
      fileUrl: fileUrl,
    );
  }

  @override
  Future<String> uploadAttachment(
    String conversationId,
    ChosenDocument file, {
    void Function(int sent, int total)? onProgress,
  }) async {
    uploaded.add(file.displayName);
    if (uploadFails) throw FailureMapper.of(FailureKind.offline);
    return 'https://api.example/api/v1/files/up-${uploaded.length}';
  }

  /// What `filterTerms` answers; [termsFail] makes it fail instead.
  List<DmFilterTerm> terms = const <DmFilterTerm>[];
  bool termsFail = false;

  /// When set, `send` refuses with it, as the server refuses a blocked message.
  MessageBlocked? refuseWith;

  @override
  Future<List<DmFilterTerm>> filterTerms() async {
    if (termsFail) throw FailureMapper.of(FailureKind.offline);
    return terms;
  }

  @override
  Future<Uint8List> attachment(String fileObjectId) async {
    final Uint8List? bytes = files[fileObjectId];
    if (bytes == null) throw FailureMapper.of(FailureKind.notFound);
    return bytes;
  }

  @override
  Future<void> markRead(String conversationId) async =>
      markedRead.add(conversationId);

  @override
  Future<List<DmConversation>> conversations() async => conversationList;

  @override
  Future<List<DmConversation>> unread() async =>
      conversationList.where((DmConversation c) => c.hasUnread).toList();
}

/// A QChat event source the test drives by hand (QC-2), recording who listens.
class FakeDmEvents implements DmEvents {
  final List<(String, StreamController<DirectMessage>)> _open =
      <(String, StreamController<DirectMessage>)>[];
  final StreamController<String> _updates =
      StreamController<String>.broadcast();
  final StreamController<DmRead> _reads = StreamController<DmRead>.broadcast();

  /// Every `messagesIn` listen and cancel, in order.
  final List<String> joined = <String>[];
  final List<String> left = <String>[];

  /// How many listeners [conversationId] has right now.
  int listeners(String conversationId) => _open
      .where(
        ((String, StreamController<DirectMessage>) e) => e.$1 == conversationId,
      )
      .length;

  /// The server emitting `dm:message` for [conversationId].
  void deliver(String conversationId, DirectMessage message) {
    for (final (String id, StreamController<DirectMessage> c) in _open) {
      if (id == conversationId) c.add(message);
    }
  }

  /// The server emitting `dm:conversation-updated`.
  void update(String conversationId) => _updates.add(conversationId);

  /// The server emitting `dm:read`: [readerUserId] read [conversationId] up to [at].
  void read(String conversationId, String readerUserId, DateTime at) =>
      _reads.add(
        DmRead(
          conversationId: conversationId,
          readerUserId: readerUserId,
          readAt: at,
        ),
      );

  @override
  Stream<String> get conversationUpdates => _updates.stream;

  @override
  Stream<DmRead> get reads => _reads.stream;

  @override
  Stream<DirectMessage> messagesIn(String conversationId) {
    late final StreamController<DirectMessage> c;
    late final (String, StreamController<DirectMessage>) entry;
    c = StreamController<DirectMessage>(
      onListen: () {
        joined.add(conversationId);
        entry = (conversationId, c);
        _open.add(entry);
      },
      onCancel: () {
        left.add(conversationId);
        _open.remove(entry);
      },
    );
    return c.stream;
  }
}

/// A reachability probe a test sets by hand (QC-10).
class FakeProbe implements ConnectivityProbe {
  Reachability answer = Reachability.reachable;

  @override
  Future<Reachability> probe() async => answer;

  @override
  Future<bool> isReachable() async => answer == Reachability.reachable;
}

/// A connectivity monitor that starts online and checks a [FakeProbe].
ConnectivityMonitor fakeConnectivity([FakeProbe? probe]) =>
    ConnectivityMonitor(probe: probe ?? FakeProbe());

/// The signed-in user every QChat test reads as.
const UserProfile qchatSelf = UserProfile(
  id: 'me',
  name: 'Maria Client',
  email: 'maria@example.com',
);

/// One message, with only what a test usually cares about.
DirectMessage dm(
  String id, {
  String senderId = 'peer',
  String content = 'hello',
  DateTime? at,
  bool isRead = false,
}) => DirectMessage(
  id: id,
  senderId: senderId,
  senderName: senderId == 'me' ? 'Me' : 'Atty. Reyes',
  content: content,
  sentAt: at ?? DateTime.utc(2026, 10, 10, 9),
  isRead: isRead,
);

/// Pumps the Messages route as the app builds it.
///
/// [documents] is the user's documents list, which is where QC-1's "your notaries" come
/// from. [conversationId] opens a thread directly, as a notification does.
Future<void> pumpMessages(
  WidgetTester tester, {
  required FakeQChat qchat,
  FakeDmEvents? events,
  List<DocumentSummary> documents = const <DocumentSummary>[],
  String? conversationId,
  ConnectivityMonitor? connectivity,
  List overrides = const [],
}) async {
  SharedPreferences.setMockInitialValues(<String, Object>{});
  final SharedPreferences prefs = await SharedPreferences.getInstance();
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        qChatProvider.overrideWithValue(qchat),
        dmEventsProvider.overrideWithValue(events ?? FakeDmEvents()),
        documentListControllerProvider.overrideWith(
          () => _FixedDocuments(documents),
        ),
        currentProfileProvider.overrideWith((Ref ref) async => qchatSelf),
        notificationPresenterProvider.overrideWithValue(_SilentPresenter()),
        sharedPreferencesProvider.overrideWithValue(prefs),
        connectivityMonitorProvider.overrideWithValue(
          connectivity ?? fakeConnectivity(),
        ),
        notificationStorageProvider.overrideWithValue(InMemorySecureStore()),
        ...overrides,
      ],
      child: MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: AnalyticsScope(
          service: AnalyticsService.disabled(),
          child: MessagesRoute(onBack: () {}, conversationId: conversationId),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

class _FixedDocuments extends DocumentListController {
  _FixedDocuments(this.rows);
  final List<DocumentSummary> rows;

  @override
  Future<DocumentList> build() async => DocumentList(documents: rows);
}

class _SilentPresenter implements NotificationPresenter {
  @override
  Future<void> dismissAll() async {}

  @override
  Future<void> dismiss(String payloadId) async {}

  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async {}

  @override
  Stream<String> get taps => const Stream<String>.empty();

  @override
  Future<String?> takeLaunchTap() async => null;
}

/// A presenter that shows nothing, for a `MessageAlerts` under test.
class NoPresenter implements NotificationPresenter {
  @override
  Future<void> dismissAll() async {}
  @override
  Future<void> dismiss(String payloadId) async {}
  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async {}
  @override
  Stream<String> get taps => const Stream<String>.empty();
  @override
  Future<String?> takeLaunchTap() async => null;
}

/// A socket that records what was emitted and delivers events on demand. A delivered
/// `connect` marks it connected, as the real one is when the handler runs.
class FakeSocket implements io.Socket {
  final Map<String, void Function(Object?)> handlers =
      <String, void Function(Object?)>{};
  final List<(String, Object?)> emitted = <(String, Object?)>[];

  /// What was emitted, as `event conversationId`.
  List<String> get log => <String>[
    for (final (String event, Object? data) in emitted)
      '$event ${(data as Map<Object?, Object?>?)?['conversationId']}',
  ];

  @override
  bool connected = false;

  void deliver(String event, Object? data) {
    if (event == 'connect') connected = true;
    handlers[event]?.call(data);
  }

  @override
  Function() on(String event, dynamic Function(dynamic) handler) {
    handlers[event] = (Object? data) => handler(data);
    return () => handlers.remove(event);
  }

  @override
  void emit(String event, [dynamic data]) => emitted.add((event, data));

  @override
  io.Socket connect() => this;

  @override
  void dispose() {}

  @override
  void clearListeners() => handlers.clear();

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
