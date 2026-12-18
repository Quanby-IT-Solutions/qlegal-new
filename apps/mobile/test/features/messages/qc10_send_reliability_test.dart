import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/messages/data/dm_outbox.dart';
import 'package:mobile/features/messages/data/qchat.dart';

import 'support/qchat_harness.dart';

/// QC-10 (PAL-121): a message that fails to send is not lost.
///
/// The upload queue's rule on the same `ConnectivityMonitor`: a failure while offline
/// waits and goes on reconnection; a failure with a connection is held, with its text,
/// for the user to retry once.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  final DateTime t0 = DateTime.utc(2026, 10, 11, 4);

  DirectMessage serverCopy(String body, {DateTime? at, String sender = 'me'}) =>
      DirectMessage(
        id: 'srv-$body',
        senderId: sender,
        senderName: 'Me',
        content: body,
        sentAt: at ?? t0.add(const Duration(seconds: 1)),
      );

  group('QC10 — the outbox', () {
    late FakeQChat qchat;
    late FakeProbe probe;
    late ConnectivityMonitor connectivity;
    late DmOutbox outbox;

    setUp(() {
      qchat = FakeQChat();
      probe = FakeProbe();
      connectivity = fakeConnectivity(probe);
      outbox = DmOutbox(
        send: (String c, String b) => qchat.send(c, b),
        connectivity: connectivity,
        now: () => t0,
      );
    });

    tearDown(() {
      outbox.dispose();
      connectivity.dispose();
    });

    Future<void> goOffline() async {
      probe.answer = Reachability.deviceOffline;
      await connectivity.reportPossibleLoss();
    }

    test(
      'QC10-T01 — a failed send is kept, marked failed, text intact',
      () async {
        qchat.sendFailsWith = FailureKind.server;
        expect(await outbox.submit('c1', 'hello there'), isNull);
        final OutgoingMessage held = outbox.pendingFor('c1').single;
        expect(held.state, OutgoingState.failed);
        expect(held.body, 'hello there');
        expect(qchat.sent, isEmpty);
      },
    );

    test('QC10-T02 — retry sends exactly one copy, however often it is '
        'tapped', () async {
      qchat.sendFailsWith = FailureKind.server;
      await outbox.submit('c1', 'hello there');
      final String id = outbox.pendingFor('c1').single.localId;

      qchat
        ..sendFailsWith = null
        ..holdSend = Completer<void>();
      final Future<void> first = outbox.retry(id);
      final Future<void> second = outbox.retry(id);
      expect(outbox.pendingFor('c1').single.state, OutgoingState.sending);
      qchat.holdSend!.complete();
      await Future.wait(<Future<void>>[first, second]);

      expect(qchat.sent, <(String, String)>[('c1', 'hello there')]);
      expect(outbox.pendingFor('c1'), isEmpty);
    });

    test('QC10-T03 — offline: nothing is attempted; it waits, then goes once '
        'on reconnection', () async {
      await goOffline();
      final List<(String, DirectMessage)> heard = <(String, DirectMessage)>[];
      final StreamSubscription<(String, DirectMessage)> sub = outbox.sent
          .listen(heard.add);

      expect(await outbox.submit('c1', 'sent from a tunnel'), isNull);
      expect(outbox.pendingFor('c1').single.state, OutgoingState.waiting);
      expect(qchat.sendAttempts, 0);

      probe.answer = Reachability.reachable;
      connectivity.reportSuccess();
      await Future<void>.delayed(Duration.zero);
      await Future<void>.delayed(Duration.zero);

      expect(qchat.sent, <(String, String)>[('c1', 'sent from a tunnel')]);
      expect(outbox.pendingFor('c1'), isEmpty);
      expect(heard.single.$1, 'c1');
      await sub.cancel();
    });

    test('QC10-T04 — a send that fails because the connection dropped waits '
        'rather than failing', () async {
      qchat.sendFailsWith = FailureKind.offline;
      await outbox.submit('c1', 'mid-sentence');
      expect(outbox.pendingFor('c1').single.state, OutgoingState.waiting);

      qchat.sendFailsWith = null;
      connectivity.reportSuccess();
      // Already online as far as the monitor knew: the check it was asked to run is
      // what notices; here the recovery is reported directly.
      await goOffline();
      probe.answer = Reachability.reachable;
      connectivity.reportSuccess();
      await Future<void>.delayed(Duration.zero);
      await Future<void>.delayed(Duration.zero);
      expect(qchat.sent, <(String, String)>[('c1', 'mid-sentence')]);
    });

    test('QC10-T05 — a late success is one message: the server\'s copy drops '
        'the held one, and only the matching one', () async {
      qchat.sendFailsWith = FailureKind.server;
      await outbox.submit('c1', 'did this go?');
      await outbox.submit('c1', 'and this?');

      // Someone else's words, and an older message of the same text, match nothing.
      outbox
        ..reconcile(
          serverCopy('did this go?', sender: 'peer'),
          conversationId: 'c1',
          selfId: 'me',
        )
        ..reconcile(
          serverCopy('did this go?', at: t0.subtract(const Duration(hours: 1))),
          conversationId: 'c1',
          selfId: 'me',
        )
        ..reconcile(
          serverCopy('did this go?'),
          conversationId: 'c2',
          selfId: 'me',
        );
      expect(outbox.pendingFor('c1'), hasLength(2));

      outbox.reconcile(
        serverCopy('did this go?'),
        conversationId: 'c1',
        selfId: 'me',
      );
      expect(
        outbox.pendingFor('c1').map((OutgoingMessage m) => m.body),
        <String>['and this?'],
      );
    });

    test('QC10-T06 — a refusal for content goes back to the composer, and '
        'nothing is held', () async {
      qchat.refuseWith = const MessageBlocked(<String>['rivalsign']);
      await expectLater(
        outbox.submit('c1', 'try rivalsign'),
        throwsA(isA<MessageBlocked>()),
      );
      expect(outbox.pendingFor('c1'), isEmpty);
    });
  });

  group('QC10 — Try again asks the server first', () {
    late FakeQChat qchat;
    late ConnectivityMonitor connectivity;
    List<DirectMessage> onServer = <DirectMessage>[];
    bool checkFails = false;
    late DmOutbox outbox;

    setUp(() {
      qchat = FakeQChat();
      connectivity = fakeConnectivity();
      onServer = <DirectMessage>[];
      checkFails = false;
      outbox = DmOutbox(
        send: (String c, String b) => qchat.send(c, b),
        connectivity: connectivity,
        recent: (String c) async {
          if (checkFails) throw FailureMapper.of(FailureKind.offline);
          return onServer;
        },
        selfId: () => 'me',
        now: () => t0,
      );
    });

    tearDown(() {
      outbox.dispose();
      connectivity.dispose();
    });

    test('QC10-T10 — a timed-out send that landed is not posted again', () async {
      qchat.sendFailsWith = FailureKind.timeout;
      await outbox.submit('c1', 'did it land');
      expect(qchat.sendAttempts, 1);

      // The server stored it; its copy has not come back on the connection yet.
      onServer = <DirectMessage>[serverCopy('did it land')];
      qchat.sendFailsWith = null;
      await outbox.retry(outbox.pendingFor('c1').single.localId);

      expect(qchat.sendAttempts, 1);
      expect(qchat.sent, isEmpty);
      expect(outbox.pendingFor('c1'), isEmpty);
    });

    test('QC10-T11 — when the server cannot be asked, Try again still sends, '
        'once', () async {
      qchat.sendFailsWith = FailureKind.server;
      await outbox.submit('c1', 'second try');
      checkFails = true;
      qchat.sendFailsWith = null;
      await outbox.retry(outbox.pendingFor('c1').single.localId);
      expect(qchat.sent, <(String, String)>[('c1', 'second try')]);
      expect(outbox.pendingFor('c1'), isEmpty);
    });
  });

  group('QC10 — the thread', () {
    Future<void> type(WidgetTester tester, String text) async {
      await tester.enterText(find.byType(TextField), text);
      await tester.tap(find.byKey(const Key('qchat-send')));
      await tester.pumpAndSettle();
    }

    testWidgets('QC10-T07 — a failed send stays in the thread with Try again; '
        'retrying shows it once', (WidgetTester tester) async {
      final FakeQChat qchat = FakeQChat()..sendFailsWith = FailureKind.server;
      await pumpMessages(tester, qchat: qchat, conversationId: 'c1');

      await type(tester, 'please confirm');
      expect(find.text('please confirm'), findsOneWidget);
      expect(find.text(l10n.msgPendingFailed), findsOneWidget);
      // The composer is free again: the text lives in the thread now.
      expect(
        tester.widget<TextField>(find.byType(TextField)).controller?.text,
        isEmpty,
      );

      qchat.sendFailsWith = null;
      await tester.tap(find.text(l10n.msgPendingRetry));
      await tester.pumpAndSettle();
      expect(find.text('please confirm'), findsOneWidget);
      expect(find.text(l10n.msgPendingFailed), findsNothing);
      expect(qchat.sent, <(String, String)>[('c1', 'please confirm')]);
    });

    testWidgets('QC10-T08 — offline: the message waits in the thread and goes '
        'on reconnection', (WidgetTester tester) async {
      final FakeProbe probe = FakeProbe()..answer = Reachability.deviceOffline;
      final ConnectivityMonitor connectivity = fakeConnectivity(probe);
      final FakeQChat qchat = FakeQChat();
      await pumpMessages(
        tester,
        qchat: qchat,
        conversationId: 'c1',
        connectivity: connectivity,
      );
      await connectivity.reportPossibleLoss();
      await tester.pump();

      await type(tester, 'from the tunnel');
      expect(find.text(l10n.msgPendingWaiting), findsOneWidget);
      expect(qchat.sendAttempts, 0);

      probe.answer = Reachability.reachable;
      connectivity.reportSuccess();
      await tester.pumpAndSettle();
      expect(find.text(l10n.msgPendingWaiting), findsNothing);
      expect(find.text('from the tunnel'), findsOneWidget);
      expect(qchat.sent, <(String, String)>[('c1', 'from the tunnel')]);
      connectivity.dispose();
    });

    testWidgets('QC10-T09 — a send marked failed that reached the server after '
        'all is not shown twice', (WidgetTester tester) async {
      final FakeDmEvents events = FakeDmEvents();
      final FakeQChat qchat = FakeQChat()..sendFailsWith = FailureKind.timeout;
      await pumpMessages(
        tester,
        qchat: qchat,
        events: events,
        conversationId: 'c1',
      );
      await type(tester, 'did it go');
      expect(find.text(l10n.msgPendingFailed), findsOneWidget);

      events.deliver(
        'c1',
        DirectMessage(
          id: 'srv-1',
          senderId: 'me',
          senderName: 'Me',
          content: 'did it go',
          sentAt: DateTime.now().toUtc(),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('did it go'), findsOneWidget);
      expect(find.text(l10n.msgPendingFailed), findsNothing);
    });
  });
}
