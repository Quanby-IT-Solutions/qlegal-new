import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/shell/shell.dart';

class _Server implements HttpClientAdapter {
  /// The real server's sign-in body: a token and a user, and **no** expiry.
  static const String signInBody =
      '{"redirect":false,"token":"t","user":{"id":"u1"}}';

  final List<String> paths = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    paths.add(options.path);
    // The real server's two shapes, transcribed.
    final bool isSignIn = options.path.endsWith('/sign-in/email');
    return ResponseBody.fromString(
      isSignIn
          ? signInBody
          : '{"session":{"expiresAt":"2099-01-01T00:00:00.000Z"},'
                '"user":{"id":"u1"}}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
        HttpAuthClient.tokenHeader: <String>['issued-token'],
      },
    );
  }
}

/// `WN-110` — sign-in issues a token, not a session.
///
/// `POST /sign-in/email` answers `{redirect, token, user}`, with **no** `session.expiresAt`.
/// Handing that to `_sessionFrom` made `_expiry` throw `FailureKind.server`, which the user
/// reads as "something went wrong on our side". Nothing called this path until `WN-107`
/// pointed the sign-in screen at it, so it had never once produced a session.
void main() {
  Dio client(HttpClientAdapter adapter) => Dio()..httpClientAdapter = adapter;

  test('signing in returns a session with a real expiry', () async {
    final _Server server = _Server();
    final Session session = await HttpAuthClient(
      client(server),
    ).issue(email: 'juan@example.ph', password: 'correcthorse');

    // The expiry can only have come from `get-session`, because sign-in does not send one.
    expect(session.expiresAt.year, 2099);
    expect(session.accessToken, 'issued-token');
    expect(
      server.paths.map((String p) => p.split('/auth/').last),
      <String>['sign-in/email', 'get-session'],
      reason:
          'the token has to be exchanged for the session that carries its expiry',
    );
  });

  test('a sign-in with no token header is refused, not guessed at', () async {
    final Dio dio = Dio()..httpClientAdapter = _NoTokenServer();

    await expectLater(
      HttpAuthClient(dio).issue(email: 'juan@example.ph', password: 'x'),
      throwsA(isA<QFailure>()),
    );
  });
}

class _NoTokenServer implements HttpClientAdapter {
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
