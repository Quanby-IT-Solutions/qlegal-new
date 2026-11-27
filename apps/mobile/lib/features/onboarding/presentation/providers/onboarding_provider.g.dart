// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'onboarding_provider.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Provider that manages onboarding completion state.
///
/// This provider is kept alive to maintain state throughout the app lifecycle.
/// It reads and writes to SharedPreferences via OnboardingStorageService.

@ProviderFor(OnboardingState)
const onboardingStateProvider = OnboardingStateProvider._();

/// Provider that manages onboarding completion state.
///
/// This provider is kept alive to maintain state throughout the app lifecycle.
/// It reads and writes to SharedPreferences via OnboardingStorageService.
final class OnboardingStateProvider
    extends $NotifierProvider<OnboardingState, bool> {
  /// Provider that manages onboarding completion state.
  ///
  /// This provider is kept alive to maintain state throughout the app lifecycle.
  /// It reads and writes to SharedPreferences via OnboardingStorageService.
  const OnboardingStateProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'onboardingStateProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$onboardingStateHash();

  @$internal
  @override
  OnboardingState create() => OnboardingState();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<bool>(value),
    );
  }
}

String _$onboardingStateHash() => r'fa5070bcf66043271a313b3e005f476e5e093c7a';

/// Provider that manages onboarding completion state.
///
/// This provider is kept alive to maintain state throughout the app lifecycle.
/// It reads and writes to SharedPreferences via OnboardingStorageService.

abstract class _$OnboardingState extends $Notifier<bool> {
  bool build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<bool, bool>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<bool, bool>,
              bool,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// The server's view of onboarding progress — ONB-10's completion check (AC 3) and
/// ONB-11's resume stage (FR-ON-RES-01) out of one endpoint. Refuses until the native
/// client can authenticate; see [OnboardingProgressSource] for why nothing is written.

@ProviderFor(onboardingProgressSource)
const onboardingProgressSourceProvider = OnboardingProgressSourceProvider._();

/// The server's view of onboarding progress — ONB-10's completion check (AC 3) and
/// ONB-11's resume stage (FR-ON-RES-01) out of one endpoint. Refuses until the native
/// client can authenticate; see [OnboardingProgressSource] for why nothing is written.

final class OnboardingProgressSourceProvider
    extends
        $FunctionalProvider<
          OnboardingProgressSource,
          OnboardingProgressSource,
          OnboardingProgressSource
        >
    with $Provider<OnboardingProgressSource> {
  /// The server's view of onboarding progress — ONB-10's completion check (AC 3) and
  /// ONB-11's resume stage (FR-ON-RES-01) out of one endpoint. Refuses until the native
  /// client can authenticate; see [OnboardingProgressSource] for why nothing is written.
  const OnboardingProgressSourceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'onboardingProgressSourceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$onboardingProgressSourceHash();

  @$internal
  @override
  $ProviderElement<OnboardingProgressSource> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  OnboardingProgressSource create(Ref ref) {
    return onboardingProgressSource(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(OnboardingProgressSource value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<OnboardingProgressSource>(value),
    );
  }
}

String _$onboardingProgressSourceHash() =>
    r'eac1ad07c4eba881fc38d52331be273dd13f6129';

/// ONB-8's KYC provider seam.

@ProviderFor(idCaptureSdk)
const idCaptureSdkProvider = IdCaptureSdkProvider._();

/// ONB-8's KYC provider seam.

final class IdCaptureSdkProvider
    extends $FunctionalProvider<IdCaptureSdk, IdCaptureSdk, IdCaptureSdk>
    with $Provider<IdCaptureSdk> {
  /// ONB-8's KYC provider seam.
  const IdCaptureSdkProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'idCaptureSdkProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$idCaptureSdkHash();

  @$internal
  @override
  $ProviderElement<IdCaptureSdk> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  IdCaptureSdk create(Ref ref) {
    return idCaptureSdk(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(IdCaptureSdk value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<IdCaptureSdk>(value),
    );
  }
}

String _$idCaptureSdkHash() => r'fc6ef3e678c329f1c2bc285d91ff202e133ace80';

/// ONB-7's camera permission seam (SEC-10, AC 3/4).
///
/// **Was never wired to anything.** The interface and both of its screens shipped with
/// ONB-7; the only implementation was `UnavailableCameraPermission`, waiting on "ONB-8
/// choosing a camera plugin". ONB-8 chose one that brings its own camera, so nothing ever
/// replaced the refusing stub and the pre-permission screen became unreachable — which is
/// the whole of what SEC-10 asks for.

@ProviderFor(cameraPermission)
const cameraPermissionProvider = CameraPermissionProvider._();

/// ONB-7's camera permission seam (SEC-10, AC 3/4).
///
/// **Was never wired to anything.** The interface and both of its screens shipped with
/// ONB-7; the only implementation was `UnavailableCameraPermission`, waiting on "ONB-8
/// choosing a camera plugin". ONB-8 chose one that brings its own camera, so nothing ever
/// replaced the refusing stub and the pre-permission screen became unreachable — which is
/// the whole of what SEC-10 asks for.

final class CameraPermissionProvider
    extends
        $FunctionalProvider<
          CameraPermission,
          CameraPermission,
          CameraPermission
        >
    with $Provider<CameraPermission> {
  /// ONB-7's camera permission seam (SEC-10, AC 3/4).
  ///
  /// **Was never wired to anything.** The interface and both of its screens shipped with
  /// ONB-7; the only implementation was `UnavailableCameraPermission`, waiting on "ONB-8
  /// choosing a camera plugin". ONB-8 chose one that brings its own camera, so nothing ever
  /// replaced the refusing stub and the pre-permission screen became unreachable — which is
  /// the whole of what SEC-10 asks for.
  const CameraPermissionProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'cameraPermissionProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$cameraPermissionHash();

  @$internal
  @override
  $ProviderElement<CameraPermission> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  CameraPermission create(Ref ref) {
    return cameraPermission(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(CameraPermission value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<CameraPermission>(value),
    );
  }
}

String _$cameraPermissionHash() => r'2d4df5f4682345f4f78bce2b29d6cd87da302e33';

/// Convenience provider to check if onboarding has been completed.

@ProviderFor(hasCompletedOnboarding)
const hasCompletedOnboardingProvider = HasCompletedOnboardingProvider._();

/// Convenience provider to check if onboarding has been completed.

final class HasCompletedOnboardingProvider
    extends $FunctionalProvider<bool, bool, bool>
    with $Provider<bool> {
  /// Convenience provider to check if onboarding has been completed.
  const HasCompletedOnboardingProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'hasCompletedOnboardingProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$hasCompletedOnboardingHash();

  @$internal
  @override
  $ProviderElement<bool> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  bool create(Ref ref) {
    return hasCompletedOnboarding(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<bool>(value),
    );
  }
}

String _$hasCompletedOnboardingHash() =>
    r'e0df33a72bcbc589fdc45e857b17e902278327e6';
