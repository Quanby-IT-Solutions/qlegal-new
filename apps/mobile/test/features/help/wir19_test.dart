import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/core/support/support_context.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';

import 'package:mobile/core/support/support_contact.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

class _Router implements HttpClientAdapter {
  _Router({this.answers = const <String, String>{}});

  final Map<String, String> answers;
  final List<RequestOptions> sent = <RequestOptions>[];

  List<String> get paths =>
      sent.map((RequestOptions o) => o.path.split('/v1').last).toList();

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    for (final MapEntry<String, String> entry in answers.entries) {
      if (options.path.endsWith(entry.key) ||
          options.path.contains(entry.key)) {
        return ResponseBody.fromString(
          entry.value,
          200,
          headers: <String, List<String>>{
            Headers.contentTypeHeader: <String>[Headers.jsonContentType],
          },
        );
      }
    }
    return ResponseBody.fromString(
      '{}',
      500,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

Dio shellLike(HttpClientAdapter a) {
  final Dio dio = Dio()..httpClientAdapter = a;
  dio.interceptors.add(
    ShellInterceptor(
      policy: const NetworkPolicy(),
      connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      client: dio,
      sleep: (Duration _) async {},
    ),
  );
  return dio;
}

const String peerBody =
    '[{"id":"ena-1","name":"Support Team","email":"help@example.com",'
    '"isVerified":true,"existingConversationId":null,'
    '"supportTag":"Tech issues"}]';

const String conversationBody =
    '{"id":"conv-1","participantIds":["me","ena-1"],'
    '"participantNames":["Me","Support Team"],"participantVerified":[true,true],'
    '"lastMessagePreview":"How can we help?","lastMessageAt":"2026-08-28T10:00:00Z",'
    '"unreadCount":0}';

const SupportContact _contact = SupportContact(
  hotline: '+63 2 8888 0000',
  hours: 'Mon-Fri, 9am to 6pm',
);

/// The help screen with the chat card switched on or off — the thing the criterion is
/// actually about.
Widget helpWith({required bool isChatAvailable}) => HelpScreen(
  contact: _contact,
  isChatAvailable: isChatAvailable,
  onChat: () {},
  onCall: () {},
  onRefresher: () {},
  onBrowseQuestions: _noBrowse,
  onOpenFaq: (FaqItem _) {},
  onLeaveMessage: () {},
  onOpenTopic: (HelpEntry _) {},
);

/// WIR-19 — FR-SUP-01, FR-SUP-02, FR-SUP-03, SF-27, INT-09.
void main() {
  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 and AC 4 — a conversation opens, and chat is never offered when it is not there.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR19-T01 — INT-09 without a vendor', () {
    test('the routes are the platform\'s own DM system', () {
      expect(
        HttpSupportMessages.peersEndpoint,
        endsWith('/messages/peers/support'),
      );
      expect(
        HttpSupportMessages.openEndpoint,
        endsWith('/messages/conversations/open'),
      );
      expect(HttpSupportMessages.sendEndpoint, endsWith('/messages'));
      expect(
        HttpSupportMessages.readEndpoint('conv-1'),
        endsWith('/messages/conversations/conv-1/read'),
      );
    });

    test('a peer is read with the platform\'s own issue label', () async {
      final List<SupportPeer> peers = await HttpSupportMessages(
        shellLike(
          _Router(answers: <String, String>{'peers/support': peerBody}),
        ),
      ).peers();
      // Shown as it arrives: two vocabularies for the same team is how a user picks the
      // wrong one.
      expect(peers.single.supportTag, 'Tech issues');
      expect(peers.single.name, 'Support Team');
    });

    test('opening asks for the peer the roster named', () async {
      final _Router r = _Router(
        answers: <String, String>{
          'peers/support': peerBody,
          'conversations/open': conversationBody,
          '/messages': conversationBody,
        },
      );
      final SupportConversation? conversation = await PlatformSupportChat(
        HttpSupportMessages(shellLike(r)),
      ).start(const SupportContext(routeName: '/request/new'));

      expect(conversation!.id, 'conv-1');
      expect(r.paths.first, '/messages/peers/support');
      expect(r.paths[1], '/messages/conversations/open');
      expect(r.sent[1].data, <String, Object?>{'peerUserId': 'ena-1'});
    });

    test('nobody available is a state, not an error', () async {
      // A Sunday evening, a team offline. FND-4's hotline is on the same screen and still
      // works, so this is a missing option rather than a dead end.
      final SupportConversation? conversation = await PlatformSupportChat(
        HttpSupportMessages(
          shellLike(_Router(answers: <String, String>{'peers/support': '[]'})),
        ),
      ).start(const SupportContext(routeName: '/help'));
      expect(conversation, isNull);
    });

    test('an unnamed contact is still someone who can help', () async {
      final List<SupportPeer> peers = await HttpSupportMessages(
        shellLike(
          _Router(
            answers: <String, String>{'peers/support': '[{"id":"ena-2"}]'},
          ),
        ),
      ).peers();
      expect(peers.single.name, 'ena-2');
    });

    testWidgets('the chat card is absent when nobody is on chat', (
      WidgetTester tester,
    ) async {
      // Proven at the screen, because the criterion is about what the user sees.
      await pumpComponent(
        tester,
        helpWith(isChatAvailable: false),
        chrome: PumpChrome.page,
      );
      expect(find.text('Chat with support'), findsNothing);
      // The hotline is still there, which is what makes this a missing option rather
      // than a dead end (SF-26).
      expect(find.text('Call us'), findsOneWidget);

      await pumpComponent(
        tester,
        helpWith(isChatAvailable: true),
        chrome: PumpChrome.page,
      );
      expect(find.text('Chat with support'), findsOneWidget);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 5 — the SUP-1 help topic travels with the conversation.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR19-T02 — FR-SUP-03: the user does not explain where they are', () {
    test('the note names the screen, the step and the reference', () {
      expect(
        PlatformSupportChat.contextNote(
          const SupportContext(
            routeName: '/onboarding/id',
            stepLabel: 'Step 6 of 10',
            accountReference: 'ACC-778',
          ),
        ),
        'Opened from /onboarding/id · Step 6 of 10 · ref ACC-778',
      );
    });

    test('it carries no personal data', () {
      // SEC-09. The reference is opaque; a name, an email or a document must never appear.
      final String note = PlatformSupportChat.contextNote(
        const SupportContext(
          routeName: '/documents',
          accountReference: 'ACC-1',
        ),
      );
      expect(note, isNot(contains('@')));
      expect(note, 'Opened from /documents · ref ACC-1');
    });

    test('a missing step or reference is simply absent', () {
      expect(
        PlatformSupportChat.contextNote(
          const SupportContext(routeName: '/help'),
        ),
        'Opened from /help',
      );
    });

    test('a note that fails to send does not take the channel away', () async {
      // The conversation is open and the user can type. Failing the whole thing to protect
      // a courtesy would be the cure being worse than the disease.
      final _Router r = _Router(
        answers: <String, String>{
          'peers/support': peerBody,
          'conversations/open': conversationBody,
          // `/messages` is left unanswered, so the note POST fails with a 500.
        },
      );
      final SupportConversation? conversation = await PlatformSupportChat(
        HttpSupportMessages(shellLike(r)),
      ).start(const SupportContext(routeName: '/help'));
      expect(conversation!.id, 'conv-1');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — a message appears in the thread; a reply arrives on next open.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR19-T03 — the thread', () {
    test('messages read oldest first, whatever order they arrive in', () async {
      // The route pages newest-first, which is right for fetching and wrong for reading.
      final List<DirectMessage> thread = await HttpSupportMessages(
        shellLike(
          _Router(
            answers: <String, String>{
              'conversations/conv-1':
                  '{"items":[{"id":"m2","conversationId":"conv-1","senderId":"ena-1",'
                  '"senderName":"Support","type":"text","content":"Second",'
                  '"fileUrl":null,"isRead":false,"createdAt":"2026-08-28T10:05:00Z"},'
                  '{"id":"m1","conversationId":"conv-1","senderId":"me",'
                  '"senderName":"Me","type":"text","content":"First",'
                  '"fileUrl":null,"isRead":true,"createdAt":"2026-08-28T10:00:00Z"}],'
                  '"hasMore":false,"nextCursor":null}',
            },
          ),
        ),
      ).messages('conv-1');
      expect(thread.map((DirectMessage m) => m.content), <String>[
        'First',
        'Second',
      ]);
    });

    test('a platform notice is marked as one', () async {
      // A notice presented as something a person typed is a message the user replies to
      // and gets no answer.
      final List<DirectMessage> thread = await HttpSupportMessages(
        shellLike(
          _Router(
            answers: <String, String>{
              'conversations/conv-1':
                  '{"items":[{"id":"m1","content":"Ticket closed","type":"system"},'
                  '{"id":"m2","content":"Hi","type":"text"}],"hasMore":false}',
            },
          ),
        ),
      ).messages('conv-1');
      expect(
        <String, bool>{for (final DirectMessage m in thread) m.id: m.isSystem},
        <String, bool>{'m1': true, 'm2': false},
      );
    });

    test('an empty or over-long message never reaches the network', () async {
      final _Router r = _Router();
      final HttpSupportMessages messages = HttpSupportMessages(shellLike(r));
      for (final String body in <String>[
        '',
        '   ',
        'x' * (HttpSupportMessages.messageMaxLength + 1),
      ]) {
        await expectLater(
          messages.send('conv-1', body),
          throwsA(isA<Object>()),
        );
      }
      expect(r.sent, isEmpty);
      expect(HttpSupportMessages.messageMaxLength, 4000);
    });

    test('a sent message is trimmed and typed', () async {
      final _Router r = _Router(
        answers: <String, String>{
          '/messages':
              '{"id":"m3","conversationId":"conv-1","senderId":"me",'
              '"senderName":"Me","type":"text","content":"Hello","fileUrl":null,'
              '"isRead":false,"createdAt":"2026-08-28T10:06:00Z"}',
        },
      );
      final DirectMessage sent = await HttpSupportMessages(
        shellLike(r),
      ).send('conv-1', '  Hello  ');
      expect(r.sent.single.data, <String, Object?>{
        'conversationId': 'conv-1',
        'content': 'Hello',
        'type': 'text',
      });
      expect(sent.content, 'Hello');
    });

    test('a message the app cannot read fails rather than vanishing', () async {
      await expectLater(
        HttpSupportMessages(
          shellLike(
            _Router(answers: <String, String>{'/messages': '{"id":"m3"}'}),
          ),
        ).send('conv-1', 'Hello'),
        throwsA(isA<Object>()),
      );
    });

    test('a conversation with no id is refused', () async {
      await expectLater(
        HttpSupportMessages(
          shellLike(
            _Router(answers: <String, String>{'conversations/open': '{}'}),
          ),
        ).open('ena-1'),
        throwsA(isA<Object>()),
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — an unread reply reaches NOT-1's notification centre.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR19-T04 — FR-SUP-02: the one place the user already looks', () {
    test('only conversations with unread replies are returned', () async {
      final List<SupportConversation> unread = await HttpSupportMessages(
        shellLike(
          _Router(
            answers: <String, String>{
              '/messages/conversations':
                  '[{"id":"c1","unreadCount":2,"participantNames":["Support"],'
                  '"lastMessagePreview":"We looked into it",'
                  '"lastMessageAt":"2026-08-28T11:00:00Z"},'
                  '{"id":"c2","unreadCount":0,"participantNames":["Support"]}]',
            },
          ),
        ),
      ).unread();
      expect(unread.single.id, 'c1');
      expect(unread.single.hasUnread, isTrue);
    });

    test(
      'the notification is keyed on the conversation, so it cannot double',
      () {
        // Push and the in-app list are two deliveries of one event; the id is what keeps
        // them one entry.
        const SupportConversation conversation = SupportConversation(
          id: 'c1',
          unreadCount: 1,
          lastMessagePreview: 'We looked into it',
        );
        final AppNotification first = supportReplyNotification(
          conversation,
          title: 'Support replied',
        );
        final AppNotification second = supportReplyNotification(
          conversation,
          title: 'Support replied',
        );
        expect(first.id, second.id);
        expect(
          NotificationInbox(<AppNotification>[
            first,
          ]).merge(<AppNotification>[second]).notifications,
          hasLength(1),
        );
      },
    );

    test('it goes to an existing category, and links to the thread', () {
      final AppNotification entry = supportReplyNotification(
        const SupportConversation(id: 'c1', unreadCount: 1),
        title: 'Support replied',
      );
      // **Messages, the switch the banner for the same reply obeys** (NTF-5). This was
      // `account` from before `message` existed (`WN-150`), which made one reply two
      // categories; `support_reply_category_test.dart` holds the two together.
      expect(entry.category, NotificationCategory.message);
      // **The conversation, not the channel menu** (`WN-255`). This asserted a bare
      // `/help`, which lands on "How can we help?" with the thread that replied nowhere
      // on it — and whose Chat control opens a conversation with the first available
      // peer, which need not be the one who replied.
      expect(entry.deepLink, helpConversationDeepLink('c1'));
      // **Messages now, not Help** (`WN-260`). The thread was a state of the Help screen
      // and is its own destination at web's own address; the gate is the same one.
      expect(RouteRegistry.byPath(entry.deepLink!)?.path, messagesDeepLink);
    });

    test('the body is the server\'s preview, or nothing', () {
      // Never an invented summary of a message the app has not read.
      expect(
        supportReplyNotification(
          const SupportConversation(id: 'c1', unreadCount: 1),
          title: 'Support replied',
        ).body,
        '',
      );
    });
  });

  group('WIR19-T05 — the refusing implementation still refuses', () {
    test('every direction throws', () async {
      const UnavailableSupportMessages client = UnavailableSupportMessages();
      await expectLater(client.peers(), throwsA(isA<Object>()));
      await expectLater(client.open('p'), throwsA(isA<Object>()));
      await expectLater(client.messages('c'), throwsA(isA<Object>()));
      await expectLater(client.send('c', 'hi'), throwsA(isA<Object>()));
      await expectLater(client.markRead('c'), throwsA(isA<Object>()));
      await expectLater(client.unread(), throwsA(isA<Object>()));
    });
  });

  group('WIR19-T06 — layout: SF-03, DES-20, NFR-LOC-01', () {
    final List<DirectMessage> thread = <DirectMessage>[
      DirectMessage(
        id: 'm1',
        senderId: 'me',
        senderName: 'Me',
        content: 'My liveness check keeps failing.',
        sentAt: DateTime.utc(2026, 8, 28, 10),
      ),
      DirectMessage(
        id: 'm2',
        senderId: 'ena-1',
        senderName: 'Support Team',
        content: 'Thanks — we can see it. Try again in better light.',
        sentAt: DateTime.utc(2026, 8, 28, 10, 5),
      ),
    ];

    testWidgets('the thread holds at every scale', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'wir-19/support-chat',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => SupportChatScreen(
          messages: thread,
          selfId: 'me',
          onSend: (String _) {},
          onBack: () {},
        ),
      );
    });

    testWidgets('and the failure survives pseudo-localisation', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'wir-19/support-chat-failed',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => SupportChatScreen(
          messages: const <DirectMessage>[],
          selfId: '',
          hasFailed: true,
          onSend: (String _) {},
          onBack: () {},
        ),
      );
    });
  });

  group('WIR19-T07 — the thread is a screen, not the top half of one', () {
    List<DirectMessage> threadOf(int count) => <DirectMessage>[
      for (int index = 0; index < count; index++)
        DirectMessage(
          id: 'm$index',
          senderId: index.isEven ? 'me' : 'ena-1',
          senderName: index.isEven ? 'Me' : 'Support Team',
          content: 'Message $index, long enough to take a line of its own.',
          sentAt: DateTime.utc(2026, 8, 28, 10).add(Duration(minutes: index)),
        ),
    ];

    Widget chat(List<DirectMessage> thread) => SupportChatScreen(
      messages: thread,
      selfId: 'me',
      onSend: (String _) {},
      onBack: () {},
    );

    Finder threadScroll() => find.descendant(
      of: find.byKey(const Key('q-form-content-scroll')),
      matching: find.byType(Scrollable),
    );

    const Size phone = Size(390, 844);

    testWidgets('the composer sits at the bottom with two messages in it', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        chat(threadOf(2)),
        chrome: PumpChrome.bare,
        surfaceSize: phone,
      );
      await tester.pump();

      // The defect this pins: the composer rode under the last bubble, which put it and
      // the whole conversation in the top half of the phone.
      expect(
        tester.getRect(find.text('Send')).center.dy,
        greaterThan(phone.height * 0.75),
      );
      // And the thread fills everything under the pinned row rather than ending with
      // the bubbles halfway down.
      expect(tester.getRect(threadScroll()).bottom, phone.height);
    });

    testWidgets('a long thread opens on its newest message', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        chat(threadOf(30)),
        chrome: PumpChrome.bare,
        surfaceSize: phone,
      );
      // Two frames: the pinned composer is measured after the first, and only then is
      // there a reserved bottom padding to scroll past.
      await tester.pump();
      await tester.pump();

      final ScrollPosition position = tester
          .state<ScrollableState>(threadScroll())
          .position;
      expect(position.maxScrollExtent, greaterThan(0));
      expect(position.pixels, closeTo(position.maxScrollExtent, 0.5));
      expect(
        find.text('Message 29, long enough to take a line of its own.'),
        findsOneWidget,
      );
    });

    testWidgets('and stays where a reader scrolled it when one arrives', (
      WidgetTester tester,
    ) async {
      final List<DirectMessage> thread = threadOf(30);
      await pumpComponent(
        tester,
        chat(thread),
        chrome: PumpChrome.bare,
        surfaceSize: phone,
      );
      await tester.pump();
      await tester.pump();

      // The reader goes back up the conversation.
      await tester.drag(threadScroll(), const Offset(0, 600));
      await tester.pumpAndSettle();
      final double readingAt = tester
          .state<ScrollableState>(threadScroll())
          .position
          .pixels;

      // The same screen, one message longer: pumping the same tree again keeps the
      // `State`, which is what the real screen does when a reply arrives over the socket.
      await pumpComponent(
        tester,
        chat(<DirectMessage>[
          ...thread,
          DirectMessage(
            id: 'm30',
            senderId: 'ena-1',
            senderName: 'Support Team',
            content: 'One more, arriving while you were reading.',
            sentAt: DateTime.utc(2026, 8, 28, 11),
          ),
        ]),
        chrome: PumpChrome.bare,
        surfaceSize: phone,
      );
      await tester.pump();
      await tester.pump();

      expect(
        tester.state<ScrollableState>(threadScroll()).position.pixels,
        closeTo(readingAt, 0.5),
      );
    });
  });
}

void _noBrowse() {}
