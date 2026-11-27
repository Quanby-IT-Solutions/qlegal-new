import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-108` — the client must declare an origin, and `WN-102` removed it.
///
/// Better Auth enforces its CSRF check on any request carrying a **cookie**, and this client
/// attaches a cookie jar. Verified against the running server: with a cookie and no
/// `Origin`, sign-in answers `403 MISSING_OR_NULL_ORIGIN`; with the API's own origin it
/// answers `200`.
///
/// A source contract, because whether a header is configured is a fact about the file.
void main() {
  group('WIR6-T12 — the client declares the API\'s own origin', () {
    late String source;

    setUpAll(() {
      source = File('lib/services/api/api_client.dart')
          .readAsStringSync()
          .split('\n')
          .where((String line) => !line.trimLeft().startsWith('//'))
          .join('\n');
    });

    test('an Origin header is sent', () {
      // Removing it broke sign-in for every user with a cookie, which is every user who
      // has signed in once (`WN-108`).
      expect(source.contains("'Origin': backendOrigin"), isTrue);
    });

    test('it is derived from the configured API, not hard-coded', () {
      // Each environment answers on its own host, and Better Auth accepts a request's own
      // origin — so the value has to follow `API_BASE_URL` rather than name one server.
      expect(source.contains('Uri.parse(ApiConstants.baseUrl).origin'), isTrue);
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
