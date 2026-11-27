import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';

class _Router implements HttpClientAdapter {
  _Router({this.answers = const <String, String>{}});

  final Map<String, String> answers;
  final List<RequestOptions> sent = <RequestOptions>[];

  List<String> get paths =>
      sent.map((RequestOptions o) => o.path.split('/v1').last).toList();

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

const String okLobby =
    '{"kind":"ok","sessionRoomId":"sr1","livekitRoomName":"room-1",'
    '"participantRole":"client","displayName":"Ana",'
    '"appointmentTitle":"Deed of Sale","enpName":"Atty. Cruz"}';

const String ticketBody =
    '{"token":"tok","livekitUrl":"wss://lk.example","livekitRoomName":"room-1",'
    '"sessionRoomId":"sr1","participantRole":"client","displayName":"Ana"}';

String locationBody(String reason, {bool allowed = true}) =>
    '{"verified":true,"result":{"allowed":$allowed,"reason":"$reason"}}';

/// WIR-16 — FR-VID-01, FR-VID-02, FR-VID-03, INT-04.
void main() {
  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 and AC 4 — the checks run first, then the token.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR16-T01 — FR-VID-03: the ordering is enforced, not remembered', () {
    test('the routes are the published ones', () {
      expect(
        HttpSessionJoinClient.lobbyCheckEndpoint,
        endsWith('/sessions/lobby-check'),
      );
      expect(
        HttpSessionJoinClient.locationStatusEndpoint,
        endsWith('/sessions/location/lobby-status'),
      );
      expect(
        HttpSessionJoinClient.joinTokenEndpoint,
        endsWith('/sessions/join-token'),
      );
    });

    test('a token cannot be minted before the lobby check has passed', () async {
      // `POST /sessions/join-token` summarises itself as minting a token "after lobby
      // checks". A client that could ask without them would make that a convention.
      final _Router r = _Router(
        answers: <String, String>{'join-token': ticketBody},
      );
      await expectLater(
        HttpSessionJoinClient(shellLike(r)).issueJoinToken('a1'),
        throwsA(isA<Object>()),
      );
      expect(r.sent, isEmpty, reason: 'it never reached the network');
    });

    test('checks first, then the token — in that order', () async {
      final _Router r = _Router(
        answers: <String, String>{
          'lobby-check': okLobby,
          'join-token': ticketBody,
        },
      );
      final HttpSessionJoinClient client = HttpSessionJoinClient(shellLike(r));

      final LobbyDecision decision = await client.lobbyCheck('a1');
      expect(decision.gate, LobbyGate.admitted);
      expect(decision.roomName, 'room-1');
      // The lobby names the meeting rather than showing an id nobody has seen.
      expect(decision.appointmentTitle, 'Deed of Sale');
      expect(decision.enpName, 'Atty. Cruz');

      final JoinTicket ticket = await client.issueJoinToken('a1');
      expect(ticket.token, 'tok');
      expect(ticket.roomName, 'room-1');
      expect(r.paths, <String>[
        '/sessions/lobby-check',
        '/sessions/join-token',
      ]);
    });

    test('admission is for one appointment, not for the client', () async {
      final HttpSessionJoinClient client = HttpSessionJoinClient(
        shellLike(
          _Router(
            answers: <String, String>{
              'lobby-check': okLobby,
              'join-token': ticketBody,
            },
          ),
        ),
      );
      await client.lobbyCheck('a1');
      expect(client.hasAdmitted('a1'), isTrue);
      // Passing one session's checks says nothing about another's.
      await expectLater(client.issueJoinToken('a2'), throwsA(isA<Object>()));
    });

    test('a later refusal closes the door it once opened', () async {
      // A session that has since ended must not still be joinable on an old admission.
      final Map<String, String> answers = <String, String>{
        'lobby-check': okLobby,
      };
      final HttpSessionJoinClient client = HttpSessionJoinClient(
        shellLike(_Router(answers: answers)),
      );
      await client.lobbyCheck('a1');
      expect(client.hasAdmitted('a1'), isTrue);

      answers['lobby-check'] = '{"kind":"session_ended"}';
      final LobbyDecision after = await client.lobbyCheck('a1');
      expect(after.gate, LobbyGate.ended);
      expect(client.hasAdmitted('a1'), isFalse);
    });

    test('a token that cannot be read is not a session', () async {
      final HttpSessionJoinClient client = HttpSessionJoinClient(
        shellLike(
          _Router(
            answers: <String, String>{
              'lobby-check': okLobby,
              'join-token': '{"token":"tok"}',
            },
          ),
        ),
      );
      await client.lobbyCheck('a1');
      await expectLater(client.issueJoinToken('a1'), throwsA(isA<Object>()));
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — a refusal names what to do, and the ten kinds stay distinct.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR16-T02 — the gate is ten answers, not a boolean', () {
    test('each kind maps to its own gate', () {
      const Map<String, LobbyGate> expected = <String, LobbyGate>{
        'ok': LobbyGate.admitted,
        'unauthenticated': LobbyGate.notSignedIn,
        'not_found': LobbyGate.notFound,
        'forbidden': LobbyGate.notYours,
        'wrong_status': LobbyGate.wrongStatus,
        'session_ended': LobbyGate.ended,
        'identity_required': LobbyGate.identityRequired,
        'guest_invite_invalid': LobbyGate.inviteInvalid,
        'guest_invite_expired': LobbyGate.inviteExpired,
      };
      // "You are not signed in", "the session has ended" and "we need to verify who you
      // are" lead somewhere different. One "cannot join" would strand all three.
      for (final MapEntry<String, LobbyGate> entry in expected.entries) {
        expect(LobbyGate.fromWire(entry.key), entry.value, reason: entry.key);
      }
      expect(expected.values.toSet(), hasLength(expected.length));
    });

    test('an unrecognised gate is not an open one', () {
      expect(LobbyGate.fromWire('some_new_kind'), LobbyGate.unrecognised);
      expect(LobbyGate.fromWire(null), LobbyGate.unrecognised);
      expect(LobbyGate.unrecognised.isAdmitted, isFalse);
    });

    test('a refused gate carries no room details to leak', () {
      final LobbyDecision d = LobbyDecision.fromJson(<String, Object?>{
        'kind': 'forbidden',
        'livekitRoomName': 'room-1',
      });
      expect(d.gate, LobbyGate.notYours);
      expect(d.roomName, isNull);
    });

    // `session end` fix — `LobbyCheckResultSchema`'s `wrong_status` member is
    // `z.object({ kind: z.literal("wrong_status"), status: z.string() })`
    // (packages/contracts/src/modules/v1/sessions/sessions.schema.ts), and
    // `lobbyCheck` (sessions.service.ts) returns exactly this the moment
    // `apt.status !== "in_session"` — which is what a session the notary already ended
    // reaches, since the appointment's own status flips to `ended` before the room's
    // `session_ended` branch is ever checked. The server sends `status` on every
    // `wrong_status` refusal; the client was reading `detail` only and discarding it.
    test('wrong_status carries the appointment status the server sent', () {
      final LobbyDecision ended = LobbyDecision.fromJson(<String, Object?>{
        'kind': 'wrong_status',
        'status': 'ended',
      });
      expect(ended.gate, LobbyGate.wrongStatus);
      expect(ended.status, 'ended');
      expect(
        ended.isEnded,
        isTrue,
        reason:
            'this is the actual shape the ended-session bug reaches the app in',
      );

      final LobbyDecision confirmed = LobbyDecision.fromJson(<String, Object?>{
        'kind': 'wrong_status',
        'status': 'confirmed',
      });
      expect(confirmed.status, 'confirmed');
      expect(confirmed.isEnded, isFalse);
    });

    test('session_ended is also isEnded, with no status field needed', () {
      final LobbyDecision d = LobbyDecision.fromJson(<String, Object?>{
        'kind': 'session_ended',
      });
      expect(d.gate, LobbyGate.ended);
      expect(d.isEnded, isTrue);
    });

    test('every other gate is never isEnded', () {
      for (final String kind in <String>[
        'unauthenticated',
        'not_found',
        'forbidden',
        'identity_required',
        'guest_invite_invalid',
        'guest_invite_expired',
      ]) {
        expect(
          LobbyDecision.fromJson(<String, Object?>{'kind': kind}).isEnded,
          isFalse,
          reason: kind,
        );
      }
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 and AC 5 — unknown is never a pass, and jurisdiction is stated plainly.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR16-T03 — FR-VID-02: a check that could not run tells us nothing', () {
    Future<LocationOutcome> statusFor(String body) => HttpSessionJoinClient(
      shellLike(_Router(answers: <String, String>{'lobby-status': body})),
    ).locationStatus('a1');

    test('being in the country, or at an embassy, passes', () async {
      for (final String reason in <String>[
        'in_philippines',
        'near_embassy',
        'enp_at_embassy_abroad',
      ]) {
        final LocationOutcome o = await statusFor(locationBody(reason));
        expect(o.verdict, LocationVerdict.allowed, reason: reason);
        expect(o.asCheckResult().state, CheckState.passed);
      }
    });

    test('outside the country and behind a VPN are different failures', () async {
      // A notarial act has a jurisdiction, and a VPN hides where the user really is.
      // Collapsing them would give one of the two users advice that cannot help.
      final LocationOutcome outside = await statusFor(
        locationBody('outside_philippines', allowed: false),
      );
      expect(outside.verdict, LocationVerdict.outside);
      expect(outside.asCheckResult().failure, CheckFailure.outsideJurisdiction);

      final LocationOutcome vpn = await statusFor(
        locationBody('vpn_detected', allowed: false),
      );
      expect(vpn.verdict, LocationVerdict.behindVpn);
      expect(vpn.asCheckResult().failure, CheckFailure.behindVpn);
    });

    test(
      'every could-not-tell reason is unknown, never a pass or a block',
      () async {
        for (final String reason in <String>[
          'location_unknown',
          'vpn_check_unavailable',
          'geolocation_error',
          'permission_denied',
          'unavailable',
          'timeout',
          'gps_accuracy_low',
          'google_maps_api_error',
          'server_error',
        ]) {
          final LocationOutcome o = await statusFor(
            locationBody(reason, allowed: false),
          );
          expect(o.verdict, LocationVerdict.unknown, reason: reason);
          expect(o.asCheckResult().state, CheckState.unknown);
          expect(
            o.asCheckResult().failure,
            isNull,
            reason: 'unknown does not block',
          );
        }
      },
    );

    test('nothing on file is unknown, not a refusal', () async {
      final LocationOutcome o = await statusFor('{"verified":false}');
      expect(o.verdict, LocationVerdict.unknown);
    });

    test('a check that could not run at all is unknown too', () async {
      // The route answered oddly. That has not told us the user is somewhere disallowed.
      final LocationOutcome o = await statusFor('[]');
      expect(o.verdict, LocationVerdict.unknown);
    });

    test('an unrecognised reason still honours an explicit allow', () async {
      // `allowed` is the decision; the reason is the explanation. A new explanation is not
      // a reason to overrule a decision that was made.
      expect(
        (await statusFor(locationBody('some_new_reason'))).verdict,
        LocationVerdict.allowed,
      );
      expect(
        (await statusFor(
          locationBody('some_new_reason', allowed: false),
        )).verdict,
        LocationVerdict.unknown,
      );
    });

    test('unknown is neither allowed nor known', () {
      expect(LocationVerdict.unknown.isAllowed, isFalse);
      expect(LocationVerdict.unknown.isKnown, isFalse);
      expect(LocationVerdict.allowed.isAllowed, isTrue);
    });

    test('the lobby list has a place to show it', () {
      // A check with no row is a check the user never sees.
      expect(ReadinessCheck.values, contains(ReadinessCheck.location));
    });
  });

  group('WIR16-T04 — the refusing implementations still refuse', () {
    test('both halves throw', () async {
      const UnavailableSessionLobbyClient lobby =
          UnavailableSessionLobbyClient();
      await expectLater(lobby.lobbyCheck('a1'), throwsA(isA<Object>()));
      await expectLater(lobby.locationStatus('a1'), throwsA(isA<Object>()));
      await expectLater(
        const UnavailableSessionJoinClient().issueJoinToken('a1'),
        throwsA(isA<Object>()),
      );
    });

    test('a join ticket never prints its token', () {
      // It is a capability: whoever holds it can join a notarial session (SEC-03).
      const JoinTicket ticket = JoinTicket(
        token: 'super-secret',
        livekitUrl: 'wss://lk',
        roomName: 'room-1',
        sessionRoomId: 'sr-1',
        displayName: 'Ana',
      );
      expect(ticket.toString(), isNot(contains('super-secret')));
    });
  });
}
