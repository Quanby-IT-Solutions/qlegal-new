import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/onboarding/data/http_email_verifier.dart';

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

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

/// The **real** shell, not an imitation — `WN-071` and `WN-074`.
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

/// WIR-8 — FR-ON-05, FR-ON-06, FR-AU-02.
void main() {
  group('WIR8-T01 — FR-ON-05: requesting a code', () {
    test('the three routes are the published ones', () {
      expect(
        HttpEmailVerifier.statusEndpoint,
        endsWith('/email/verification/status'),
      );
      expect(
        HttpEmailVerifier.requestEndpoint,
        endsWith('/email/verification/request'),
      );
      expect(
        HttpEmailVerifier.verifyEndpoint,
        endsWith('/email/verification/verify'),
      );
    });

    test('a request returns both clocks from the server', () async {
      final EmailVerificationStatus s = await HttpEmailVerifier(
        shellLike(
          _Adapter(
            body:
                '{"expiresAt":"2026-08-28T10:05:00Z",'
                '"resendAvailableAt":"2026-08-28T10:01:00Z"}',
          ),
        ),
      ).requestCode();
      expect(s.expiresAt, DateTime.utc(2026, 8, 28, 10, 5));
      expect(s.resendAvailableAt, DateTime.utc(2026, 8, 28, 10, 1));
      expect(s.isVerified, isFalse);
    });

    test('a missing clock stays null — never a substituted "now"', () async {
      // A screen counting down from a guessed expiry tells the user their code died while
      // it was still good, or keeps offering one that is already dead.
      final EmailVerificationStatus s = await HttpEmailVerifier(
        shellLike(_Adapter(body: '{}')),
      ).requestCode();
      expect(s.expiresAt, isNull);
      expect(s.resendAvailableAt, isNull);
    });
  });

  group('WIR8-T02 — FR-ON-06: submitting a code', () {
    test(
      'a correct code succeeds and sends the server\'s field name',
      () async {
        final _Adapter a = _Adapter(body: '{"ok":true}');
        expect(
          await HttpEmailVerifier(shellLike(a)).submitCode('123456'),
          isTrue,
        );
        expect(a.sent.single.data, <String, String>{'otp': '123456'});
      },
    );

    test('a wrong code is false, not an exception', () async {
      // Mistyping is an ordinary thing a person does. Routing it through the error surface
      // would give a fat-fingered digit the same treatment as a server outage.
      expect(
        await HttpEmailVerifier(
          shellLike(_Adapter(status: 400)),
        ).submitCode('000000'),
        isFalse,
      );
    });

    test('an outage still throws, so the screen can tell them apart', () async {
      await expectLater(
        HttpEmailVerifier(
          shellLike(_Adapter(status: 500)),
        ).submitCode('123456'),
        throwsA(isA<Object>()),
      );
    });
  });

  group('WIR8-T03 — AC 2: status drives the screen, not a local assumption', () {
    test(
      'the server\'s field name is emailVerified, and it is read as such',
      () async {
        // A mismatched key here reports every user as unverified forever — the kind of bug
        // that looks like a backend problem for a week.
        final EmailVerificationStatus s = await HttpEmailVerifier(
          shellLike(
            _Adapter(
              body:
                  '{"emailVerified":true,"expiresAt":null,'
                  '"resendAvailableAt":null}',
            ),
          ),
        ).status();
        expect(s.isVerified, isTrue);
      },
    );

    test('an unverified status reports false rather than throwing', () async {
      final EmailVerificationStatus s = await HttpEmailVerifier(
        shellLike(_Adapter(body: '{"emailVerified":false}')),
      ).status();
      expect(s.isVerified, isFalse);
    });

    test(
      'a non-object body is a server failure, not a false verification',
      () async {
        // Reporting "not verified" for an unreadable response would strand a verified user
        // on the code screen with a code that keeps working.
        await expectLater(
          HttpEmailVerifier(shellLike(_Adapter(body: '"nope"'))).status(),
          throwsA(isA<Object>()),
        );
      },
    );
  });
}
