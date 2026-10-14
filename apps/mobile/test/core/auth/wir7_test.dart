import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/http_mfa_client.dart';
import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/auth/mfa_challenge.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({this.body = '{}', this.status = 200});
  final String body;
  final int status;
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
      body,
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// A Dio wired with the **real** `ShellInterceptor`, not an imitation of it.
///
/// `WN-071` was caused by a test that constructed the error it expected; a harness that
/// imitates the shell repeats that mistake one level up. Using the real interceptor is what
/// caught two defects here: that Dio's own `validateStatus` throws before any response hook
/// runs, and that `reject` without `callFollowingErrorInterceptor` silently stops every
/// later error interceptor.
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
      // No real waiting: the retry path is NetworkPolicy's to test, not this ticket's.
      sleep: (Duration _) async {},
    ),
  );
  return dio;
}

/// WIR-7 — FR-AU-03, SF-22, WN-038.
void main() {
  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — a 403 on any request routes to OTP and resumes.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR7-T01 — the challenge can arrive anywhere', () {
    test('a challenge remembers where the user was', () {
      final MfaChallengeNotifier n = MfaChallengeNotifier();
      expect(n.isPending, isFalse);
      n.raise('/documents');
      expect(n.isPending, isTrue);
      expect(n.returnTo, '/documents');
    });

    test(
      'the first challenge wins — a screen firing three requests raises three',
      () {
        // Letting the last overwrite the first returns the user to whichever request
        // finished last rather than where they were.
        final MfaChallengeNotifier n = MfaChallengeNotifier();
        n.raise('/documents');
        n.raise('/request/payment');
        n.raise('/session/lobby');
        expect(n.returnTo, '/documents');
      },
    );

    test('resolving hands the destination over exactly once', () {
      final MfaChallengeNotifier n = MfaChallengeNotifier();
      n.raise('/documents');
      expect(n.resolve(), '/documents');
      // A rebuild must not bounce the user back to a screen they have since left.
      expect(n.resolve(), isNull);
      expect(n.isPending, isFalse);
    });

    test('giving up clears without navigating', () {
      final MfaChallengeNotifier n = MfaChallengeNotifier();
      n.raise('/documents');
      n.clear();
      expect(n.isPending, isFalse);
      expect(n.resolve(), isNull);
    });

    test('the interceptor records an MFA 403 and passes the error on', () async {
      final MfaChallengeNotifier n = MfaChallengeNotifier();
      final _Adapter a = _Adapter(status: 403, body: '{"code":"mfa_required"}');
      final Dio dio = shellLike(a)
        ..interceptors.add(
          MfaChallengeInterceptor(
            notifier: n,
            currentLocation: () => '/documents',
          ),
        );

      // The request still fails — swallowing it would leave a spinner running behind the
      // OTP prompt.
      await expectLater(dio.get<Object?>('/anything'), throwsA(isA<Object>()));
      expect(n.returnTo, '/documents');
    });

    test('an ordinary 403 raises no challenge', () async {
      final MfaChallengeNotifier n = MfaChallengeNotifier();
      final Dio dio = shellLike(_Adapter(status: 403, body: '{}'))
        ..interceptors.add(
          MfaChallengeInterceptor(
            notifier: n,
            currentLocation: () => '/documents',
          ),
        );
      await expectLater(dio.get<Object?>('/anything'), throwsA(isA<Object>()));
      // A real permission error must not be swallowed into a code prompt.
      expect(n.isPending, isFalse);
    });

    test('a 401 raises no challenge — it means sign in again', () async {
      final MfaChallengeNotifier n = MfaChallengeNotifier();
      final Dio dio = shellLike(_Adapter(status: 401))
        ..interceptors.add(
          MfaChallengeInterceptor(notifier: n, currentLocation: () => '/x'),
        );
      await expectLater(dio.get<Object?>('/anything'), throwsA(isA<Object>()));
      expect(n.isPending, isFalse);
    });

    // `QA-AUTH-2` F2 — the two envelopes the app actually receives. Better Auth answers
    // flat (`{"code":"…"}`, the shape the tests above use); every Nest route answers
    // `{success, error: {code, message, details}}`, with the reason code the filter keeps
    // in production at `error.details.code`. The flat shape was the only one read, so no
    // Nest 403 could ever raise a challenge.
    test('the Nest envelope with a reason code raises the challenge', () async {
      final MfaChallengeNotifier n = MfaChallengeNotifier();
      final _Adapter a = _Adapter(
        status: 403,
        body:
            '{"success":false,"error":{"code":"ForbiddenException",'
            '"message":"MFA required","details":{"code":"MFA_REQUIRED"}}}',
      );
      final Dio dio = shellLike(a)
        ..interceptors.add(
          MfaChallengeInterceptor(notifier: n, currentLocation: () => '/home'),
        );
      await expectLater(dio.get<Object?>('/anything'), throwsA(isA<Object>()));
      expect(n.returnTo, '/home');
    });

    test(
      'a Nest 403 carrying only its class name is an ordinary refusal',
      () async {
        final MfaChallengeNotifier n = MfaChallengeNotifier();
        final _Adapter a = _Adapter(
          status: 403,
          body:
              '{"success":false,"error":{"code":"ForbiddenException",'
              '"message":"You may not open this document"}}',
        );
        final Dio dio = shellLike(a)
          ..interceptors.add(
            MfaChallengeInterceptor(
              notifier: n,
              currentLocation: () => '/home',
            ),
          );
        await expectLater(
          dio.get<Object?>('/anything'),
          throwsA(isA<Object>()),
        );
        // A real permission error keeps its meaning; the class name is not a reason.
        expect(n.isPending, isFalse);
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — the resend window is honoured and stated.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR7-T02 — SF-22: the wait is stated, not guessed', () {
    test('a challenge carries both clocks, from the server', () async {
      final HttpMfaClient c = HttpMfaClient(
        shellLike(
          _Adapter(
            body:
                '{"expiresAt":"2026-08-28T10:05:00Z",'
                '"resendAvailableAt":"2026-08-28T10:01:00Z"}',
          ),
        ),
      );
      final MfaChallenge ch = await c.requestCode();
      expect(ch.expiresAt, DateTime.utc(2026, 8, 28, 10, 5));
      expect(ch.resendAvailableAt, DateTime.utc(2026, 8, 28, 10, 1));
    });

    test(
      'the first request sends no body; only Resend asks for a new code',
      () async {
        const String body =
            '{"expiresAt":"2026-08-28T10:05:00Z",'
            '"resendAvailableAt":"2026-08-28T10:01:00Z"}';
        final _Adapter implicit = _Adapter(body: body);
        await HttpMfaClient(shellLike(implicit)).requestCode();
        expect(implicit.sent.single.data, isNull);

        final _Adapter explicit = _Adapter(body: body);
        await HttpMfaClient(shellLike(explicit)).requestCode(resend: true);
        expect(explicit.sent.single.data, <String, bool>{'resend': true});
        expect(explicit.sent.single.path, endsWith('/email/mfa/request'));
      },
    );

    test('a challenge with no clock is refused, not displayed', () async {
      // The screen cannot count down or offer a resend without one, and reporting it as
      // issued leaves the user watching a timer that never moves.
      await expectLater(
        HttpMfaClient(shellLike(_Adapter(body: '{}'))).requestCode(),
        throwsA(isA<Object>()),
      );
    });

    test(
      'status reports both the toggle and whether this session already passed',
      () async {
        final MfaStatus s = await HttpMfaClient(
          shellLike(
            _Adapter(
              body:
                  '{"enabled":true,"mfaVerified":false,'
                  '"expiresAt":null,"resendAvailableAt":null}',
            ),
          ),
        ).status();
        expect(s.enabled, isTrue);
        expect(s.mfaVerified, isFalse);
        // Nullable on the wire and nullable here — never a substituted "now".
        expect(s.expiresAt, isNull);
        expect(s.resendAvailableAt, isNull);
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — the four verify failures are distinguished, and a wrong code is not an outage.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR7-T03 — WN-038: a mistyped digit is not a server error', () {
    Future<MfaFailure?> verifyWith(String message, {int status = 400}) =>
        HttpMfaClient(
          shellLike(_Adapter(status: status, body: '{"message":"$message"}')),
        ).verify('123456');

    test('the four are NOT distinguished, and that is honest (WN-038)', () async {
      // They differ only in the English message the server sends. Reading a response body
      // here would be this client reaching past FND-6's mapping boundary — FR-GEN-05
      // forbids it and the shell gate refuses it. So every verify failure reports
      // `unrecognised` until the server sends a machine-readable code.
      for (final String message in <String>[
        'Invalid OTP code.',
        'OTP has expired.',
        'No active OTP found.',
        'OTP must be 6 digits.',
        'Something new the backend now says',
      ]) {
        expect(
          await verifyWith(message),
          MfaFailure.unrecognised,
          reason: message,
        );
      }
    });

    test('and it displays as the one piece of safe advice', () async {
      // "Check the code and try again" is safe whichever of the four actually happened.
      // Telling someone their code expired when it did not sends them to resend and
      // re-enter for nothing.
      final MfaFailure? f = await verifyWith('OTP has expired.');
      expect(f!.displayAs, MfaFailure.wrongCode);
    });

    test('the mapper AUTH-2 wrote still works, for the day a code arrives', () {
      // Kept and tested so `WN-038`'s ask is a one-line change rather than a rewrite.
      expect(MfaFailure.fromMessage('OTP has expired.'), MfaFailure.expired);
      expect(
        MfaFailure.fromMessage('No active OTP found.'),
        MfaFailure.noChallenge,
      );
      expect(
        MfaFailure.fromMessage('OTP must be 6 digits.'),
        MfaFailure.malformed,
      );
      expect(MfaFailure.fromMessage('Invalid OTP code.'), MfaFailure.wrongCode);
    });

    test('a wrong code is a value; an outage is an exception', () async {
      // Most people mistype at least once. Routing the ordinary case through the error
      // surface would give a fat-fingered digit the same treatment as a server outage.
      expect(await verifyWith('Invalid OTP code.'), isA<MfaFailure>());
      await expectLater(
        HttpMfaClient(shellLike(_Adapter(status: 500))).verify('123456'),
        throwsA(isA<Object>()),
        reason: 'a 500 is not the user mistyping',
      );
    });

    test(
      'success returns null, and sends the server\'s own field name',
      () async {
        final _Adapter a = _Adapter(body: '{"ok":true}');
        expect(await HttpMfaClient(shellLike(a)).verify('123456'), isNull);
        expect(a.sent.single.data, <String, String>{'otp': '123456'});
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — the preference reports what happened, not what was asked.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR7-T04 — FR-SET-03: the MFA preference', () {
    test('reading and writing use the same route', () {
      expect(
        HttpMfaClient.preferenceEndpoint,
        endsWith('/email/mfa/preference'),
      );
      expect(HttpMfaClient.statusEndpoint, endsWith('/email/mfa/status'));
      expect(HttpMfaClient.requestEndpoint, endsWith('/email/mfa/request'));
      expect(HttpMfaClient.verifyEndpoint, endsWith('/email/mfa/verify'));
    });

    test(
      'the toggle reports the server\'s answer, not the value it sent',
      () async {
        // A toggle that echoes its own request shows "on" after a refusal.
        final bool result = await HttpMfaClient(
          shellLike(_Adapter(body: '{"enabled":false}')),
        ).setPreference(enabled: true);
        expect(result, isFalse);
      },
    );

    test('reading the preference works', () async {
      expect(
        await HttpMfaClient(
          shellLike(_Adapter(body: '{"enabled":true}')),
        ).preference(),
        isTrue,
      );
    });
  });
}
