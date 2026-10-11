import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/messages/data/qchat.dart';

import 'support/qchat_harness.dart';

/// QC-8 (PAL-119): a support message keeps its ticket.
///
/// The server sends `ticketId` and `ticketCode` on every message (`MessageSchema`), set
/// when a superadmin links a message to the client's ticket. Web shows the code only when
/// both are present (`messages-chat-area.tsx`); so does mobile.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  Map<String, Object?> json({Object? ticketId, Object? ticketCode}) =>
      <String, Object?>{
        'id': 'm1',
        'senderId': 'support',
        'senderName': 'Quanby Legal Tech Team',
        'type': 'text',
        'content': 'We are looking into it.',
        'createdAt': '2026-10-10T01:00:00Z',
        'ticketId': ticketId,
        'ticketCode': ticketCode,
      };

  group('QC8-T01 — the ticket is read off the message', () {
    test('both present: the code', () {
      final DirectMessage m = DirectMessage.fromJson(
        json(ticketId: 12, ticketCode: 'TECH-0012'),
      )!;
      expect(m.ticketId, 12);
      expect(m.ticketReference, 'TECH-0012');
    });

    test('neither: nothing', () {
      expect(DirectMessage.fromJson(json())!.ticketReference, isNull);
    });

    test(
      'a code is never made up: an id alone, or a code alone, is nothing',
      () {
        expect(
          DirectMessage.fromJson(json(ticketId: 12))!.ticketReference,
          isNull,
        );
        expect(
          DirectMessage.fromJson(
            json(ticketCode: 'TECH-0012'),
          )!.ticketReference,
          isNull,
        );
        expect(
          DirectMessage.fromJson(
            json(ticketId: 12, ticketCode: '  '),
          )!.ticketReference,
          isNull,
        );
      },
    );

    test('a read receipt keeps it (QC-6 rebuilds the message)', () {
      final DirectMessage m = DirectMessage.fromJson(
        json(ticketId: 12, ticketCode: 'TECH-0012'),
      )!;
      expect(m.asRead().ticketReference, 'TECH-0012');
    });
  });

  group('QC8 — the thread', () {
    DirectMessage support({int? ticketId, String? ticketCode, String? id}) =>
        DirectMessage(
          id: id ?? 's1',
          senderId: 'support',
          senderName: 'Quanby Legal Tech Team',
          content: 'We are looking into it.',
          sentAt: DateTime.utc(2026, 10, 10, 9),
          ticketId: ticketId,
          ticketCode: ticketCode,
        );

    testWidgets('QC8-T02 — a message with a ticket shows its code, and says it '
        'with the message', (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await pumpMessages(
        tester,
        qchat: FakeQChat(
          threads: <String, List<DirectMessage>>{
            'c1': <DirectMessage>[
              support(ticketId: 12, ticketCode: 'TECH-0012'),
            ],
          },
        ),
        conversationId: 'c1',
      );
      expect(find.text(l10n.msgTicketReference('TECH-0012')), findsOneWidget);
      expect(
        find.bySemanticsLabel(
          RegExp('looking into it\\.+ Ticket TECH-0012\\. '),
        ),
        findsOneWidget,
      );
      semantics.dispose();
    });

    testWidgets('QC8-T03 — a message without one shows nothing, and an id '
        'with no code shows nothing', (WidgetTester tester) async {
      await pumpMessages(
        tester,
        qchat: FakeQChat(
          threads: <String, List<DirectMessage>>{
            'c1': <DirectMessage>[support(), support(id: 's2', ticketId: 12)],
          },
        ),
        conversationId: 'c1',
      );
      expect(find.textContaining('Ticket'), findsNothing);
    });
  });
}
