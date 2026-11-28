import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-108` — a cookie request must declare an origin, and a bearer request must not.
///
/// Better Auth enforces its CSRF check on any request carrying a **cookie**. Verified
/// against the running server: with a cookie and no `Origin`, sign-in answers
/// `403 MISSING_OR_NULL_ORIGIN`; with the API's own origin it answers `200`.
///
/// The auth plugin only emits `set-auth-token` when there is **no** `Origin`. Dio on
/// Android/iOS does not send `Origin` by itself; the client must not put it on
/// default headers, and may add it only when a cookie is actually attached.
///
/// A source contract, because whether a header is configured is a fact about the file.
void main() {
  group('WIR6-T12 — Origin is only sent with a cookie', () {
    late String source;

    setUpAll(() {
      source = File('lib/services/api/api_client.dart')
          .readAsStringSync()
          .split('\n')
          .where((String line) => !line.trimLeft().startsWith('//'))
          .join('\n');
    });

    test('Origin is not a default header', () {
      // A default Origin would make the server strip set-auth-token on sign-in.
      expect(source.contains("'Origin': backendOrigin"), isFalse);
    });

    test('a cookie request gets the API\'s own origin, not a hard-coded host', () {
      // Each environment answers on its own host, and Better Auth accepts a request's own
      // origin — so the value has to follow `API_BASE_URL` rather than name one server.
      expect(source.contains('Uri.parse(ApiConstants.baseUrl).origin'), isTrue);
      expect(
        source.contains(
          "options.headers.putIfAbsent('Origin', () => backendOrigin)",
        ),
        isTrue,
      );
    });

    test('the headers the API needs are still sent', () {
      expect(source.contains("'Content-Type': 'application/json'"), isTrue);
      expect(source.contains("'Accept': 'application/json'"), isTrue);
      expect(
        source.contains("'X-Qlegal-Platform-Id': ApiConstants.platformId"),
        isTrue,
        reason:
            'the merged backend needs the platform header to route NotarioPH requests',
      );
    });
  });
}
