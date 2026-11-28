import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/secure_storage_service.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _Adapter implements HttpClientAdapter {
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
      '{}',
      200,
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

Session _session() => Session(
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  expiresAt: DateTime.now().add(const Duration(hours: 1)),
  accountReference: 'acct_1',
);

/// `WN-109` — nothing attached the session to an ordinary request.
///
/// BEN-1 registered Better Auth's `bearer()` plugin so a native client need not hold a
/// browser cookie. Only `HttpAuthClient`'s three calls set `Authorization` explicitly;
/// everything else relied on a cookie, which is why the backend logged
/// `EmailVerifiedGuard: Session context missing` on ordinary routes.
void main() {
  late TokenStore tokens;

  Future<(Dio, _Adapter)> client() async {
    final _Adapter adapter = _Adapter();
    final Dio dio = await createDio(
      SecureStorageService(),
      connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      tokenStore: tokens,
    );
    dio.httpClientAdapter = adapter;
    return (dio, adapter);
  }

  setUp(() => tokens = TokenStore(InMemorySecureStore()));

  group('WIR6-T13 — the session travels as a bearer token', () {
    test('a stored session is attached to an ordinary request', () async {
      await tokens.write(_session());
      final (Dio dio, _Adapter adapter) = await client();

      await dio.get<Object?>('/anything');

      expect(
        adapter.sent.single.headers['Authorization'],
        'Bearer access-token',
      );
    });

    test('no session means no header, rather than an empty one', () async {
      final (Dio dio, _Adapter adapter) = await client();

      await dio.get<Object?>('/anything');

      expect(adapter.sent.single.headers.containsKey('Authorization'), isFalse);
    });

    test('an explicit header is never overwritten', () async {
      // `HttpAuthClient` passes a *refresh* token to refresh and revoke. Replacing it with
      // the access token would send the wrong credential to the one call whose whole job
      // is to exchange the other.
      await tokens.write(_session());
      final (Dio dio, _Adapter adapter) = await client();

      await dio.get<Object?>(
        '/anything',
        options: Options(
          headers: <String, Object?>{'Authorization': 'Bearer refresh-token'},
        ),
      );

      expect(
        adapter.sent.single.headers['Authorization'],
        'Bearer refresh-token',
      );
    });

    test(
      'no cookie is sent, because a cookie is what breaks the CSRF check',
      () async {
        // With a cookie the server answers 403 — MISSING_OR_NULL_ORIGIN without an Origin,
        // INVALID_ORIGIN with the API's own. Without one the whole cycle answers 200.
        await tokens.write(_session());
        final (Dio dio, _Adapter adapter) = await client();

        await dio.get<Object?>('/anything');

        final Map<String, dynamic> headers = adapter.sent.single.headers;
        expect(
          headers.keys.map((String k) => k.toLowerCase()),
          isNot(contains('cookie')),
        );
      },
    );

    test('sign-in declares the mobile client and sends no Origin', () async {
      // The server emits set-auth-token only when X-Qlegal-Client: mobile is present
      // and Origin is absent. These are Dio defaults, so they travel on sign-in.
      final (Dio dio, _Adapter adapter) = await client();

      await dio.post<Object?>(
        '/api/auth/sign-in/email',
        data: <String, String>{
          'email': 'maria@example.ph',
          'password': 'secret',
        },
      );

      final Map<String, dynamic> headers = adapter.sent.single.headers;
      expect(headers['X-Qlegal-Client'], 'mobile');
      expect(headers['X-Qlegal-Platform-Id'], ApiConstants.platformId);
      expect(
        headers.keys.map((String k) => k.toLowerCase()),
        isNot(contains('origin')),
      );
    });

    test('a cookie credential still gets the API origin for CSRF', () async {
      // WN-108 / WN-301: cookie without Origin is 403; Origin is added only then.
      await tokens.write(
        Session(
          accessToken: 'access-token',
          refreshToken: 'refresh-token',
          expiresAt: DateTime.now().add(const Duration(hours: 1)),
          accountReference: 'acct_1',
          sessionCookie: 'better-auth.session_token=cookie-value',
        ),
      );
      final (Dio dio, _Adapter adapter) = await client();

      await dio.get<Object?>('/anything');

      expect(adapter.sent.single.headers['Cookie'], isNotEmpty);
      expect(
        adapter.sent.single.headers['Origin'],
        Uri.parse(ApiConstants.baseUrl).origin,
      );
    });

    test('a signed session token is sent as issued, dots included', () async {
      await tokens.write(
        Session(
          accessToken: 'rawSessionToken.hmacSignature',
          refreshToken: 'refresh-token',
          expiresAt: DateTime.now().add(const Duration(hours: 1)),
          accountReference: 'acct_1',
        ),
      );
      final (Dio dio, _Adapter adapter) = await client();

      await dio.get<Object?>('/anything');

      expect(
        adapter.sent.single.headers['Authorization'],
        'Bearer rawSessionToken.hmacSignature',
      );
    });
  });
}
