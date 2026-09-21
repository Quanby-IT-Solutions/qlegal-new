import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/session/data/http_session_runtime.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/domain/session_state.dart';

class _Router implements HttpClientAdapter {
  _Router({this.answers = const <String, String>{}});

  final Map<String, String> answers;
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
    for (final MapEntry<String, String> entry in answers.entries) {
      if (options.path.contains(entry.key)) {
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

/// A recorder that genuinely stores — the only thing that can hand out a receipt.
class _Recorder implements RecordingDisclosureRecorder {
  int calls = 0;

  @override
  Future<DisclosureReceipt> record({
    required String appointmentId,
    required DateTime acknowledgedAt,
    required String noticeVersion,
  }) async {
    calls++;
    return DisclosureReceipt.stored(
      appointmentId: appointmentId,
      acknowledgedAt: acknowledgedAt,
      noticeVersion: noticeVersion,
    );
  }
}

String sessionBody(String status, {String? endedAt, String? recordingUrl}) =>
    '{"id":"sr1","appointmentId":"a1","livekitRoomName":"room-1",'
    '"enpId":"e1","clientId":"c1","clientName":"Ana","status":"$status",'
    '"startedAt":"2026-08-28T10:00:00Z",'
    '"endedAt":${endedAt == null ? 'null' : '"$endedAt"'},'
    '"recordingUrl":${recordingUrl == null ? 'null' : '"$recordingUrl"'},'
    '"documentIds":[],"notes":null}';

/// WIR-17 — FR-VID-04..10, SEC-06, SEC-08.
void main() {
  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — the app reflects the session's status, including the notary ending it.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR17-T01 — FR-VID-04: the server\'s status, read honestly', () {
    test('the routes are the published ones', () {
      expect(
        HttpSessionRuntime.sessionEndpoint('sr1'),
        endsWith('/sessions/sr1'),
      );
      expect(
        HttpSessionRuntime.recordingStartEndpoint('sr1'),
        endsWith('/sessions/sr1/recording/start'),
      );
      expect(
        HttpSessionRuntime.messagesEndpoint('sr1'),
        endsWith('/sessions/sr1/messages'),
      );
    });

    test('an active session reads as live', () async {
      final RemoteSessionState s = await HttpSessionRuntime(
        shellLike(
          _Router(
            answers: <String, String>{'/sessions/': sessionBody('active')},
          ),
        ),
      ).state('sr1');
      expect(s.status, RemoteSessionStatus.active);
      expect(s.status.isLive, isTrue);
      expect(s.status.isOver, isFalse);
      expect(s.roomName, 'room-1');
    });

    test('the notary ending it, and cancelling it, are both over', () async {
      // From the user's side both mean nothing more will happen in this session.
      for (final String status in <String>['completed', 'cancelled']) {
        final RemoteSessionState s = await HttpSessionRuntime(
          shellLike(
            _Router(
              answers: <String, String>{
                '/sessions/': sessionBody(
                  status,
                  endedAt: '2026-08-28T10:30:00Z',
                ),
              },
            ),
          ),
        ).state('sr1');
        expect(s.status.isOver, isTrue, reason: status);
        expect(s.endedAt, DateTime.utc(2026, 8, 28, 10, 30));
      }
    });

    test('scheduled is not live, and not over either', () async {
      final RemoteSessionState s = await HttpSessionRuntime(
        shellLike(
          _Router(
            answers: <String, String>{'/sessions/': sessionBody('scheduled')},
          ),
        ),
      ).state('sr1');
      expect(s.status.isLive, isFalse);
      expect(s.status.isOver, isFalse);
    });

    test('an unrecognised status is never live', () async {
      // Drawing a session as running because its status was unrecognised is how a user
      // sits in an empty room waiting for a notary who is not coming.
      final RemoteSessionState s = await HttpSessionRuntime(
        shellLike(
          _Router(
            answers: <String, String>{
              '/sessions/': sessionBody('some_new_state'),
            },
          ),
        ),
      ).state('sr1');
      expect(s.status, RemoteSessionStatus.unrecognised);
      expect(s.status.isLive, isFalse);
      expect(
        s.status.isOver,
        isFalse,
        reason: 'and it does not invent an ending either',
      );
    });

    test('a recording url means a finished file, not a running one', () async {
      final RemoteSessionState s = await HttpSessionRuntime(
        shellLike(
          _Router(
            answers: <String, String>{
              '/sessions/': sessionBody(
                'completed',
                recordingUrl: 'https://files/rec.mp4',
              ),
            },
          ),
        ),
      ).state('sr1');
      expect(s.hasRecording, isTrue);
    });

    test('a session the app cannot describe is not drawn as live', () async {
      await expectLater(
        HttpSessionRuntime(
          shellLike(_Router(answers: <String, String>{'/sessions/': '{}'})),
        ).state('sr1'),
        throwsA(isA<Object>()),
      );
    });

    test('the ended phase is reachable and stays rejoinable-free', () {
      // VID-2's model: an ended session offers no rejoin, because there is nothing to
      // rejoin — every other phase does.
      const NotarialSessionState ended = NotarialSessionState(
        phase: ConnectionPhase.ended,
      );
      expect(ended.isRejoinable, isFalse);
      expect(ended.isLive, isFalse);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — SEC-08: acknowledged AND recorded, before recording proceeds.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR17-T02 — SEC-08: a consent that was not stored is not a consent', () {
    test('recording needs a receipt, and only a recorder makes one', () async {
      final _Recorder recorder = _Recorder();
      final DisclosureReceipt receipt = await recorder.record(
        appointmentId: 'a1',
        acknowledgedAt: DateTime.utc(2026, 8, 28, 10),
        noticeVersion: 'rec-notice-v1',
      );
      expect(recorder.calls, 1);
      // The wording agreed to is part of the record: a consent to a notice nobody can
      // identify is not auditable.
      expect(receipt.noticeVersion, 'rec-notice-v1');

      final RecordingOutcome outcome = await HttpSessionRuntime(
        shellLike(
          _Router(
            answers: <String, String>{
              'recording/start': '{"recordingActive":true,"reason":"started"}',
            },
          ),
        ),
      ).startRecording('sr1', acknowledgement: receipt);
      expect(outcome, RecordingOutcome.started);
      expect(outcome.isRecording, isTrue);
    });

    test('a recorder that cannot store hands out nothing', () async {
      // No consent-record route exists on the backend (`WN-080`), so the shipped recorder
      // refuses — and because the receipt is the only key, recording cannot proceed as
      // though the acknowledgement had been stored.
      await expectLater(
        const UnavailableRecordingDisclosureRecorder().record(
          appointmentId: 'a1',
          acknowledgedAt: DateTime.utc(2026, 8, 28, 10),
          noticeVersion: 'rec-notice-v1',
        ),
        throwsA(isA<Object>()),
      );
    });

    test(
      'a receipt for nothing is refused before the request is sent',
      () async {
        final _Router r = _Router();
        await expectLater(
          HttpSessionRuntime(shellLike(r)).startRecording(
            'sr1',
            acknowledgement: DisclosureReceipt.stored(
              appointmentId: '',
              acknowledgedAt: DateTime.utc(2026, 8, 28),
              noticeVersion: 'v1',
            ),
          ),
          throwsA(isA<Object>()),
        );
        expect(r.sent, isEmpty);
      },
    );

    test('the six recording reasons stay distinct', () {
      // "Not configured in this environment" and "the session already ended" are both
      // "no recording", and only one is worth telling an operator about.
      expect(
        RecordingOutcome.fromWire('started', active: true),
        RecordingOutcome.started,
      );
      expect(
        RecordingOutcome.fromWire('already_active', active: true),
        RecordingOutcome.alreadyRunning,
      );
      expect(
        RecordingOutcome.fromWire('not_configured', active: false),
        RecordingOutcome.notConfigured,
      );
      expect(
        RecordingOutcome.fromWire('ended', active: false),
        RecordingOutcome.sessionOver,
      );
      expect(
        RecordingOutcome.fromWire('finalized', active: false),
        RecordingOutcome.sessionOver,
      );
      expect(
        RecordingOutcome.fromWire('failed', active: false),
        RecordingOutcome.failed,
      );
    });

    test('no reason given is not a licence to claim success', () {
      expect(
        RecordingOutcome.fromWire(null, active: false),
        RecordingOutcome.failed,
      );
      expect(RecordingOutcome.notConfigured.isRecording, isFalse);
      expect(RecordingOutcome.failed.isRecording, isFalse);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 and AC 4 — the two disconnections are different states.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR17-T03 — FR-VID-07: whose failure it is decides what is shown', () {
    test('three attempts, bounded on purpose', () {
      // An unbounded reconnect leaves someone watching a spinner through the appointment
      // they were waiting for.
      expect(NotarialSessionState.maxReconnectAttempts, 3);
    });

    test('my drop and the notary\'s drop are different phases', () {
      const NotarialSessionState mine = NotarialSessionState(
        phase: ConnectionPhase.reconnectingSelf,
      );
      const NotarialSessionState theirs = NotarialSessionState(
        phase: ConnectionPhase.waitingForNotary,
      );
      // Showing a user their own failure when the notary left is the app blaming them for
      // something they did not do.
      expect(mine.phase, isNot(theirs.phase));
      expect(mine.isInterrupted, isTrue);
      expect(theirs.isInterrupted, isTrue);
      expect(mine.isRejoinable, isTrue);
      expect(theirs.isRejoinable, isTrue);
    });

    test('the screen stays awake through an interruption', () {
      // A screen that sleeps during a reconnect is a session the user does not come back
      // to: the phone locks, the app backgrounds, and the retry never lands.
      const NotarialSessionState reconnecting = NotarialSessionState(
        phase: ConnectionPhase.reconnectingSelf,
      );
      expect(reconnecting.needsWakeLock, isTrue);
      expect(
        const NotarialSessionState(phase: ConnectionPhase.ended).needsWakeLock,
        isFalse,
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 5 — messages render and send.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR17-T04 — FR-VID-10: the conversation', () {
    test('messages come back oldest first', () async {
      final List<SessionMessage> messages = await HttpSessionRuntime(
        shellLike(
          _Router(
            answers: <String, String>{
              'messages':
                  '[{"id":"m2","sessionRoomId":"sr1","senderUserId":"e1",'
                  '"senderName":"Atty. Cruz","body":"Second",'
                  '"createdAt":"2026-08-28T10:05:00Z"},'
                  '{"id":"m1","sessionRoomId":"sr1","senderUserId":"c1",'
                  '"senderName":"Ana","body":"First",'
                  '"createdAt":"2026-08-28T10:00:00Z"}]',
            },
          ),
        ),
      ).messages('sr1');
      // A conversation read bottom-up is not a conversation.
      expect(messages.map((SessionMessage m) => m.body), <String>[
        'First',
        'Second',
      ]);
      expect(messages.first.senderName, 'Ana');
    });

    test('an unreadable time sorts oldest, not newest', () async {
      // Sorting it as the newest would put it above messages that came after it.
      final List<SessionMessage> messages = await HttpSessionRuntime(
        shellLike(
          _Router(
            answers: <String, String>{
              'messages':
                  '[{"id":"m1","body":"Undated"},'
                  '{"id":"m2","body":"Dated","createdAt":"2026-08-28T10:00:00Z"}]',
            },
          ),
        ),
      ).messages('sr1');
      expect(messages.map((SessionMessage m) => m.body), <String>[
        'Undated',
        'Dated',
      ]);
    });

    test(
      'an empty message is a disabled control, not a rejected request',
      () async {
        final _Router r = _Router();
        for (final String body in <String>['', '   ']) {
          await expectLater(
            HttpSessionRuntime(shellLike(r)).sendMessage('sr1', body),
            throwsA(isA<Object>()),
          );
        }
        expect(r.sent, isEmpty);
      },
    );

    test('the server\'s own length bound is checked here first', () async {
      final _Router r = _Router();
      await expectLater(
        HttpSessionRuntime(
          shellLike(r),
        ).sendMessage('sr1', 'x' * (HttpSessionRuntime.messageMaxLength + 1)),
        throwsA(isA<Object>()),
      );
      expect(r.sent, isEmpty);
      expect(HttpSessionRuntime.messageMaxLength, 4000);
    });

    test('a sent message is trimmed and comes back readable', () async {
      final _Router r = _Router(
        answers: <String, String>{
          'messages':
              '{"id":"m3","sessionRoomId":"sr1","senderUserId":"c1",'
              '"senderName":"Ana","body":"Hello",'
              '"createdAt":"2026-08-28T10:06:00Z"}',
        },
      );
      final SessionMessage sent = await HttpSessionRuntime(
        shellLike(r),
      ).sendMessage('sr1', '  Hello  ');
      expect(r.sent.single.data, <String, Object?>{'body': 'Hello'});
      expect(sent.body, 'Hello');
    });

    test(
      'a message the app cannot read would vanish, so it fails instead',
      () async {
        await expectLater(
          HttpSessionRuntime(
            shellLike(
              _Router(answers: <String, String>{'messages': '{"id":"m3"}'}),
            ),
          ).sendMessage('sr1', 'Hello'),
          throwsA(isA<Object>()),
        );
      },
    );

    test('a row with no body is dropped rather than shown blank', () async {
      final List<SessionMessage> messages = await HttpSessionRuntime(
        shellLike(
          _Router(
            answers: <String, String>{
              'messages': '[{"id":"m1"},{"id":"m2","body":"Hi"}]',
            },
          ),
        ),
      ).messages('sr1');
      expect(messages.single.body, 'Hi');
    });
  });

  group('WIR17-T05 — the refusing implementations still refuse', () {
    test('every direction throws', () async {
      const UnavailableSessionRuntime runtime = UnavailableSessionRuntime();
      await expectLater(runtime.state('sr1'), throwsA(isA<Object>()));
      await expectLater(runtime.messages('sr1'), throwsA(isA<Object>()));
      await expectLater(
        runtime.sendMessage('sr1', 'hi'),
        throwsA(isA<Object>()),
      );
      await expectLater(
        runtime.startRecording(
          'sr1',
          acknowledgement: DisclosureReceipt.stored(
            appointmentId: 'a1',
            acknowledgedAt: DateTime.utc(2026, 8, 28),
            noticeVersion: 'v1',
          ),
        ),
        throwsA(isA<Object>()),
      );
    });

    test('the wake lock stays silent rather than throwing', () async {
      // A screen that dims is a degraded session, not a failed one; taking down a
      // notarial act because the wake lock is unavailable is the cure being worse.
      const UnavailableWakeLock lock = UnavailableWakeLock();
      await lock.acquire();
      await lock.release();
    });

    test('the realtime channel refuses rather than polling', () async {
      // Polling would show a notary who left two minutes ago. WIR-18 replaces this.
      await expectLater(
        const UnavailableSessionEvents().connect('room-1'),
        throwsA(isA<Object>()),
      );
      expect(await const UnavailableSessionEvents().events.toList(), isEmpty);
    });
  });
}
