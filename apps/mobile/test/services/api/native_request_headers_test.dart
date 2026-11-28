import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/secure_storage_service.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

/// R5-1 evidence — what the app puts **on the wire**.
///
/// The backend treats a request as the native app only when it has
/// `X-Qlegal-Client: mobile`, no `Origin` and no `Sec-Fetch-Site`/`Sec-Fetch-Mode`. A browser
/// always sends `Sec-Fetch-*` (and page script cannot forge or remove them), so this is what
/// keeps a same-origin browser GET, which has no `Origin`, from being mistaken for the phone.
///
/// A real loopback socket, the real Dio client and the real `dart:io` `HttpClient`: the
/// request line and headers are read back from the server side, not from an in-process fake.
void main() {
  late HttpServer server;
  late List<HttpHeaders> received;

  setUp(() async {
    // flutter_test stubs dart:io HTTP with a 400; this test needs the real client.
    HttpOverrides.global = null;
    received = <HttpHeaders>[];
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    unawaited(
      server.forEach((HttpRequest request) {
        received.add(request.headers);
        request.response
          ..statusCode = 200
          ..headers.contentType = ContentType.json
          ..write('{}');
        request.response.close();
      }),
    );
  });

  tearDown(() => server.close(force: true));

  Future<Dio> client() async {
    final Dio dio = await createDio(
      SecureStorageService(),
      connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      tokenStore: TokenStore(InMemorySecureStore()),
    );
    dio.options.baseUrl = 'http://127.0.0.1:${server.port}';
    return dio;
  }

  group('R5-1 — the native request shape, as sent', () {
    test(
      'sign-in carries the mobile header and no Origin / Sec-Fetch-*',
      () async {
        final Dio dio = await client();

        await dio.post<Object?>(
          '/api/v1/auth/sign-in/email',
          data: <String, String>{
            'email': 'maria@example.ph',
            'password': 'secret',
          },
        );

        final HttpHeaders headers = received.single;
        expect(headers.value('x-qlegal-client'), 'mobile');
        expect(headers.value('origin'), isNull);
        expect(headers.value('sec-fetch-site'), isNull);
        expect(headers.value('sec-fetch-mode'), isNull);
        expect(headers.value('sec-fetch-dest'), isNull);
      },
    );

    test('a session refresh (get-session) has the same shape', () async {
      final Dio dio = await client();

      await dio.get<Object?>('/api/v1/auth/get-session');

      final HttpHeaders headers = received.single;
      expect(headers.value('x-qlegal-client'), 'mobile');
      expect(headers.value('origin'), isNull);
      expect(headers.value('sec-fetch-site'), isNull);
      expect(headers.value('sec-fetch-mode'), isNull);
    });
  });
}
