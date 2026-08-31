import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-144` — a blocker that tells us when it clears.
///
/// Two seams refuse for one reason: **there is no route that records a consent.**
/// `ConsentRecorder` (ONB-7's identity consent) and `RecordingDisclosureRecorder` (VID-2's
/// recording disclosure) both need SEC-08's shape — purpose, timestamp, notice version —
/// and `/privacy/consents` offers only `GET` (list) and `POST /withdraw`. Verified against
/// the running backend: `POST` and `PUT /privacy/consents` both answer **404**, `GET`
/// answers `200 []`. BEN-3 says why in its own words: consent is "a single
/// `users.termsAcceptedAt` timestamp, not a set of records".
///
/// **This test exists because of `WN-142`.** Every refusing seam states its blocker in a
/// doc comment, and a doc comment cannot notice when the world changes: `IntentSync` still
/// says "every `/api/v1` route authenticates by cookie" a whole epic after bearer tokens
/// landed, and `R-04` sat closed-looking for months after its credentials were configured
/// (`WN-127`). Prose does not expire, so this is written as something that fails.
///
/// **When BEN-3 lands a create route, this test goes red** — not because anything broke,
/// but because two seams are now wirable and nobody would otherwise have looked.
void main() {
  group('BEN3-T01 — the consent gap reports its own closure', () {
    final File contract = File(
      '../../packages/contracts/src/modules/v1/privacy/privacy.contract.ts',
    );

    test('no route records a consent, so both recorders still refuse', () {
      // Skipped rather than failed when the contract is not on disk: a partial checkout
      // is not evidence about the backend, and a test that fails for the wrong reason
      // teaches people to ignore it.
      if (!contract.existsSync()) {
        markTestSkipped('contracts package not checked out');
        return;
      }

      final String source = contract.readAsStringSync();
      final List<String> paths = RegExp(
        r'path: "([^"]+)"',
      ).allMatches(source).map((RegExpMatch m) => m.group(1)!).toList();

      expect(
        paths,
        contains('/privacy/consents'),
        reason: 'the listing route is the one that does exist',
      );

      // A create route would be POST /privacy/consents, or something under it that is not
      // the withdrawal. Either would mean BEN-3 has landed the recording half.
      final Iterable<String> consentRoutes = paths.where(
        (String p) => p.startsWith('/privacy/consents'),
      );
      expect(
        consentRoutes.toSet(),
        <String>{'/privacy/consents', '/privacy/consents/withdraw'},
        reason:
            'a consent route appeared that is neither the list nor the withdrawal — BEN-3 '
            'has landed. Wire ConsentRecorder (ONB-7) and RecordingDisclosureRecorder '
            '(VID-2) against it; both are specified and both currently refuse.',
      );
    });
  });
}
