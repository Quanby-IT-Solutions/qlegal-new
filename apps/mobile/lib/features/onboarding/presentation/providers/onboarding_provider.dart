import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:mobile/features/onboarding/data/completion_source.dart';
import 'package:mobile/features/onboarding/data/http_id_capture.dart';
import 'package:mobile/features/onboarding/data/http_progress_source.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/features/onboarding/data/id_capture_sdk.dart';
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

/// The server's view of onboarding progress — ONB-10's completion check (AC 3) and
/// ONB-11's resume stage (FR-ON-RES-01) out of one endpoint. Refuses until the native
/// client can authenticate; see [OnboardingProgressSource] for why nothing is written.
@Riverpod(keepAlive: true)
OnboardingProgressSource onboardingProgressSource(Ref ref) =>
    // WIR-9 — the server's copy of progress, so resume works on a second device
    // (FR-ON-RES-01). The local record stays authoritative for the *furthest* step.
    HttpOnboardingProgressSource(ref.watch(dioProvider));

/// ONB-8's KYC provider seam. Refuses and reports itself unavailable until INT-03 lands
/// (`R-04`); the capture screen draws no shutter while it does.
@Riverpod(keepAlive: true)
IdCaptureSdk idCaptureSdk(Ref ref) =>
    // WIR-10 — the **server half** is real: `start` mints credentials and `sdk-callback`
    // records outcomes. `isAvailable` is still false because no native SDK consumes them
    // (`R-04`), so the screen draws no shutter — but the app can now tell "the provider is
    // not configured" from "this build has no camera integration".
    HttpIdCaptureSdk(ref.watch(dioProvider));

/// Convenience provider to check if onboarding has been completed.
@riverpod
bool hasCompletedOnboarding(Ref ref) {
  return ref.watch(onboardingStateProvider);
}
