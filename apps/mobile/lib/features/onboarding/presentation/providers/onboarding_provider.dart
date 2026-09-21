import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/onboarding/data/completion_source.dart';
import 'package:mobile/features/onboarding/data/device_camera_permission.dart';
import 'package:mobile/features/onboarding/data/http_id_capture.dart';
import 'package:mobile/features/onboarding/data/http_progress_source.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/features/onboarding/data/id_capture_sdk.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';
import 'package:mobile/services/storage/onboarding_storage_service.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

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

  /// Records that this device has an account holder, because somebody signed in.
  ///
  /// **Onboarding is a first-run flow, and signing in is proof it is not needed** (`WN-121`).
  /// The flag was set only at Annex A screen 10, so a user who *signed in* — the common
  /// case for anyone reinstalling, or using a second device — never set it, and signing out
  /// dropped them back to Welcome as though the app were new to them.
  ///
  /// Called from the ways in and **never from within onboarding**: setting it mid-flow would
  /// make rule 2 sweep the user off Annex A between screens 6 and 7. ONB-10 still sets it
  /// for the users who arrive that way.
  Future<void> markAccountEstablished() => completeOnboarding();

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

/// ONB-8's KYC provider seam.
@Riverpod(keepAlive: true)
IdCaptureSdk idCaptureSdk(Ref ref) =>
    // WIR-10 — both halves are real now: `start` mints credentials, `sdk-callback` records
    // outcomes, and `hyperkyc_flutter` consumes them. `isAvailable` therefore reads "yes
    // unless the server has told us otherwise" rather than a hardcoded false, so the app
    // can tell "the provider is not configured" from "this build has no camera
    // integration". The doc here claimed the opposite long after `R-04` was closed.
    HttpIdCaptureSdk(ref.watch(dioProvider));

/// ONB-7's camera permission seam (SEC-10, AC 3/4).
///
/// **Was never wired to anything.** The interface and both of its screens shipped with
/// ONB-7; the only implementation was `UnavailableCameraPermission`, waiting on "ONB-8
/// choosing a camera plugin". ONB-8 chose one that brings its own camera, so nothing ever
/// replaced the refusing stub and the pre-permission screen became unreachable — which is
/// the whole of what SEC-10 asks for.
@Riverpod(keepAlive: true)
CameraPermission cameraPermission(Ref ref) => DeviceCameraPermission(
  // Preferences, not the vault: the stored flag is "a dialog was shown", which identifies
  // nobody. Same drawer, and the same one-line visible choice, as the notifications seam.
  PreferencesKeyValueStore(ref.watch(sharedPreferencesProvider)),
);

/// Convenience provider to check if onboarding has been completed.
@riverpod
bool hasCompletedOnboarding(Ref ref) {
  return ref.watch(onboardingStateProvider);
}
