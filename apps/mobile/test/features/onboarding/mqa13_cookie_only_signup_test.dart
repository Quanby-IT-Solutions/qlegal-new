import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/data/http_email_registrar.dart';
import 'package:mobile/features/onboarding/data/otp_email_verifier.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';

/// MQA-13 (PAL-197): email sign-up on a backend **without** the `bearer()` plugin.
///
/// Measured against stg-qlegal on 2026-10-29, once the email-code route was deployed:
///
///     POST /auth/sign-up/email   ->  200  {token, user}
///                                    set-cookie: __Secure-better-auth.session_token=…
///                                    set-auth-token: ABSENT
///
/// Sign-in learned this in `WN-301`; sign-up and the email-code sign-in still read only the
/// header, so an account the server had just created ended on "Something went wrong on our
/// side" (QL20) on the "Your email" step.
class _CookieOnlyServer implements HttpClientAdapter {
  static const String cookieName = '__Secure-better-auth.session_token';
  static const String signedValue = 'raw-token.c2lnbmF0dXJl';

  final List<RequestOptions> requests = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    final Map<String, List<String>> json = <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    };

    if (options.path.endsWith('/sign-up/email') ||
        options.path.endsWith('/sign-in/email-otp')) {
      return ResponseBody.fromString(
        '{"token":"raw-token","user":{"id":"u1"}}',
        200,
        headers: <String, List<String>>{
          ...json,
          'set-cookie': <String>[
            '$cookieName=$signedValue; Max-Age=604800; Path=/; HttpOnly; '
                'Secure; SameSite=Lax',
          ],
        },
      );
    }

    if (options.path.endsWith('/auth/get-session')) {
      // Answers only to the cookie; a bearer alone gets `200 null`.
      final bool presentedCookie =
          (options.headers['Cookie'] as String?)?.contains(cookieName) ?? false;
      return ResponseBody.fromString(
        presentedCookie
            ? '{"session":{"expiresAt":"2099-01-01T00:00:00.000Z"},'
                  '"user":{"id":"u1"}}'
            : 'null',
        200,
        headers: json,
      );
    }

    // The profile calls the registrar makes after the account exists.
    return ResponseBody.fromString('{}', 200, headers: json);
  }
}

void main() {
  test(
    'MQA13-C01 sign-up on a cookie-only server makes the account and a session',
    () async {
      final _CookieOnlyServer server = _CookieOnlyServer();
      final Dio dio = Dio()..httpClientAdapter = server;
      final List<Session> adopted = <Session>[];

      final EmailSubmission result =
          await HttpEmailRegistrar(
            dio: dio,
            authClient: HttpAuthClient(dio),
            onSession: (Session s) async => adopted.add(s),
            onAccountCreated: () async {},
            onProfileNames: (RegistrationDetails _) async {},
          ).submit(
            const RegistrationDetails(
              firstName: 'Mqa',
              lastName: 'Thirteen',
              email: 'mqa13@example.ph',
            ),
            'Correct-horse1#',
          );

      expect(result, isNot(isA<EmailSubmissionFailed>()));
      expect(adopted, hasLength(1));
      expect(adopted.single.expiresAt.year, 2099);
      expect(
        adopted.single.sessionCookie,
        '${_CookieOnlyServer.cookieName}=${_CookieOnlyServer.signedValue}',
      );
    },
  );

  test('MQA13-C02 the email code signs in on a cookie-only server', () async {
    final _CookieOnlyServer server = _CookieOnlyServer();
    final Dio dio = Dio()..httpClientAdapter = server;
    final List<Session> adopted = <Session>[];

    final bool ok = await OtpEmailVerifier(
      dio: dio,
      email: 'mqa13@example.ph',
      authClient: HttpAuthClient(dio),
      onSession: (Session s) async => adopted.add(s),
    ).submitCode('123456');

    expect(ok, isTrue);
    expect(adopted.single.expiresAt.year, 2099);
    expect(
      server.requests.last.headers['Cookie'],
      contains(_CookieOnlyServer.cookieName),
    );
  });
}
