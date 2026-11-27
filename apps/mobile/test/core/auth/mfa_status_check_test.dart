import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/auth/mfa_client.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

class _StatusClient extends UnavailableMfaClient {
  _StatusClient(this._answer);

  final Future<MfaStatus> Function() _answer;
  int calls = 0;

  @override
  Future<MfaStatus> status() {
    calls++;
    return _answer();
  }
}

/// The server never sends a machine code on its MFA 403, so the phone asks
/// `GET /email/mfa/status` when a session starts (the web's `navigateToMfa`).
void main() {
  final MfaStatus unverified = const MfaStatus(
    enabled: true,
    mfaVerified: false,
  );

  Future<(ProviderContainer, _StatusClient)> start(
    Future<MfaStatus> Function() answer, {
    required bool hasSession,
  }) async {
    final _StatusClient client = _StatusClient(answer);
    final ProviderContainer container = ProviderContainer(
      overrides: [
        mfaClientProvider.overrideWithValue(client),
        hasValidSessionProvider.overrideWith((Ref ref) => hasSession),
      ],
    );
    addTearDown(container.dispose);
    container.listen(mfaStatusOnSessionProvider, (_, _) {});
    await Future<void>.delayed(Duration.zero);
    return (container, client);
  }

  test(
    'an enabled, unverified session raises the challenge with return to Home',
    () async {
      final (ProviderContainer c, _StatusClient client) = await start(
        () async => unverified,
        hasSession: true,
      );
      expect(client.calls, 1);
      expect(c.read(mfaChallengeProvider).isPending, isTrue);
      expect(c.read(mfaChallengeProvider).returnTo, AppRoutes.home);
    },
  );

  test('a verified session raises nothing', () async {
    final (ProviderContainer c, _) = await start(
      () async => const MfaStatus(enabled: true, mfaVerified: true),
      hasSession: true,
    );
    expect(c.read(mfaChallengeProvider).isPending, isFalse);
  });

  test('MFA switched off raises nothing', () async {
    final (ProviderContainer c, _) = await start(
      () async => const MfaStatus(enabled: false, mfaVerified: false),
      hasSession: true,
    );
    expect(c.read(mfaChallengeProvider).isPending, isFalse);
  });

  test('a status that cannot be read fails open', () async {
    final (ProviderContainer c, _StatusClient client) = await start(
      () async => throw FailureMapper.of(FailureKind.offline),
      hasSession: true,
    );
    expect(client.calls, 1);
    expect(c.read(mfaChallengeProvider).isPending, isFalse);
  });

  test('no session, no question', () async {
    final (ProviderContainer c, _StatusClient client) = await start(
      () async => unverified,
      hasSession: false,
    );
    expect(client.calls, 0);
    expect(c.read(mfaChallengeProvider).isPending, isFalse);
  });
}
