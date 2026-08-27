import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:mobile/features/onboarding/data/completion_source.dart';
import 'package:mobile/services/storage/onboarding_storage_service.dart';

part 'onboarding_provider.g.dart';

/// Provider that manages onboarding completion state.
///
/// This provider is kept alive to maintain state throughout the app lifecycle.
/// It reads and writes to SharedPreferences via OnboardingStorageService.
@Riverpod(keepAlive: true)
class OnboardingState extends _$OnboardingState {
  late OnboardingStorageService _storageService;

  @override
  bool build() {
    _storageService = ref.watch(onboardingStorageServiceProvider);
    return _storageService.hasCompletedOnboarding();
  }

  /// Marks onboarding as completed and updates state.
  Future<void> completeOnboarding() async {
    await _storageService.completeOnboarding();
    state = true;
  }

  /// Resets onboarding state (useful for testing or settings).
  Future<void> resetOnboarding() async {
    await _storageService.resetOnboarding();
    state = false;
  }
}

/// ONB-10 — the server's view of completion (AC 3). Refuses until the native client can
/// authenticate; see [OnboardingCompletionSource] for why nothing is written to it.
@Riverpod(keepAlive: true)
OnboardingCompletionSource onboardingCompletionSource(Ref ref) =>
    const UnavailableOnboardingCompletionSource();

/// Convenience provider to check if onboarding has been completed.
@riverpod
bool hasCompletedOnboarding(Ref ref) {
  return ref.watch(onboardingStateProvider);
}
