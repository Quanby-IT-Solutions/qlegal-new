import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/features/onboarding/data/completion_source.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _CountingSource implements OnboardingProgressSource {
  int calls = 0;

  @override
  Future<bool> isComplete() async => (await stage()).isFinished;

  @override
  Future<ServerOnboardingStage> stage() async {
    calls++;
    // Never "could not tell" — the interface forbids it, so a signed-in launch gets a real
    // answer and the assertion is about *whether* it was asked.
    return ServerOnboardingStage.profile;
  }
}

/// `WN-116` — the app asked the server a question only a signed-in user can be the subject
/// of, on every launch.
void main() {
  late _CountingSource source;

  ProviderContainer containerWith({required bool signedIn}) {
    source = _CountingSource();
    return ProviderContainer(
      overrides: [
        onboardingProgressStorageProvider.overrideWithValue(
          InMemorySecureStore(),
        ),
        onboardingProgressSourceProvider.overrideWithValue(source),
        hasValidSessionProvider.overrideWithValue(signedIn),
      ],
    );
  }

  test('signed out, the server is not asked at all', () async {
    // `GET /onboarding/progress` is per-user. Without a session the server can only answer
    // "who?", and it logged `Session context missing` on every launch for ever — which is
    // how a genuine warning becomes background noise.
    final ProviderContainer container = containerWith(signedIn: false);
    addTearDown(container.dispose);

    await container.read(onboardingResumeControllerProvider.future);

    expect(source.calls, 0);
  });

  test('signed in, it is asked exactly once', () async {
    final ProviderContainer container = containerWith(signedIn: true);
    addTearDown(container.dispose);

    await container.read(onboardingResumeControllerProvider.future);

    expect(source.calls, 1);
  });
}
