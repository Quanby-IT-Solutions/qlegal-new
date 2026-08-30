import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/settings/data/profile_client.dart';

/// `WN-130` — the app called an account verified because it had finished onboarding.
///
/// Reported from a device: "why is that identity verified already, i haven't done any KYC
/// or uploading of ID". The server had been answering `identityStatus: "unverified"` all
/// along — confirmed against the running backend for a freshly registered account — and
/// nothing read it. Both screens computed
/// `!DeferredVerification.isOutstanding(furthest)`, which asks whether the user reached the
/// last onboarding screen. That is a different fact about a different thing, and it is true
/// of everyone who registers by email.
void main() {
  group('SET1-T20 — only the server decides who is verified', () {
    test('each contract value maps to itself', () {
      // IdentityStatusEnum, verbatim from packages/contracts.
      expect(IdentityStatus.fromWire('unverified'), IdentityStatus.unverified);
      expect(IdentityStatus.fromWire('pending'), IdentityStatus.pending);
      expect(IdentityStatus.fromWire('verified'), IdentityStatus.verified);
      expect(IdentityStatus.fromWire('rejected'), IdentityStatus.rejected);
      expect(IdentityStatus.fromWire('expired'), IdentityStatus.expired);
    });

    test('anything unrecognised is unverified, never verified', () {
      // A status the server starts sending, a null, a typo, a number. None of them may add
      // up to "this person's identity is confirmed" on a notarisation product.
      for (final Object? junk in <Object?>[
        null,
        '',
        'VERIFIED',
        'verified ',
        'approved',
        'true',
        1,
        <String>['verified'],
      ]) {
        expect(
          IdentityStatus.fromWire(junk).isVerified,
          isFalse,
          reason: 'unrecognised input $junk read as verified',
        );
      }
    });

    test('only verified is verified', () {
      // `pending` is a check in progress; `expired` is one that was passed and has lapsed —
      // `identityVerificationValidityDays` is why that state exists. Both mean "not now".
      expect(IdentityStatus.verified.isVerified, isTrue);
      for (final IdentityStatus other in <IdentityStatus>[
        IdentityStatus.unverified,
        IdentityStatus.pending,
        IdentityStatus.rejected,
        IdentityStatus.expired,
      ]) {
        expect(other.isVerified, isFalse, reason: other.name);
      }
    });

    test('the profile carries it, and defaults to unverified', () {
      // Transcribed from the running backend's answer for an account that has done no KYC.
      final UserProfile? fresh = UserProfile.fromJson(<String, Object?>{
        'id': 'u1',
        'name': 'Juan Dela Cruz',
        'email': 'juan@example.ph',
        'emailVerified': true,
        'identityStatus': 'unverified',
        'certificateStatus': 'none',
      });
      expect(fresh, isNotNull);
      expect(fresh!.identityStatus, IdentityStatus.unverified);
      expect(
        fresh.isEmailVerified,
        isTrue,
        reason:
            'a verified *email* is not a verified *identity*, and the server sends both',
      );

      // A response with no identityStatus at all must not read as verified either.
      final UserProfile? silent = UserProfile.fromJson(<String, Object?>{
        'id': 'u1',
        'name': 'Juan Dela Cruz',
      });
      expect(silent!.identityStatus.isVerified, isFalse);
    });
  });

  group('SET1-T21 — verification is never inferred from onboarding', () {
    test('neither screen derives it from how far onboarding got', () {
      // A source guard, in the shape `route_background_test` already uses, because the
      // defect is invisible in a widget test: both screens rendered perfectly, and what was
      // wrong was *which question they asked*. `_startNotarization` admits a verified user
      // straight into the notarisation wizard, so this inference did not merely mislabel a
      // badge — it opened the flow to someone who had never photographed an ID.
      for (final String path in <String>[
        'lib/features/home/presentation/screens/home_route.dart',
        'lib/features/settings/presentation/screens/settings_route.dart',
      ]) {
        final String source = File(path).readAsStringSync();
        final int at = source.indexOf('isVerified');
        expect(at, greaterThan(-1), reason: '$path no longer sets isVerified');

        final String assignment = source.substring(at, at + 260);
        expect(
          assignment.contains('DeferredVerification.isOutstanding'),
          isFalse,
          reason:
              '$path infers identity verification from onboarding progress again — the '
              'server answers identityStatus and it is the only authority (WN-130)',
        );
        expect(
          assignment.contains('identityStatus'),
          isTrue,
          reason: '$path must read the server verdict',
        );
      }
    });
  });
}
