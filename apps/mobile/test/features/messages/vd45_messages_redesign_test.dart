import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/help/presentation/screens/messages_screen.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/messages/presentation/screens/new_message_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/core/brand/brand_assets.dart';

import 'support/qchat_harness.dart';

/// VD-45: the Messages list and the conversation redrawn after the reference — a search
/// row with the compose icon beside it, a contacts strip led by the four support desks,
/// flat rows, and a thread with a centred avatar header, brand-blue outgoing bubbles and
/// a pill composer.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  DmConversation conv(
    String id,
    String peerId,
    String name, {
    String preview = 'Hello',
    int unread = 0,
  }) => DmConversation(
    id: id,
    unreadCount: unread,
    participantIds: <String>['me', peerId],
    participantNames: <String>['Maria Client', name],
    lastMessagePreview: preview,
    lastMessageAt: DateTime.now(),
  );

  FakeQChat fake() =>
      FakeQChat(
          supportPeers: const <DmPeer>[
            DmPeer(
              id: 'desk-tech',
              name: 'QLegal Tech Team',
              supportTag: 'Tech issues',
            ),
            DmPeer(id: 'desk-sales', name: 'QLegal Sales'),
            DmPeer(id: 'desk-acct', name: 'QLegal Accounting'),
          ],
        )
        ..conversationList = <DmConversation>[
          conv('c-tech', 'desk-tech', 'QLegal Tech Team', preview: 'Welcome'),
          conv(
            'c-1',
            'p-1',
            'Atty. Reyes',
            preview: 'Please sign the deed',
            unread: 2,
          ),
          conv('c-2', 'p-2', 'Juan Dela Cruz', preview: 'Thank you'),
        ];

  Finder rowText(String text) => find.descendant(
    of: find.byWidgetPredicate(
      (Widget w) =>
          w.key is ValueKey<String> &&
          (w.key! as ValueKey<String>).value.startsWith('qchat-row-'),
    ),
    matching: find.text(text),
  );

  List<String> stripOrder(WidgetTester tester) {
    final List<(double, String)> items = <(double, String)>[];
    for (final Element e
        in find
            .descendant(
              of: find.byKey(const Key('qchat-contacts-strip')),
              matching: find.byWidgetPredicate(
                (Widget w) =>
                    w is Text &&
                    w.key is ValueKey<String> &&
                    (w.key! as ValueKey<String>).value.startsWith(
                      'qchat-strip-',
                    ),
              ),
            )
            .evaluate()) {
      final Text t = e.widget as Text;
      items.add((tester.getTopLeft(find.byWidget(t)).dx, t.data ?? ''));
    }
    items.sort(
      ((double, String) a, (double, String) b) => a.$1.compareTo(b.$1),
    );
    return items.map(((double, String) e) => e.$2).toList();
  }

  group('VD-45 Messages list', () {
    testWidgets(
      'top bar: search with the compose icon beside it, no title or logo',
      (WidgetTester tester) async {
        await pumpMessages(tester, qchat: fake());
        final Finder search = find.byKey(const Key('q-search-field'));
        final Finder compose = find.byKey(const Key('qchat-new-message'));
        expect(search, findsOneWidget);
        expect(compose, findsOneWidget);
        expect(
          tester.getTopLeft(compose).dx,
          greaterThanOrEqualTo(tester.getTopRight(search).dx),
        );
        expect(find.text(l10n.msgTitle), findsNothing);
        expect(find.byType(QBrandLockup), findsNothing);
        expect(find.byIcon(Icons.notifications_outlined), findsNothing);
        expect(find.byIcon(Icons.qr_code_scanner), findsNothing);
        expect(find.byKey(const Key('qchat-top-divider')), findsOneWidget);
      },
    );

    testWidgets('the compose icon opens the existing new-message picker', (
      WidgetTester tester,
    ) async {
      await pumpMessages(tester, qchat: fake());
      await tester.tap(find.byKey(const Key('qchat-new-message')));
      await tester.pumpAndSettle();
      expect(find.byType(NewMessageScreen), findsOneWidget);
    });

    testWidgets('search filters conversations, and clearing brings them back', (
      WidgetTester tester,
    ) async {
      await pumpMessages(tester, qchat: fake());
      await tester.enterText(find.byKey(const Key('q-search-field')), 'juan');
      await tester.pumpAndSettle();
      expect(find.text('Juan Dela Cruz'), findsWidgets);
      expect(rowText('Atty. Reyes'), findsNothing);
      await tester.tap(find.byKey(const Key('qchat-search-clear')));
      await tester.pumpAndSettle();
      expect(find.text('Atty. Reyes'), findsWidgets);
    });

    testWidgets(
      'rows show the no-photo avatar, name, preview, time and unread count',
      (WidgetTester tester) async {
        await pumpMessages(tester, qchat: fake());
        expect(find.text('Atty. Reyes'), findsWidgets);
        expect(find.text('Please sign the deed'), findsOneWidget);
        expect(find.text('AR'), findsNothing);
        expect(
          find.descendant(
            of: find.byKey(const ValueKey<String>('qchat-row-c-1')),
            matching: find.byType(MessagesPlaceholderAvatar),
          ),
          findsOneWidget,
        );
        expect(find.byKey(const Key('qchat-unread-dot')), findsOneWidget);
        expect(find.text('2'), findsOneWidget);
        expect(find.byType(QSoftCard), findsNothing);
      },
    );

    testWidgets(
      'the contacts strip leads with the four desks, never the user',
      (WidgetTester tester) async {
        await pumpMessages(tester, qchat: fake());
        expect(find.byKey(const Key('qchat-contacts-strip')), findsOneWidget);
        final List<String> order = stripOrder(tester);
        expect(order.take(4).toList(), <String>[
          'Tech Team',
          'Accounting',
          'Sales',
          'ENA',
        ]);
        expect(order.where((String s) => s == 'Tech Team').length, 1);
        expect(order, contains('Reyes'));
        expect(order, isNot(contains('Maria Client')));
        // The hairline sits below the strip.
        expect(
          tester.getTopLeft(find.byKey(const Key('qchat-top-divider'))).dy,
          greaterThanOrEqualTo(
            tester
                .getBottomLeft(find.byKey(const Key('qchat-contacts-strip')))
                .dy,
          ),
        );
      },
    );

    testWidgets('tapping a desk with a thread opens that thread', (
      WidgetTester tester,
    ) async {
      final FakeQChat qchat = fake();
      await pumpMessages(tester, qchat: qchat);
      await tester.tap(find.byKey(const Key('qchat-strip-tech')));
      await tester.pumpAndSettle();
      expect(find.byType(SupportChatScreen), findsOneWidget);
      expect(qchat.opened, isEmpty);
    });

    testWidgets('tapping a desk with no thread starts one with that desk', (
      WidgetTester tester,
    ) async {
      final FakeQChat qchat = fake();
      await pumpMessages(tester, qchat: qchat);
      await tester.tap(find.byKey(const Key('qchat-strip-sales')));
      await tester.pumpAndSettle();
      expect(qchat.opened, <String>['desk-sales']);
      expect(find.byType(SupportChatScreen), findsOneWidget);
    });
  });

  group('VD-45 conversation', () {
    testWidgets(
      'centred avatar and name header, blue outgoing, grey incoming, pill composer',
      (WidgetTester tester) async {
        final DateTime now = DateTime.now();
        final FakeQChat withThread = FakeQChat(
          threads: <String, List<DirectMessage>>{
            'c-1': <DirectMessage>[
              dm(
                'm1',
                content: 'Good day',
                at: now.subtract(const Duration(minutes: 5)),
              ),
              dm('m2', senderId: 'me', content: 'Hello po', at: now),
            ],
          },
        )..conversationList = fake().conversationList;
        await pumpMessages(tester, qchat: withThread, conversationId: 'c-1');
        expect(find.byType(SupportChatScreen), findsOneWidget);
        expect(find.byKey(const Key('qchat-thread-avatar')), findsOneWidget);
        expect(find.byKey(const Key('qchat-thread-title')), findsOneWidget);
        expect(find.byType(QBrandLockup), findsNothing);
        final double avatarX = tester
            .getCenter(find.byKey(const Key('qchat-thread-avatar')))
            .dx;
        final double width = tester
            .getSize(find.byType(SupportChatScreen))
            .width;
        expect((avatarX - width / 2).abs(), lessThan(1));

        expect(find.byKey(const Key('qchat-composer-field')), findsOneWidget);
        expect(find.byKey(const Key('qchat-send')), findsOneWidget);
        final TextField field = tester.widget<TextField>(
          find.byKey(const Key('qchat-composer-field')),
        );
        expect(field.decoration?.hintText, l10n.vidChatHint);

        const Color primary = messagesOutgoingBlue;
        Color fill(String key) =>
            (tester.widget<Container>(find.byKey(Key(key))).decoration!
                    as BoxDecoration)
                .color!;
        expect(fill('qchat-bubble-out'), primary);
        expect(fill('qchat-bubble-in'), const Color(0xFFF1F3F6));
        expect(find.byKey(const Key('qchat-day-header')), findsWidgets);

        // Send turns brand blue once there is something to send.
        Material sendMaterial() =>
            tester.widget<Material>(find.byKey(const Key('qchat-send')));
        final Color? before = sendMaterial().color;
        await tester.enterText(
          find.byKey(const Key('qchat-composer-field')),
          'Hi',
        );
        await tester.pump();
        expect(sendMaterial().color, primary);
        expect(before, isNot(primary));
      },
    );
  });
}
