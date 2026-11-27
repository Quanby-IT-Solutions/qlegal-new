import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Blockers that tell us when they clear (`WN-144`, `WN-145`).
///
/// Every refusing seam states its blocker in a doc comment, and a doc comment cannot notice
/// that it has become false. `IntentSync` claimed "every `/api/v1` route authenticates by
/// cookie" for a whole epic after BEN-1 landed bearer tokens; `R-04` read as a missing
/// licence for months after its credentials were configured, and three tickets sat PARTIAL
/// behind it (`WN-127`). `WN-142` named the pattern. These are the answer to it: assertions
/// that go **red when the blocker lifts**, naming the seam to wire.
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
  group('BEN3-T02 — the intent gap reports its own closure', () {
    final File enums = File(
      '../../packages/contracts/src/modules/v1/shared/enums.ts',
    );

    test('no onboarding step carries the client intent', () {
      // `IntentSync` refuses because `OnboardingStepEnum` is the ENP professional flow and
      // has no step for what Annex A screen 3 captures — notarize, sign, invited, explore.
      // ONB-3's second criterion requires that intent to be "recorded **and transmitted to
      // the backend**"; the recording half is done and the transmitting half has nowhere
      // to go.
      //
      // **This seam is why tripwires exist** (`WN-145`). Its other stated reason — "every
      // /api/v1 route authenticates by cookie" — stayed in the file for a whole epic after
      // BEN-1 landed bearer tokens, because prose cannot notice that it has become false.
      if (!enums.existsSync()) {
        markTestSkipped('contracts package not checked out');
        return;
      }

      final String source = enums.readAsStringSync();
      final int start = source.indexOf('OnboardingStepEnum');
      expect(start, greaterThan(-1), reason: 'OnboardingStepEnum was renamed');
      final String block = source.substring(start, source.indexOf(']', start));

      // **The control, without which this test cannot fail.** If the slice missed — the
      // enum renamed, the file reformatted — `block` would be empty or wrong and every
      // assertion below would pass vacuously, reporting a blocker that had actually
      // lifted. `WN-125` is the whole reason this line is here: an assertion that cannot
      // fail is not evidence.
      expect(
        block.contains('"client_profile"'),
        isTrue,
        reason:
            'the slice did not capture OnboardingStepEnum, so nothing below is checked',
      );

      for (final String intent in <String>[
        'notarize',
        'sign',
        'invited',
        'explore',
        'intent',
      ]) {
        expect(
          block.contains('"$intent"'),
          isFalse,
          reason:
              'OnboardingStepEnum gained "$intent" — the step ONB-3 AC 2 needs now exists. '
              'Wire IntentSync against POST /onboarding/step; the interface is already the '
              'specification and UnavailableIntentSync currently refuses.',
        );
      }
    });
  });

  group('VID2-T13 — the disclosure gap has a second door, and it is watched', () {
    final Directory contracts = Directory('../../packages/contracts/src');

    test('no route records a recording disclosure', () {
      // **Why this is not a duplicate of `BEN3-T01`.** `RecordingDisclosureRecorder` can be
      // unblocked two ways: BEN-3's generic consent-create route, which `BEN3-T01` watches,
      // **or** a session-scoped route — `/sessions/{id}/recording/disclosure` or similar —
      // which it would not see at all. VID-2 owns the session routes and BEN-3 owns the
      // consent table, so either team could land this without the other, and the one
      // tripwire would stay green through it.
      //
      // Thirty-six `/sessions/*` routes exist, including `recording/start` and
      // `recording/stop`. **None records the acknowledgement that must precede them**
      // (FR-VID-09, SEC-08).
      if (!contracts.existsSync()) {
        markTestSkipped('contracts package not checked out');
        return;
      }

      final List<String> paths = <String>[];
      for (final File file
          in contracts
              .listSync(recursive: true)
              .whereType<File>()
              .where((File f) => f.path.endsWith('.contract.ts'))) {
        for (final RegExpMatch m in RegExp(
          r'path: "([^"]+)"',
        ).allMatches(file.readAsStringSync())) {
          paths.add(m.group(1)!);
        }
      }

      // The control: an empty list would satisfy every assertion below by having nothing
      // to violate them (`WN-125`).
      expect(
        paths.where((String p) => p.startsWith('/sessions/')),
        isNotEmpty,
        reason: 'no session routes were read, so nothing below is checked',
      );

      final Iterable<String> disclosure = paths.where(
        (String p) => p.contains('disclosure') || p.contains('acknowledg'),
      );
      expect(
        disclosure,
        isEmpty,
        reason:
            'a disclosure route appeared: $disclosure. Wire RecordingDisclosureRecorder '
            '(VID-2, FR-VID-09) against it — it needs SEC-08\'s shape, purpose and '
            'timestamp and notice version, and UnavailableRecordingDisclosureRecorder '
            'refuses today rather than no-opping, because a recording that begins without '
            'a recorded acknowledgement is the one this cannot pretend about.',
      );
    });
  });

  group('INV1-T09 — the invitation gap reports its own closure', () {
    final Directory contracts = Directory('../../packages/contracts/src');

    /// Every invitation-shaped route the API publishes today.
    ///
    /// Thirty exist on notario-qsign and **not one of them is an invitation to sign a document**, which is
    /// what FR-INV-01..06 need and what `ResolvedInvitation` is shaped for — it carries a
    /// `documentTitle` and a `senderName`. They resolve organisation membership, admin
    /// access, a booking with a notary, a guest seat in a session, a firm-client
    /// relationship. `WN-048` records the gap; this is it, re-checked.
    const Set<String> known = <String>{
      '/admin/firm-clients/invites',
      '/admin/sub-orgs/doconchain/admin-invite/resend',
      '/admin/sub-orgs/doconchain/invite',
      '/commission-hearings/{id}/invite',
      '/doconchain-invite/submit',
      '/doconchain-invite/{token}',
      '/appointments/booking-invite',
      '/appointments/booking-invite/resolve',
      // The notario-qsign port (QA D10, 2026-11-28). This backend adds directory and
      // enterprise membership routes, a session guest-email fix and join links. Each was
      // re-read against its contract summary; none carries a document title and a sender:
      //   * ENP client directory: a signed-in client joins an independent ENP.
      '/enp-client-invite/accept',
      '/enp-client-invite/{token}',
      //   * Enterprise department links: one enterprise's admin invites another to link.
      '/enterprise-link-invite/accept',
      '/enterprise-link-invite/decline',
      '/enterprise-link-invite/{token}',
      '/enterprises/{id}/link-invites',
      '/enterprises/link-invites',
      '/enterprises/link-invites/cancel',
      '/enterprises/link-invites/resend',
      //   * Enterprise membership: admin set-password resend, client and ENP join links.
      '/enterprises/admin-invite/resend',
      '/enterprises/clients/invite',
      '/enterprises/enp-invite',
      '/enterprises/enp-invite/claim',
      '/enterprises/enp-invite/{token}',
      '/firm-client-invite/accept',
      '/firm-client-invite/{token}',
      //   * The ENP corrects a mistyped guest email and resends the meeting link.
      '/sessions/correct-guest-invite-email',
      '/sessions/invite-guest',
      '/sessions/{id}/guest-invite',
      '/sub-org-admin-invite/accept',
      // Arrived with the dev merge. Sets a password for a sub-org admin the platform
      // provisioned, during ordinary sign-up — no document, no sender, nothing to sign.
      '/sub-org-admin-invite/complete-signup',
      '/sub-org-admin-invite/{token}',
    };

    test('no route resolves an invitation to sign a document', () {
      if (!contracts.existsSync()) {
        markTestSkipped('contracts package not checked out');
        return;
      }

      final Set<String> found = <String>{};
      for (final File file
          in contracts
              .listSync(recursive: true)
              .whereType<File>()
              .where((File f) => f.path.endsWith('.contract.ts'))) {
        for (final RegExpMatch m in RegExp(
          r'path: "([^"]+)"',
        ).allMatches(file.readAsStringSync())) {
          final String path = m.group(1)!;
          if (path.contains('invite') || path.contains('invitation')) {
            found.add(path);
          }
        }
      }

      // The control: without it, a moved or renamed contract directory would yield an
      // empty set, the comparison below would still be a comparison, and a lifted blocker
      // would report as intact (`WN-125`).
      expect(
        found,
        isNotEmpty,
        reason: 'no contract files were read, so nothing below is checked',
      );

      expect(
        found,
        known,
        reason:
            'the set of invitation routes changed. **Deliberately noisy**: this trips on any '
            'new invite route, not only the one INV-1 needs, because a tripwire that can '
            'stay silent is the failure mode WN-142 recorded. Check whether the new route '
            'resolves an invitation to sign a document — carrying a document title and a '
            'sender. If it does, wire InvitationClient against it; UnavailableInvitationClient '
            'refuses today and the screen already says why. If it does not, add it here.',
      );
    });
  });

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

      // The control (WN-125). On notario-qsign (QA D10, 2026-11-28) the privacy contract
      // publishes only the deletion request the mobile port added; the consent list and
      // withdrawal this file used to anchor on do not exist on this backend, and the app
      // calls neither. So the anchor is the route that does exist.
      expect(
        paths,
        contains('/privacy/requests/deletion'),
        reason:
            'the privacy contract was not read, so nothing below is checked',
      );

      // Any consent route at all — a create, a list or a withdrawal — would mean BEN-3 has
      // started landing the recording half on this backend.
      final Iterable<String> consentRoutes = paths.where(
        (String p) => p.startsWith('/privacy/consents'),
      );
      expect(
        consentRoutes.toSet(),
        isEmpty,
        reason:
            'a consent route appeared — BEN-3 has landed. Wire ConsentRecorder (ONB-7) and '
            'RecordingDisclosureRecorder (VID-2) against it; both are specified and both '
            'currently refuse.',
      );
    });
  });
}
