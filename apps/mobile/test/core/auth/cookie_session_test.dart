import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/shell.dart';

/// A deployment **without** BEN-1's `bearer()` plugin, transcribed from the running one.
///
/// Measured against stg-qlegal on 2026-10-22:
///
///     POST /auth/sign-in/email   ->  200  {redirect, token, user}
///                                    set-cookie: __Secure-better-auth.session_token=…
///                                    set-auth-token: ABSENT
///     GET  /auth/get-session     ->  200  null            (bearer not honoured)
///                                    200  {session, user} (cookie presented)
///
/// The `200 null` is the trap: it is not an error, so nothing in the shell logs it, and
/// the app turned it into a bare `QL20` on the sign-in form.
class _CookieOnlyServer implements HttpClientAdapter {
  _CookieOnlyServer({this.cookieName = '__Secure-better-auth.session_token'});

  final String cookieName;
  final List<RequestOptions> requests = <RequestOptions>[];

  static const String signedValue = 'raw-token.c2lnbmF0dXJl';

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);

    if (options.path.endsWith('/sign-in/email')) {
      return ResponseBody.fromString(
        '{"redirect":false,"token":"raw-token","user":{"id":"u1"}}',
        200,
        headers: <String, List<String>>{
          Headers.contentTypeHeader: <String>[Headers.jsonContentType],
          // No `set-auth-token`. That is the whole point.
          'set-cookie': <String>[
            '$cookieName=$signedValue; Max-Age=604800; Path=/; HttpOnly; '
                'Secure; SameSite=Lax',
          ],
        },
      );
    }

    // `get-session` answers only to the cookie; a bearer alone gets `200 null`.
    final bool presentedCookie =
        (options.headers['Cookie'] as String?)?.contains(cookieName) ?? false;
    return ResponseBody.fromString(
      presentedCookie
          ? '{"session":{"expiresAt":"2099-01-01T00:00:00.000Z"},'
                '"user":{"id":"u1"}}'
          : 'null',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

void main() {
  Dio client(HttpClientAdapter adapter) => Dio()..httpClientAdapter = adapter;

  group('WN-301 — a backend that issues only a cookie', () {
    test('signing in produces a session carrying the cookie', () async {
      final _CookieOnlyServer server = _CookieOnlyServer();

      final Session session = await HttpAuthClient(
        client(server),
      ).issue(email: 'juan@example.ph', password: 'correcthorse');

      // Before the fix this threw `FailureKind.server` — QL20 on the form, and because
      // the throw is built client-side, nothing in the network log.
      expect(session.expiresAt.year, 2099);
      expect(session.accountReference, 'u1');
      expect(
        session.sessionCookie,
        '__Secure-better-auth.session_token=${_CookieOnlyServer.signedValue}',
        reason: 'the whole name=value pair travels, signature included',
      );
    });

    test(
      'the cookie is presented to get-session, or no expiry comes back',
      () async {
        final _CookieOnlyServer server = _CookieOnlyServer();

        await HttpAuthClient(
          client(server),
        ).issue(email: 'juan@example.ph', password: 'correcthorse');

        final RequestOptions getSession = server.requests.last;
        expect(getSession.path, endsWith('/auth/get-session'));
        expect(
          getSession.headers['Cookie'],
          contains('better-auth.session_token'),
        );
        // The bearer still goes too: harmless here, and correct against a BEN-1 server.
        expect(getSession.headers['Authorization'], 'Bearer raw-token');
      },
    );

    test(
      'an unprefixed cookie is recognised, for a plain-HTTP dev backend',
      () async {
        final _CookieOnlyServer server = _CookieOnlyServer(
          cookieName: 'better-auth.session_token',
        );

        final Session session = await HttpAuthClient(
          client(server),
        ).issue(email: 'juan@example.ph', password: 'correcthorse');

        expect(session.hasSessionCookie, isTrue);
      },
    );
  });

  group('a backend that issues nothing usable', () {
    test(
      'a 2xx with neither token nor cookie is still a server failure',
      () async {
        final Dio dio = Dio()..httpClientAdapter = _EmptyServer();

        await expectLater(
          HttpAuthClient(
            dio,
          ).issue(email: 'maria@example.ph', password: 'correcthorse'),
          throwsA(
            isA<QFailure>().having(
              (QFailure f) => f.kind,
              'kind',
              FailureKind.server,
            ),
          ),
        );
      },
    );
  });

  group('the session record', () {
    test('survives a storage round-trip with its cookie', () {
      final Session session = Session(
        accessToken: 'a',
        refreshToken: 'r',
        expiresAt: DateTime.utc(2099),
        accountReference: 'u1',
        sessionCookie: 'better-auth.session_token=v.sig',
      );

      final Session? read = Session.fromJson(session.toJson());

      expect(read, session);
      expect(read!.sessionCookie, 'better-auth.session_token=v.sig');
    });

    test('a record written before the cookie existed still reads', () {
      final Session? read = Session.fromJson(<String, Object?>{
        'accessToken': 'a',
        'refreshToken': 'r',
        'expiresAt': '2099-01-01T00:00:00.000Z',
        'accountReference': 'u1',
      });

      // Signing everybody out on upgrade would be a worse bug than the one being fixed.
      expect(read, isNotNull);
      expect(read!.hasSessionCookie, isFalse);
    });

    test('still reveals nothing when printed', () {
      final Session session = Session(
        accessToken: 'a',
        refreshToken: 'r',
        expiresAt: DateTime.utc(2099),
        accountReference: 'u1',
        sessionCookie: 'better-auth.session_token=supersecret.sig',
      );

      expect(session.toString(), isNot(contains('supersecret')));
    });
  });
}

class _EmptyServer implements HttpClientAdapter {
  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    '{"redirect":false,"user":{"id":"u1"}}',
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}
