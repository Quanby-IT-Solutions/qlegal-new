import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/messages/presentation/widgets/peer_profile_sheet.dart';

import 'support/qchat_harness.dart';

/// QC-DEV-3 (PAL-125): a chat opened from New message says whether the person is
/// verified, as the same chat opened from the list does.
///
/// Found on the device on 2026-10-11: the picker opened an existing chat as a copy built
/// from its own row, which knows only a name, so QC-7's header badge never drew.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  const List<DocumentSummary> withReyes = <DocumentSummary>[
    DocumentSummary(
      id: 'a1',
      title: 'Deed of sale',
      status: PlainStatus.waitingForNotary,
      enpId: 'enp-1',
      enpName: 'Atty. Reyes',
    ),
  ];

  DmConversation chatWithReyes({required String id, required bool verified}) =>
      DmConversation(
        id: id,
        participantIds: const <String>['me', 'enp-1'],
        participantNames: const <String>['Maria Client', 'Atty. Reyes'],
        participantVerified: <bool>[false, verified],
      );

  Finder headerBadge() => find.descendant(
    of: find.byType(SupportChatScreen),
    matching: find.byType(PeerVerifiedBadge),
  );

  Future<void> pickReyes(WidgetTester tester, FakeQChat qchat) async {
    await pumpMessages(tester, qchat: qchat, documents: withReyes);
    await tester.tap(find.text(l10n.msgNewMessage));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Atty. Reyes'));
    await tester.pumpAndSettle();
    expect(find.byType(SupportChatScreen), findsOneWidget);
  }

  testWidgets(
    'QCDEV3-T01 — an existing chat with a verified person shows the badge, '
    'as it does from the list',
    (WidgetTester tester) async {
      final FakeQChat qchat = FakeQChat(
        conversations: <DmConversation>[
          chatWithReyes(id: 'conv-9', verified: true),
        ],
      );
      await pickReyes(tester, qchat);

      // The list's conversation was reopened, not a new one asked for.
      expect(qchat.opened, isEmpty);
      expect(qchat.threadsRead, <String>['conv-9']);
      expect(headerBadge(), findsOneWidget);
    },
  );

  testWidgets('QCDEV3-T02 — an existing chat with a person who is not verified '
      'shows none', (WidgetTester tester) async {
    final FakeQChat qchat = FakeQChat(
      conversations: <DmConversation>[
        chatWithReyes(id: 'conv-9', verified: false),
      ],
    );
    await pickReyes(tester, qchat);

    expect(qchat.threadsRead, <String>['conv-9']);
    expect(headerBadge(), findsNothing);
  });

  testWidgets('QCDEV3-T03 — a new chat shows what the server said when it was '
      'opened', (WidgetTester tester) async {
    final FakeQChat qchat = FakeQChat(
      openAnswer: (String _) => chatWithReyes(id: 'conv-new', verified: true),
    );
    await pickReyes(tester, qchat);

    expect(qchat.opened, <String>['enp-1']);
    expect(headerBadge(), findsOneWidget);
  });
}
