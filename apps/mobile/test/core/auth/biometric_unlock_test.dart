import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth.dart';

/// FR-AU-06 — convenience-only, default off, **never** a substitute for notarial identity
/// verification. The third clause is the one with legal teeth.
void main() {
  late _FakeAuthenticator authenticator;

  setUp(() => authenticator = _FakeAuthenticator());

  BiometricUnlock unlock({required bool enabled}) =>
      BiometricUnlock(authenticator: authenticator, isEnabled: enabled);

  group('AUTH1-T12 — it can never stand in for identity verification', () {
    test('the notarial purposes are refused by name', () {
      for (final String purpose in <String>[
        'identity_verification',
        'liveness_check',
        'notarial_session',
        'document_signing',
      ]) {
        expect(
          BiometricUnlock.isPermittedFor(purpose),
          isFalse,
          reason:
              '$purpose: a fingerprint proves the same person holds the phone, not who '
              'they are to a notary',
        );
      }
    });

    test('unlocking an app session is permitted', () {
      expect(BiometricUnlock.isPermittedFor('app_unlock'), isTrue);
    });

    test(
      'a prohibited purpose is refused even when everything else is ready',
      () async {
        authenticator
          ..state = BiometricAvailability.available
          ..willSucceed = true;

        // Loud in debug, so it is caught at the keyboard...
        await expectLater(
          () => unlock(
            enabled: true,
          ).unlock(reason: 'Confirm your identity', purpose: 'liveness_check'),
          throwsA(isA<AssertionError>()),
        );

        // ...and refused in release, where the assert is compiled out.
        expect(BiometricUnlock.isPermittedFor('liveness_check'), isFalse);
        expect(authenticator.prompts, 0);
      },
    );
  });

  group('AUTH1-T13 — default off, and offered only when it can work', () {
    test('disabled means no prompt, whatever the hardware says', () async {
      authenticator
        ..state = BiometricAvailability.available
        ..willSucceed = true;

      expect(
        await unlock(
          enabled: false,
        ).unlock(reason: 'Unlock', purpose: 'app_unlock'),
        isFalse,
      );
      expect(authenticator.prompts, 0);
    });

    test(
      'the toggle is only offered when hardware is present and enrolled',
      () async {
        authenticator.state = BiometricAvailability.available;
        expect(await unlock(enabled: false).canBeOffered, isTrue);

        authenticator.state = BiometricAvailability.notEnrolled;
        expect(
          await unlock(enabled: false).canBeOffered,
          isFalse,
          reason:
              'offering a switch that cannot work is worse than not offering one',
        );

        authenticator.state = BiometricAvailability.unsupported;
        expect(await unlock(enabled: false).canBeOffered, isFalse);
      },
    );

    test('enabled and available and accepted → unlocked', () async {
      authenticator
        ..state = BiometricAvailability.available
        ..willSucceed = true;

      expect(
        await unlock(
          enabled: true,
        ).unlock(reason: 'Unlock', purpose: 'app_unlock'),
        isTrue,
      );
      expect(authenticator.prompts, 1);
    });

    test(
      'a refused prompt fails closed, so the password path remains',
      () async {
        authenticator
          ..state = BiometricAvailability.available
          ..willSucceed = false;

        expect(
          await unlock(
            enabled: true,
          ).unlock(reason: 'Unlock', purpose: 'app_unlock'),
          isFalse,
        );
      },
    );
  });

  group('AUTH1-T14 — the shipped authenticator offers nothing', () {
    test(
      'unsupported until a plugin is chosen, so the feature is absent not broken',
      () async {
        const BiometricAuthenticator shipped =
            UnavailableBiometricAuthenticator();
        expect(await shipped.availability(), BiometricAvailability.unsupported);
        expect(await shipped.authenticate(reason: 'x'), isFalse);
      },
    );
  });
}

class _FakeAuthenticator implements BiometricAuthenticator {
  BiometricAvailability state = BiometricAvailability.unsupported;
  bool willSucceed = false;
  int prompts = 0;

  @override
  Future<BiometricAvailability> availability() async => state;

  @override
  Future<bool> authenticate({required String reason}) async {
    prompts++;
    return willSucceed;
  }
}
