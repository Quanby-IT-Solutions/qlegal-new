import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';

/// `WN-255` — a notification about a message takes you to the message.
///
/// Two cards in the centre, two different failures. The support reply pointed at `/help`,
/// which is the channel menu and not the thread that replied — and the Chat control there
/// opens a conversation with the *first available peer*, so following a reply could land
/// the user in a different conversation than the one they were answering. The "New
/// message" card carried no destination at all: it marked itself read on tap and did
/// nothing, which is the one notification whose entire purpose is to take you somewhere.
void main() {
  group('a reply names its conversation', () {
    test('the link carries the conversation, not just the screen', () {
      final AppNotification note = supportReplyNotification(
        const SupportConversation(id: 'conv-7'),
        title: 'The Q-Legal team replied',
      );

      expect(note.deepLink, '/messages?conversation=conv-7');
      expect(
        note.deepLink,
        isNot(helpDeepLink),
        reason: 'the Help channel menu is not the thread that replied',
      );
      expect(
        note.deepLink,
        startsWith(messagesDeepLink),
        reason: '`WN-260` — web links a message to /messages, and so does this',
      );
    });

    test('an id needing encoding survives the round trip', () {
      final AppNotification note = supportReplyNotification(
        const SupportConversation(id: 'a b&c'),
        title: 'Reply',
      );

      expect(
        Uri.parse(note.deepLink!).queryParameters[helpConversationQueryKey],
        'a b&c',
      );
    });
  });

  group('a direct message names its conversation too', () {
    test('the payload resolves to the conversation it arrived in', () {
      final PushPayload payload = PushPayload(
        id: 'dm:conv-9',
        category: NotificationCategory.message,
        title: 'New message',
        body: 'The Q-Legal team sent you a message.',
        sentAt: DateTime.utc(2026, 9, 23),
        deepLinkPath: helpConversationDeepLink('conv-9'),
      );

      expect(payload.destination(), '/messages?conversation=conv-9');
      expect(
        payload.toNotification().deepLink,
        '/messages?conversation=conv-9',
      );
    });

    test('without one there is nowhere to go, which was the defect', () {
      final PushPayload payload = PushPayload(
        id: 'dm:conv-9',
        category: NotificationCategory.message,
        title: 'New message',
        body: 'The Q-Legal team sent you a message.',
        sentAt: DateTime.utc(2026, 9, 23),
      );

      expect(payload.destination(), isNull);
    });

    test('a path from the network is still never trusted', () {
      // `parse` reads a route *name* and looks it up; it must not learn to read paths.
      final PushPayload? parsed = PushPayload.parse(<String, Object?>{
        'id': 'x',
        'category': 'message',
        'title': 'New message',
        'body': 'body',
        'deepLinkPath': '/messages?conversation=attacker',
        'route': 'not_a_registered_route',
      });

      expect(parsed, isNotNull);
      expect(
        parsed!.destination(),
        isNull,
        reason: 'a path from the network is a path an attacker can choose',
      );
    });
  });

  group('`WN-258` — a card stored before the fix still goes somewhere', () {
    AppNotification stored(String id) => AppNotification(
      id: id,
      category: NotificationCategory.message,
      title: 'New message',
      body: 'The Q-Legal team sent you a message.',
      receivedAt: DateTime.utc(2026, 9, 23),
    );

    test('the inbox is on disk, so the old dead card must heal itself', () {
      // Written by the build before direct messages carried a destination: `toJson` omits
      // `deepLink` when null, and `merge` only rewrites a row when a *new* event with the
      // same id arrives. Rebuilding the app does not touch it.
      final AppNotification dead = stored('support-reply-conv-7');
      expect(dead.deepLink, isNull);

      expect(destinationOf(dead), '/messages?conversation=conv-7');
    });

    test('and so does one keyed the way `WN-256` replaced', () {
      expect(
        destinationOf(stored('dm:conv-9')),
        '/messages?conversation=conv-9',
        reason: 'every card stored before WN-256 is keyed dm:<id>',
      );
    });

    test('`WN-265` — a stale stored link does not outrank the current one', () {
      // Saved when a conversation opened under `/help`; `WN-260` moved it to
      // `/messages`. Preferring the stored snapshot sent every card that had ever been
      // read back to the channel menu, permanently — however many times the destination
      // was corrected afterwards.
      final AppNotification stale = AppNotification(
        id: 'support-reply-conv-7',
        category: NotificationCategory.message,
        title: 'Support replied',
        body: 'body',
        receivedAt: DateTime.utc(2026, 9, 23),
        deepLink: '/help',
      );

      expect(destinationOf(stale), '/messages?conversation=conv-7');
    });

    test('and a notification with nothing to derive keeps its stored link', () {
      // No id to recompute from, so the stored path is all there is.
      final AppNotification other = AppNotification(
        id: 'document-42',
        category: NotificationCategory.document,
        title: 'Document notarized',
        body: 'body',
        receivedAt: DateTime.utc(2026, 9, 23),
        deepLink: '/documents',
      );

      expect(destinationOf(other), '/documents');
    });

    test('a notification about nothing in particular still goes nowhere', () {
      final AppNotification other = AppNotification(
        id: 'session-123',
        category: NotificationCategory.session,
        title: 'Your notary is ready',
        body: 'body',
        receivedAt: DateTime.utc(2026, 9, 23),
      );

      expect(
        destinationOf(other),
        isNull,
        reason: 'the tap stays a mark-as-read rather than guessing a screen',
      );
      expect(supportConversationIdFromNotificationId('support-reply-'), isNull);
    });
  });

  group('`WN-259` — the card matches web, sender named and preview withheld', () {
    SupportConversation conversation({
      int unread = 1,
      String? preview,
      List<String> names = const <String>['You', 'Atty. Reyes'],
      List<String> ids = const <String>['me', 'enp-1'],
    }) => SupportConversation(
      id: 'conv-7',
      unreadCount: unread,
      lastMessageAt: DateTime.utc(2026, 9, 23),
      lastMessagePreview: preview,
      participantNames: names,
      participantIds: ids,
    );

    test('the peer is whoever is not the reader — web\'s own rule', () {
      expect(conversation().peerNameFor('me'), 'Atty. Reyes');
      // Read by the notary, the peer is the client.
      expect(conversation().peerNameFor('enp-1'), 'You');
      // No ids, or all of them yours: index 0, exactly as `getPeerName` falls back.
      expect(conversation(ids: const <String>[]).peerNameFor('me'), 'You');
      expect(conversation(names: const <String>[]).peerNameFor('me'), isNull);
    });

    test('the message body is withheld, which is the password fix', () {
      final AppNotification card = supportReplyNotification(
        conversation(
          preview:
              'notary-acknowledgement-form document password: AMcF-dKuw4vX',
        ),
        title: 'New message from Atty. Reyes',
      );

      expect(
        card.body,
        isEmpty,
        reason: 'a preview is the message, and a card is read over a shoulder',
      );
      expect(card.body, isNot(contains('AMcF-dKuw4vX')));
    });

    test('a hearing notice is the one web shows verbatim', () {
      final SupportConversation hearing = conversation(
        preview: 'Commission summary hearing on 2 October at 10:00 AM.',
      );

      expect(hearing.isHearingNotice, isTrue);
      expect(
        supportReplyNotification(hearing, title: 't').body,
        'Commission summary hearing on 2 October at 10:00 AM.',
        reason: 'a scheduling instruction is useless summarised',
      );
    });

    test('and a long one is truncated the way web truncates it', () {
      final String long = 'Commission summary hearing ${'x' * 200}';
      final String? shown = conversation(preview: long).hearingPreview;

      expect(shown, hasLength(118));
      expect(shown, endsWith('…'));
    });

    test('a preview that merely mentions a hearing elsewhere still counts', () {
      expect(
        conversation(
          preview: 'Please join the virtual summary hearing tomorrow.',
        ).isHearingNotice,
        isTrue,
      );
      expect(conversation(preview: 'Ordinary reply').isHearingNotice, isFalse);
    });
  });

  group('a query does not make a different route', () {
    test('the registry resolves Messages with a conversation on it', () {
      expect(
        RouteRegistry.byPath('/messages?conversation=conv-7')?.name,
        'messages',
        reason: 'an exact match would leave a registered route unregistered',
      );
      expect(RouteRegistry.byPath('/help#section')?.name, 'help');
      expect(RouteRegistry.byPath(AppRoutes.help)?.name, 'help');
    });

    test('an unregistered path is still unregistered', () {
      expect(RouteRegistry.byPath('/nowhere?conversation=x'), isNull);
    });
  });
}
