import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/support/support_context.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';

/// `WN-255`/`WN-260` — a notification about a reply opens the reply, on Messages.
///
/// Landing on Help's channel menu asked the user to find their own way back to the thread
/// the notification was about — and the Chat control there calls
/// `PlatformSupportChat.start`, which opens a conversation with the *first available
/// peer*, so following a reply could put them in a different conversation than the one
/// answering them. `WN-260` moved the destination to `/messages?conversation=`, which is
/// web's own address for it; these assertions moved with it.
class _FakeSupportMessages implements SupportMessages {
  _FakeSupportMessages();

  final List<String> threadsRead = <String>[];
  final List<String> marked = <String>[];

  /// Proves the screen never fell back to "open a conversation with whoever is free".
  ///
  /// `peers()` is not the signal: the menu probes it to decide whether to offer Chat at
  /// all. `open()` is the one that picks a peer, and it is the path a followed reply must
  /// never take.
  final List<String> openedWithPeer = <String>[];

  @override
  Future<List<SupportPeer>> peers() async => const <SupportPeer>[
    SupportPeer(id: 'peer-1', name: 'Support'),
  ];

  @override
  Future<SupportConversation> open(String peerId) async {
    openedWithPeer.add(peerId);
    return SupportConversation(id: 'opened-with-$peerId');
  }

  @override
  Future<List<DirectMessage>> messages(String conversationId) async {
    threadsRead.add(conversationId);
    return <DirectMessage>[
      DirectMessage(
        id: 'm1',
        senderId: 'peer-1',
        senderName: 'Support',
        content: 'We looked into it',
        sentAt: DateTime.utc(2026, 9, 23),
      ),
    ];
  }

  @override
  Future<DirectMessage> send(String conversationId, String body) async =>
      DirectMessage(
        id: 'm2',
        senderId: 'me',
        senderName: 'You',
        content: body,
        sentAt: DateTime.utc(2026, 9, 23),
      );

  @override
  Future<void> markRead(String conversationId) async =>
      marked.add(conversationId);

  /// When true the list refuses, leaving the header to the message sender alone.
  bool listRefused = false;

  @override
  Future<List<SupportConversation>> conversations() async {
    if (listRefused) throw StateError('no list');
    return <SupportConversation>[
      const SupportConversation(
        id: 'conv-7',
        participantNames: <String>['You', 'Support'],
        participantIds: <String>['me', 'peer-1'],
      ),
    ];
  }

  @override
  Future<List<SupportConversation>> unread() async =>
      const <SupportConversation>[];
}

/// `WN-269` — pressing "Chat with us" twice does not introduce you twice.
class _PeerWithThread implements SupportMessages {
  _PeerWithThread({this.existing});

  final String? existing;
  final List<String> opened = <String>[];
  final List<String> sent = <String>[];

  @override
  Future<List<SupportPeer>> peers() async => <SupportPeer>[
    SupportPeer(
      id: 'peer-1',
      name: 'Support',
      existingConversationId: existing,
    ),
  ];

  @override
  Future<SupportConversation> open(String peerId) async {
    opened.add(peerId);
    return const SupportConversation(id: 'conv-new');
  }

  @override
  Future<List<DirectMessage>> messages(String conversationId) async =>
      const <DirectMessage>[];

  @override
  Future<DirectMessage> send(String conversationId, String body) async {
    sent.add(body);
    return DirectMessage(
      id: 'm',
      senderId: 'me',
      senderName: 'You',
      content: body,
      sentAt: DateTime.utc(2026, 9, 23),
    );
  }

  @override
  Future<void> markRead(String conversationId) async {}

  @override
  Future<List<SupportConversation>> conversations() async =>
      const <SupportConversation>[];

  @override
  Future<List<SupportConversation>> unread() async =>
      const <SupportConversation>[];
}

void main() {
  group(
    '`WN-269` — the context note is a first line, not a running commentary',
    () {
      test(
        'an existing thread is reopened without reintroducing the user',
        () async {
          final _PeerWithThread messages = _PeerWithThread(existing: 'conv-7');

          final SupportConversation? opened = await PlatformSupportChat(
            messages,
          ).start(const SupportContext(routeName: 'help'));

          expect(opened?.id, 'conv-7');
          expect(
            messages.sent,
            isEmpty,
            reason:
                'pressing Chat three times filed three "Opened from…" lines',
          );
          expect(messages.opened, isEmpty, reason: 'nothing to create');
        },
      );

      test('and a first conversation still gets its one note', () async {
        final _PeerWithThread messages = _PeerWithThread();

        final SupportConversation? opened = await PlatformSupportChat(
          messages,
        ).start(const SupportContext(routeName: 'help'));

        expect(opened?.id, 'conv-new');
        expect(messages.opened, <String>['peer-1']);
        expect(messages.sent.single, startsWith('Opened from help'));
      });
    },
  );

  late _FakeSupportMessages messages;

  setUp(() => messages = _FakeSupportMessages());

  Future<void> pumpMessages(
    WidgetTester tester, {
    String? conversationId,
  }) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [supportMessagesProvider.overrideWithValue(messages)],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: AnalyticsScope(
            service: AnalyticsService(
              sink: RecordingAnalyticsSink(),
              consent: AnalyticsConsent.unknown,
              releaseTag: const ReleaseTag(
                version: '1.0.0',
                build: '1',
                environment: 'test',
              ),
            ),
            child: MessagesRoute(onBack: () {}, conversationId: conversationId),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'a named conversation opens its thread, not the conversation list',
    (WidgetTester tester) async {
      await pumpMessages(tester, conversationId: 'conv-7');

      expect(find.byType(SupportChatScreen), findsOneWidget);
      expect(messages.threadsRead, <String>['conv-7']);
      expect(
        messages.openedWithPeer,
        isEmpty,
        reason: 'the thread was named; no peer should be picked for the user',
      );
    },
  );

  testWidgets('`WN-266` — the thread says who you are talking to', (
    WidgetTester tester,
  ) async {
    await pumpMessages(tester, conversationId: 'conv-7');

    // "Message us" over a thread and a box to type in never said who was at the other
    // end — support, or the notary writing about your own deed. Web's header has carried
    // the peer's name and initials all along.
    expect(find.text('Support'), findsWidgets);
    expect(find.text('Message us'), findsNothing);
  });

  testWidgets('and falls back to the sender when the list has not arrived', (
    WidgetTester tester,
  ) async {
    // A deep link carries an id and nothing else. The messages already name their
    // sender, so the header need not wait for the conversation list.
    messages.listRefused = true;
    await pumpMessages(tester, conversationId: 'conv-7');

    expect(find.text('Support'), findsWidgets);
  });

  testWidgets('and it is marked read, because the user is looking at it', (
    WidgetTester tester,
  ) async {
    await pumpMessages(tester, conversationId: 'conv-7');

    expect(messages.marked, <String>['conv-7']);
  });

  testWidgets('no conversation named leaves the menu exactly as it was', (
    WidgetTester tester,
  ) async {
    await pumpMessages(tester);

    expect(find.byType(SupportChatScreen), findsNothing);
    expect(messages.threadsRead, isEmpty);
  });

  testWidgets('a second reply followed while Help is open switches thread', (
    WidgetTester tester,
  ) async {
    // Help is a shell branch: the query changes without the state being rebuilt, so
    // `initState` alone would let the second tap appear to do nothing.
    await pumpMessages(tester, conversationId: 'conv-7');
    await pumpMessages(tester, conversationId: 'conv-8');

    expect(messages.threadsRead, <String>['conv-7', 'conv-8']);
  });
}
