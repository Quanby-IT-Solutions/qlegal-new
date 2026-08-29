import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/onboarding/data/http_email_registrar.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';
import 'package:mobile/features/onboarding/data/otp_email_verifier.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({
    this.body = '{}',
    this.status = 200,
    this.responseHeaders = const <String, List<String>>{},
  });
  final String body;
  final int status;
  final Map<String, List<String>> responseHeaders;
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
        ...responseHeaders,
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

class _StubAuthClient implements AuthClient {
  _StubAuthClient(this._session);
  final Session _session;
  final List<String> exchanged = <String>[];

  @override
  Future<Session> exchangeEmailVerification(String verificationToken) async {
    exchanged.add(verificationToken);
    return _session;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Session _session() => Session(
  accessToken: 'tok',
  refreshToken: 'tok',
  expiresAt: DateTime.now().add(const Duration(hours: 1)),
  accountReference: 'acct_1',
);

/// WIR-25 — FR-ON-05, FR-ON-06. The seam that stopped every user at screen 5 (`WN-088`).
void main() {
  group('WIR25-T01 — a new address is accepted and advances', () {
    test('it calls the published route', () async {
      final _Adapter a = _Adapter(body: '{"status":"accepted"}');
      final EmailSubmission result = await HttpEmailRegistrar(
        shellLike(a),
      ).submit('juan@example.ph');

      expect(result, isA<EmailAccepted>());
      expect(a.sent.single.path, endsWith('/onboarding/registration'));
      expect(a.sent.single.data, containsPair('email', 'juan@example.ph'));
    });
  });

  group('WIR25-T02 — a duplicate is a door, not a wall (ONB-5 AC 3)', () {
    test('the server status routes to sign-in, carrying the address', () async {
      final EmailSubmission result = await HttpEmailRegistrar(
        shellLike(_Adapter(body: '{"status":"already_registered"}')),
      ).submit('juan@example.ph');

      // The distinction the whole criterion rests on: an outcome, never a QFailure.
      expect(result, isA<EmailAlreadyRegistered>());
      expect((result as EmailAlreadyRegistered).email, 'juan@example.ph');
    });

    test(
      'a real outage is still a failure, not a mistaken duplicate',
      () async {
        final EmailSubmission result = await HttpEmailRegistrar(
          shellLike(_Adapter(body: '{}', status: 500)),
        ).submit('juan@example.ph');

        expect(result, isA<EmailSubmissionFailed>());
      },
    );
  });

  group('WIR25-T03 — verification issues the session (AUTH-1)', () {
    test('the token comes from the header, and is exchanged and adopted', () async {
      final _Adapter a = _Adapter(
        body: '{}',
        responseHeaders: <String, List<String>>{
          HttpAuthClient.tokenHeader: <String>['issued-token'],
        },
      );
      final _StubAuthClient auth = _StubAuthClient(_session());
      final List<Session> adopted = <Session>[];

      final bool ok = await OtpEmailVerifier(
        dio: shellLike(a),
        email: 'juan@example.ph',
        authClient: auth,
        onSession: (Session s) async => adopted.add(s),
      ).submitCode('123456');

      expect(ok, isTrue);
      expect(a.sent.single.path, endsWith('/auth/sign-in/email-otp'));
      // Read from the header because that is where `bearer()` puts it — a client reading
      // the body passes a test like this and fails against the real server (`WN-072`).
      expect(auth.exchanged, <String>['issued-token']);
      expect(adopted, hasLength(1));
    });

    test('a 2xx carrying no token is not treated as a session', () async {
      final _StubAuthClient auth = _StubAuthClient(_session());
      final List<Session> adopted = <Session>[];

      // Throws rather than returning false: an empty token is a server fault, not a
      // mistyped code, and advancing on it would leave the app believing it is signed in.
      await expectLater(
        OtpEmailVerifier(
          dio: shellLike(_Adapter(body: '{}')),
          email: 'juan@example.ph',
          authClient: auth,
          onSession: (Session s) async => adopted.add(s),
        ).submitCode('123456'),
        throwsA(isA<QFailure>()),
      );
      expect(adopted, isEmpty);
    });

    test('a wrong code is false, and issues no session', () async {
      final _StubAuthClient auth = _StubAuthClient(_session());
      final List<Session> adopted = <Session>[];

      final bool ok = await OtpEmailVerifier(
        dio: shellLike(_Adapter(body: '{}', status: 400)),
        email: 'juan@example.ph',
        authClient: auth,
        onSession: (Session s) async => adopted.add(s),
      ).submitCode('000000');

      expect(ok, isFalse);
      expect(adopted, isEmpty);
    });
  });

  group(
    'WIR25-T05 — the duplicate carries its address all the way (ONB-5 AC 3)',
    () {
      testWidgets('sign-in opens with the address already filled in', (
        WidgetTester tester,
      ) async {
        // The route has always appended `?email=`; the screen has always ignored it, so
        // "pre-filled" was never true (`WN-089`).
        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              locale: AppLocale.english,
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppLocale.supported,
              home: const LoginScreen(initialEmail: 'juan@example.ph'),
            ),
          ),
        );
        await tester.pump();

        expect(find.text('juan@example.ph'), findsOneWidget);
      });
    },
  );

  group('WIR25-T04 — resending goes to the anonymous route', () {
    test(
      'the address travels with it, because there is no session to infer it from',
      () async {
        final _Adapter a = _Adapter(body: '{}');
        final EmailVerificationStatus s = await OtpEmailVerifier(
          dio: shellLike(a),
          email: 'juan@example.ph',
          authClient: _StubAuthClient(_session()),
          onSession: (Session _) async {},
        ).requestCode();

        expect(
          a.sent.single.path,
          endsWith('/auth/email-otp/send-verification-otp'),
        );
        expect(a.sent.single.data, containsPair('email', 'juan@example.ph'));
        expect(a.sent.single.data, containsPair('type', 'sign-in'));
        expect(s.isVerified, isFalse);
      },
    );
  });
}
