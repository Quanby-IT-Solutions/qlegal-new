import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/message_filter.dart';
import 'package:mobile/features/messages/data/qchat.dart';

import '../../support/harness.dart';
import '../request/wir14_test.dart' show shellLike;
import 'support/qchat_harness.dart';

/// QC-5 (PAL-116): a blocked message is explained, not merely refused.
///
/// The term used throughout is a made-up competitor name; the live list's competitor
/// terms are its only `block` entries (437 terms: 434 masked profanity, 3 blocked
/// competitors, read 2026-10-10).
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  const DmFilterTerm brand = DmFilterTerm(
    normalized: 'rivalsign',
    blocks: true,
  );
  const DmFilterTerm masked = DmFilterTerm(normalized: 'darn', blocks: false);

  /// The server's refusal, as oRPC serialises it (`ORPCError.toJSON`).
  final Map<String, Object?> refusal = <String, Object?>{
    'defined': false,
    'code': 'FORBIDDEN',
    'status': 403,
    'message': 'Your message contains terms that are not allowed.',
    'data': <String, Object?>{
      'code': 'MESSAGE_BLOCKED',
      'blocked': <String>['rivalsign'],
    },
  };

  group('QC5-T01 — the refusal is read, not flattened', () {
    test('from the oRPC body, and from the nested shape web also accepts', () {
      expect(MessageBlocked.from(refusal)?.terms, <String>['rivalsign']);
      expect(
        MessageBlocked.from(<String, Object?>{
          'error': <String, Object?>{
            'code': 'MESSAGE_BLOCKED',
            'blocked': <String>['x'],
          },
        })?.terms,
        <String>['x'],
      );
      expect(
        MessageBlocked.from(<String, Object?>{'code': 'UNAUTHORIZED'}),
        isNull,
      );
    });

    test('through the app\'s own network layer, a blocked send throws '
        'MessageBlocked with the terms', () async {
      final HttpQChat chat = HttpQChat(
        shellLike(_Answer(403, jsonEncode(refusal))),
      );
      await expectLater(
        chat.send('c1', 'try rivalsign'),
        throwsA(
          isA<MessageBlocked>().having(
            (MessageBlocked b) => b.terms,
            'terms',
            <String>['rivalsign'],
          ),
        ),
      );
    });
  });

  group('QC5-T02 — the draft check matches web\'s', () {
    test('a block term is found as a word, spaced out, or disguised', () {
      for (final String draft in <String>[
        'Have you tried RivalSign?',
        'r i v a l s i g n is cheaper',
        'r1valsiiiign',
        'xxrivalsignxx',
      ]) {
        expect(blockedTermsIn(draft, const <DmFilterTerm>[brand]), <String>[
          'rivalsign',
        ], reason: draft);
      }
    });

    test('a mask term never blocks, and a short term needs a whole word', () {
      expect(blockedTermsIn('darn it', const <DmFilterTerm>[masked]), isEmpty);
      const DmFilterTerm short = DmFilterTerm(normalized: 'abc', blocks: true);
      expect(blockedTermsIn('abcd', const <DmFilterTerm>[short]), isEmpty);
      expect(
        blockedTermsIn('an abc here', const <DmFilterTerm>[short]),
        <String>['abc'],
      );
    });
  });

  group('QC5 — the thread', () {
    testWidgets('QC5-T03 — a refused send names the term and keeps the text', (
      WidgetTester tester,
    ) async {
      final FakeQChat qchat = FakeQChat()
        ..refuseWith = const MessageBlocked(<String>['rivalsign']);
      await pumpMessages(tester, qchat: qchat, conversationId: 'c1');

      await tester.enterText(find.byType(TextField), 'try rivalsign');
      await tester.tap(find.byKey(const Key('qchat-send')));
      await tester.pumpAndSettle();

      expect(find.text(l10n.msgBlockedSent('"rivalsign"')), findsOneWidget);
      expect(
        tester.widget<TextField>(find.byType(TextField)).controller!.text,
        'try rivalsign',
      );
    });

    testWidgets('QC5-T04 — with the terms loaded, a draft containing one is '
        'warned about and Send says why it is unavailable', (
      WidgetTester tester,
    ) async {
      final FakeQChat qchat = FakeQChat()..terms = const <DmFilterTerm>[brand];
      await pumpMessages(tester, qchat: qchat, conversationId: 'c1');

      await tester.enterText(find.byType(TextField), 'try rivalsign');
      await tester.pumpAndSettle();
      final String warning = l10n.msgBlockedDraft('"rivalsign"');
      expect(find.text(warning), findsOneWidget);

      await tester.tap(find.byKey(const Key('qchat-send')));
      await tester.pumpAndSettle();
      expect(qchat.sent, isEmpty);
      // SF-08: the reason is the button's own, read by a screen reader.
      expect(find.bySemanticsLabel(RegExp('rivalsign')), findsWidgets);

      // Edited out: Send works again.
      await tester.enterText(find.byType(TextField), 'try the other one');
      await tester.pumpAndSettle();
      expect(find.text(warning), findsNothing);
      await tester.tap(find.byKey(const Key('qchat-send')));
      await tester.pumpAndSettle();
      expect(qchat.sent.single, ('c1', 'try the other one'));
    });

    testWidgets('QC5-T05 — a failed terms fetch is invisible and never '
        'prevents sending', (WidgetTester tester) async {
      final FakeQChat qchat = FakeQChat()..termsFail = true;
      await pumpMessages(tester, qchat: qchat, conversationId: 'c1');

      await tester.enterText(find.byType(TextField), 'try rivalsign');
      await tester.pumpAndSettle();
      expect(
        find.textContaining('rivalsign'),
        findsOneWidget,
      ); // the field only
      await tester.tap(find.byKey(const Key('qchat-send')));
      await tester.pumpAndSettle();
      expect(qchat.sent.single, ('c1', 'try rivalsign'));
    });

    testWidgets('QC5-T06 — the composer clears only a message that went', (
      WidgetTester tester,
    ) async {
      bool goes = false;
      await pumpComponent(
        tester,
        SupportChatScreen(
          messages: const <DirectMessage>[],
          selfId: 'me',
          onSend: (String _) async => goes,
          onBack: () {},
        ),
        chrome: PumpChrome.bare,
      );
      String field() =>
          tester.widget<TextField>(find.byType(TextField)).controller!.text;

      await tester.enterText(find.byType(TextField), 'kept');
      await tester.tap(find.byKey(const Key('qchat-send')));
      await tester.pumpAndSettle();
      expect(field(), 'kept');

      goes = true;
      await tester.tap(find.byKey(const Key('qchat-send')));
      await tester.pumpAndSettle();
      expect(field(), isEmpty);
    });
  });
}

class _Answer implements HttpClientAdapter {
  _Answer(this.status, this.body);
  final int status;
  final String body;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    body,
    status,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}
