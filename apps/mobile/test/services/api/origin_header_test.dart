import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-102` — the client sent an origin the server does not trust.
///
/// A **source contract**, in the style of `ONB1-T07`: whether a header is configured is a
/// fact about the file, not a behaviour to drive. Behaviour was verified the other way —
/// against the running backend, where the removed header is what produced `INVALID_ORIGIN`.
void main() {
  group('WIR6-T12 — a native client declares no page origin', () {
    late String source;

    setUpAll(() {
      // Comments stripped: the explanation below the change names the header, and a check
      // that fires on its own rationale is one people delete rather than satisfy — the
      // lesson FND-6's shell gate learned.
      source = File('lib/services/api/api_client.dart')
          .readAsStringSync()
          .split('\n')
          .where((String line) => !line.trimLeft().startsWith('//'))
          .join('\n');
    });

    test('no Origin header is set on the shared client', () {
      // It used to be the backend's own address, on the stated premise that it was
      // "already trusted". Better Auth trusts `baseURL` plus `BETTER_AUTH_TRUSTED_ORIGINS`
      // — the *web* app's origins — while the API answers elsewhere, so the header was an
      // untrusted origin on every request. In production, where the two are genuinely
      // different hosts, no accident of local configuration would hide it.
      expect(
        source.contains("'Origin'"),
        isFalse,
        reason:
            'a native client has no page origin, and this one was not trusted',
      );
      expect(source.contains('backendOrigin'), isFalse);
    });

    test('the two headers the API does need are still sent', () {
      expect(source.contains("'Content-Type': 'application/json'"), isTrue);
      expect(source.contains("'Accept': 'application/json'"), isTrue);
    });
  });
}
