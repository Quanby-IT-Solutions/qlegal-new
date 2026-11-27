import 'dart:async';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';

import 'support/qchat_harness.dart';

/// QC-4 (PAL-115): a long thread can be read to its beginning.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  /// [count] messages ending at [lastMinute], oldest first, ids `<prefix><n>`.
  List<DirectMessage> run(String prefix, int count, {int firstMinute = 0}) =>
      <DirectMessage>[
        for (int i = 0; i < count; i++)
          dm(
            '$prefix$i',
            content: '$prefix message $i',
            at: DateTime.utc(
              2026,
              10,
              10,
              9,
            ).add(Duration(minutes: firstMinute + i)),
          ),
      ];

  Future<void> scrollToTop(WidgetTester tester) async {
    await tester.dragFrom(
      tester.getCenter(find.byType(SupportChatScreen)) - const Offset(0, 100),
      const Offset(0, 6000),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
  }

  group('QC4-T01 — the wire', () {
    test('the first page asks with a limit and no cursor; the next with the '
        'cursor; the page says whether there is more', () async {
      final _Capture capture = _Capture(
        '{"items":[{"id":"m2","content":"b","createdAt":"2026-10-10T01:02:00Z"},'
        '{"id":"m1","content":"a","createdAt":"2026-10-10T01:01:00Z"}],'
        '"hasMore":true,"nextCursor":"m1"}',
      );
      final HttpQChat chat = HttpQChat(Dio()..httpClientAdapter = capture);
      final DmMessagePage first = await chat.messages('c1');
      await chat.messages('c1', before: 'm1');

      expect(capture.sent[0].queryParameters, <String, Object?>{'limit': 50});
      expect(capture.sent[1].queryParameters, <String, Object?>{
        'limit': 50,
        'before': 'm1',
      });
      expect(first.items.map((DirectMessage m) => m.id), <String>['m1', 'm2']);
      expect(first.hasMore, isTrue);
      expect(first.nextCursor, 'm1');
    });

    test('"more" with no cursor to ask for it is no more', () async {
      final DmMessagePage page = await HttpQChat(
        Dio()..httpClientAdapter = _Capture('{"items":[],"hasMore":true}'),
      ).messages('c1');
      expect(page.hasMore, isFalse);
    });
  });

  group('QC4 — the thread', () {
    testWidgets('QC4-T02 — reaching the top asks for the page before the '
        'oldest message held, and shows it', (WidgetTester tester) async {
      final FakeQChat qchat =
          FakeQChat(
              threads: <String, List<DirectMessage>>{
                'c1': run('new', 30, firstMinute: 100),
              },
            )
            ..firstCursor = 'new0'
            ..olderPages = <String, (List<DirectMessage>, String?)>{
              'new0': (run('old', 5), null),
            };
      await pumpMessages(tester, qchat: qchat, conversationId: 'c1');
      expect(qchat.pagesAsked, <String?>[null]);

      await scrollToTop(tester);
      await tester.pumpAndSettle();

      expect(qchat.pagesAsked, <String?>[null, 'new0']);
      expect(find.text('old message 0'), findsOneWidget);
      // The oldest page said there is nothing older: no loader, no more asking.
      await scrollToTop(tester);
      await tester.pumpAndSettle();
      expect(qchat.pagesAsked, <String?>[null, 'new0']);
      expect(find.bySemanticsLabel(l10n.msgOlderLoading), findsNothing);
    });

    testWidgets('QC4-T03 — a thread with no older page never asks at the top', (
      WidgetTester tester,
    ) async {
      final FakeQChat qchat = FakeQChat(
        threads: <String, List<DirectMessage>>{'c1': run('m', 30)},
      );
      await pumpMessages(tester, qchat: qchat, conversationId: 'c1');
      await scrollToTop(tester);
      await tester.pumpAndSettle();
      expect(qchat.pagesAsked, <String?>[null]);
      expect(find.byType(CircularProgressIndicator), findsNothing);
    });

    testWidgets('QC4-T04 — a failed page keeps what is on screen and can be '
        'retried', (WidgetTester tester) async {
      final FakeQChat qchat = FakeQChat(
        threads: <String, List<DirectMessage>>{
          'c1': run('new', 30, firstMinute: 100),
        },
      )..firstCursor = 'new0';
      await pumpMessages(tester, qchat: qchat, conversationId: 'c1');

      // No page for that cursor yet: the fake fails it, as a dropped connection would.
      await scrollToTop(tester);
      await tester.pumpAndSettle();
      expect(find.text(l10n.msgOlderFailed), findsOneWidget);
      expect(find.text('new message 0'), findsOneWidget);
      expect(find.text('new message 29', skipOffstage: false), findsOneWidget);

      qchat.olderPages = <String, (List<DirectMessage>, String?)>{
        'new0': (run('old', 3), null),
      };
      await tester.tap(find.text(l10n.shellRetryAction));
      await tester.pumpAndSettle();

      expect(find.text(l10n.msgOlderFailed), findsNothing);
      expect(find.text('old message 2'), findsOneWidget);
      expect(qchat.pagesAsked, <String?>[null, 'new0', 'new0']);
    });

    testWidgets('QC4-T05 — the message under the reader\'s eye does not move '
        'while an older page loads and goes in above it', (
      WidgetTester tester,
    ) async {
      final FakeQChat qchat =
          FakeQChat(
              threads: <String, List<DirectMessage>>{
                'c1': run('new', 30, firstMinute: 100),
              },
            )
            ..firstCursor = 'new0'
            ..olderPages = <String, (List<DirectMessage>, String?)>{
              'new0': (run('old', 20), null),
            };
      await pumpMessages(tester, qchat: qchat, conversationId: 'c1');

      final Completer<void> hold = Completer<void>();
      qchat.holdThreads = hold;
      await scrollToTop(tester);
      await tester.pump(const Duration(milliseconds: 100));
      // Loading: the spinner is in, above everything.
      expect(find.bySemanticsLabel(l10n.msgOlderLoading), findsOneWidget);
      final double eye = tester.getTopLeft(find.text('new message 2')).dy;

      hold.complete();
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));
      await tester.pumpAndSettle();

      expect(find.text('old message 19', skipOffstage: false), findsOneWidget);
      expect(tester.getTopLeft(find.text('new message 2')).dy, closeTo(eye, 1));
    });
  });
}

class _Capture implements HttpClientAdapter {
  _Capture(this.answer);
  final String answer;
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    return ResponseBody.fromString(
      answer,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
