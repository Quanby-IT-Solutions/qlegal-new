import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/new_message_peers.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/messages/presentation/screens/new_message_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import 'support/qchat_harness.dart';

/// QC-1 (PAL-112): a client can start a QChat with a real person, not only with support.
///
/// Built to decision D-1 (Miguel, 2026-10-10): the people offered are support contacts and
/// the notaries and lawyers on the user's own requests. There is no people search, so the
/// ticket's search tests (debounce, 1..80 characters, `peers/search`) have no subject; T06
/// asserts the search is absent instead.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  DocumentSummary row(
    String id, {
    String? enpId,
    String? enpName,
    DateTime? updatedAt,
  }) => DocumentSummary(
    id: id,
    title: 'Deed of sale',
    status: PlainStatus.waitingForNotary,
    enpId: enpId,
    enpName: enpName,
    updatedAt: updatedAt,
  );

  group('QC1-T01 — who the user has worked with', () {
    test('one entry per notary, named as their newest request names them', () {
      final List<DmPeer> peers = workedWithPeers(<DocumentSummary>[
        row(
          'a1',
          enpId: 'enp-1',
          enpName: 'Atty. Old Name',
          updatedAt: DateTime.utc(2026, 9, 1),
        ),
        row(
          'a2',
          enpId: 'enp-1',
          enpName: 'Atty. Reyes',
          updatedAt: DateTime.utc(2026, 10, 1),
        ),
        row('a3', enpId: 'enp-2', enpName: 'Atty. Cruz'),
      ], selfId: 'me');
      expect(peers.map((DmPeer p) => p.id), <String>['enp-1', 'enp-2']);
      expect(peers.first.name, 'Atty. Reyes');
    });

    test('a request in the pool, and the user themself, are never listed', () {
      final List<DmPeer> peers = workedWithPeers(<DocumentSummary>[
        row('pool', enpName: 'Nobody'),
        row('blank', enpId: '  '),
        row('mine', enpId: 'me', enpName: 'Me as the notary'),
      ], selfId: 'me');
      expect(peers, isEmpty);
    });

    test('a notary already in a conversation carries its id', () {
      final List<DmPeer> peers = workedWithPeers(
        <DocumentSummary>[
          row('a1', enpId: 'enp-1', enpName: 'Atty. Reyes'),
          row('a2', enpId: 'enp-2', enpName: 'Atty. Cruz'),
        ],
        selfId: 'me',
        conversations: const <DmConversation>[
          DmConversation(id: 'conv-9', participantIds: <String>['me', 'enp-2']),
        ],
      );
      expect(peers[0].existingConversationId, isNull);
      expect(peers[1].existingConversationId, 'conv-9');
    });
  });

  group('QC1-T02 — the documents list carries the notary\'s id', () {
    test('from appointments and review requests, null in the pool', () async {
      final DocumentList list = await HttpDocumentSource(
        Dio()
          ..httpClientAdapter = _Rows(
            appointments: <Map<String, Object?>>[
              <String, Object?>{
                'id': 'a1',
                'title': 'Deed',
                'status': 'confirmed',
                'enpId': 'enp-1',
                'enpName': 'Atty. Reyes',
              },
            ],
            reviews: <Map<String, Object?>>[
              <String, Object?>{
                'id': 'r1',
                'title': 'Affidavit',
                'status': 'quote_sent',
                'enpId': 'enp-2',
                'enpName': 'Atty. Cruz',
              },
              <String, Object?>{
                'id': 'r2',
                'title': 'In the pool',
                'status': 'open',
                'enpId': null,
              },
            ],
          ),
      ).fetch();
      final Map<String, DocumentSummary> byId = <String, DocumentSummary>{
        for (final DocumentSummary d in list.documents) d.id: d,
      };
      expect(byId['a1']!.enpId, 'enp-1');
      expect(byId['r1']!.enpId, 'enp-2');
      expect(byId['r1']!.enpName, 'Atty. Cruz');
      expect(byId['r2']!.enpId, isNull);
    });

    test('the id survives the offline cache', () {
      final DocumentSummary cached = DocumentSummary.fromJson(
        row('a1', enpId: 'enp-1', enpName: 'Atty. Reyes').toJson(),
      )!;
      expect(cached.enpId, 'enp-1');
    });
  });

  testWidgets('QC1-T03 — from the list, pick a notary and land in a new thread '
      'with them; open is asked with that peer exactly', (
    WidgetTester tester,
  ) async {
    final FakeQChat qchat = FakeQChat(
      openAnswer: (String peerId) =>
          DmConversation(id: 'conv-new', participantIds: <String>[peerId]),
    );
    await pumpMessages(
      tester,
      qchat: qchat,
      documents: <DocumentSummary>[
        row('a1', enpId: 'enp-1', enpName: 'Atty. Reyes'),
      ],
    );

    await tester.tap(find.byKey(const Key('qchat-new-message')));
    await tester.pumpAndSettle();
    expect(find.byType(NewMessageScreen), findsOneWidget);
    expect(find.text(l10n.msgPickerNotariesHeading), findsOneWidget);

    await tester.tap(find.text('Atty. Reyes').last);
    await tester.pumpAndSettle();

    expect(qchat.opened, <String>['enp-1']);
    expect(qchat.threadsRead, <String>['conv-new']);
    expect(find.byType(SupportChatScreen), findsOneWidget);
    // Headed with who it is with, before the list has caught up.
    expect(find.text('Atty. Reyes'), findsOneWidget);
  });

  testWidgets('QC1-T04 — a peer already in conversation opens that thread, '
      'and the server is never asked to open another', (
    WidgetTester tester,
  ) async {
    final FakeQChat qchat = FakeQChat(
      conversations: const <DmConversation>[
        DmConversation(
          id: 'conv-9',
          participantIds: <String>['me', 'enp-1'],
          participantNames: <String>['Maria Client', 'Atty. Reyes'],
        ),
      ],
    );
    await pumpMessages(
      tester,
      qchat: qchat,
      documents: <DocumentSummary>[
        row('a1', enpId: 'enp-1', enpName: 'Atty. Reyes'),
      ],
    );

    await tester.tap(find.byKey(const Key('qchat-new-message')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Atty. Reyes').last);
    await tester.pumpAndSettle();

    expect(qchat.opened, isEmpty);
    expect(qchat.threadsRead, <String>['conv-9']);
    expect(find.byType(SupportChatScreen), findsOneWidget);
  });

  testWidgets('QC1-T04b — a support contact with a conversation reopens it', (
    WidgetTester tester,
  ) async {
    final FakeQChat qchat = FakeQChat(
      supportPeers: const <DmPeer>[
        DmPeer(
          id: 'ena-1',
          name: 'Support Team',
          supportTag: 'Tech issues',
          existingConversationId: 'conv-s',
        ),
      ],
    );
    await pumpMessages(tester, qchat: qchat);

    await tester.tap(find.byKey(const Key('qchat-new-message')));
    await tester.pumpAndSettle();
    expect(find.text('Tech issues'), findsOneWidget);
    await tester.tap(find.text('Support Team'));
    await tester.pumpAndSettle();

    expect(qchat.opened, isEmpty);
    expect(qchat.threadsRead, <String>['conv-s']);
  });

  testWidgets('QC1-T05 — an empty answer and a failed one are different '
      'sentences, and the failure can be retried', (WidgetTester tester) async {
    final FakeQChat qchat = FakeQChat(supportPeersFail: true);
    await pumpMessages(tester, qchat: qchat);
    await tester.tap(find.byKey(const Key('qchat-new-message')));
    await tester.pumpAndSettle();

    expect(l10n.msgPickerSupportFailed, isNot(l10n.msgPickerSupportEmpty));
    expect(find.text(l10n.msgPickerSupportFailed), findsOneWidget);
    expect(find.text(l10n.msgPickerSupportEmpty), findsNothing);
    // No requests with a notary: said in words, not left blank.
    expect(find.text(l10n.msgPickerNotariesEmpty), findsOneWidget);

    qchat.supportPeersFail = false;
    await tester.tap(find.text(l10n.shellRetryAction));
    await tester.pumpAndSettle();

    // VD-45: the list's contacts strip also reads the support contacts once.
    expect(qchat.supportPeersCalls, 3);
    expect(find.text(l10n.msgPickerSupportEmpty), findsOneWidget);
    expect(find.text(l10n.msgPickerSupportFailed), findsNothing);
  });

  testWidgets('QC1-T06 — D-1: the picker has no people search', (
    WidgetTester tester,
  ) async {
    await pumpMessages(
      tester,
      qchat: FakeQChat(),
      documents: <DocumentSummary>[
        row('a1', enpId: 'enp-1', enpName: 'Atty. Reyes'),
      ],
    );
    await tester.tap(find.byKey(const Key('qchat-new-message')));
    await tester.pumpAndSettle();
    expect(find.byType(NewMessageScreen), findsOneWidget);
    expect(find.byType(TextField), findsNothing);
  });

  testWidgets('QC1-T07 — back from the picker returns to the list', (
    WidgetTester tester,
  ) async {
    await pumpMessages(tester, qchat: FakeQChat());
    await tester.tap(find.byKey(const Key('qchat-new-message')));
    await tester.pumpAndSettle();
    await tester.tap(
      find.descendant(
        of: find.byType(NewMessageScreen),
        matching: find.byType(QBackControl),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byType(NewMessageScreen), findsNothing);
    expect(find.byKey(const Key('qchat-new-message')), findsOneWidget);
  });
}

class _Rows implements HttpClientAdapter {
  _Rows({required this.reviews, required this.appointments});
  final List<Map<String, Object?>> reviews;
  final List<Map<String, Object?>> appointments;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final Object body = options.path.contains('document-review-requests')
        ? reviews
        : options.path.contains('quicksign')
        ? <Object>[]
        : <String, Object?>{
            'items': appointments,
            'meta': <String, Object?>{
              'page': 1,
              'limit': 100,
              'total': appointments.length,
              'totalPages': 1,
            },
          };
    return ResponseBody.fromString(
      jsonEncode(body),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
