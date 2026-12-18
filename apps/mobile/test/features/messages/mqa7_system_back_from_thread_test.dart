import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/help/presentation/screens/messages_screen.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';

import 'support/qchat_harness.dart';

/// MQA-7 (PAL-182), 2026-10-29: Android's Back from a thread skipped the Messages list.
///
/// The thread is drawn in place of the list by the same route, so the system Back popped
/// the whole route, while the on-screen arrow returned to the list. A thread opened from a
/// notification is the route's whole purpose and still leaves the route.
void main() {
  final DmConversation reyes = DmConversation(
    id: 'c1',
    unreadCount: 1,
    lastMessageAt: DateTime.utc(2026, 10, 10, 9),
    participantIds: const <String>['enp-1'],
    participantNames: const <String>['Atty. Reyes'],
  );

  testWidgets('the system Back from a thread returns to the list', (
    WidgetTester tester,
  ) async {
    await pumpMessages(
      tester,
      qchat: FakeQChat(
        conversations: <DmConversation>[reyes],
        threads: <String, List<DirectMessage>>{
          'c1': <DirectMessage>[dm('m1', content: 'Hello')],
        },
      ),
    );
    await tester.tap(
      find.descendant(
        of: find.byWidgetPredicate(
          (Widget w) =>
              w.key is ValueKey<String> &&
              (w.key! as ValueKey<String>).value.startsWith('qchat-row-'),
        ),
        matching: find.text('Atty. Reyes'),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byType(SupportChatScreen), findsOneWidget);

    final bool handled = await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    expect(handled, isTrue, reason: 'not handled pops the whole route');
    expect(find.byType(SupportChatScreen), findsNothing);
    expect(find.byType(MessagesScreen), findsOneWidget);
  });
}
