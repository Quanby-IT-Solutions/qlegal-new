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

String _$onboardingStateHash() => r'01e9bb879864890e25b665b7725bd65ab31b45d7';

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
    r'4e824e1a75cfdee88456af006d0866bdcb3be9a7';

/// ONB-8's KYC provider seam. Refuses and reports itself unavailable until INT-03 lands
/// (`R-04`); the capture screen draws no shutter while it does.

@ProviderFor(idCaptureSdk)
const idCaptureSdkProvider = IdCaptureSdkProvider._();

/// ONB-8's KYC provider seam. Refuses and reports itself unavailable until INT-03 lands
/// (`R-04`); the capture screen draws no shutter while it does.

final class IdCaptureSdkProvider
    extends $FunctionalProvider<IdCaptureSdk, IdCaptureSdk, IdCaptureSdk>
    with $Provider<IdCaptureSdk> {
  /// ONB-8's KYC provider seam. Refuses and reports itself unavailable until INT-03 lands
  /// (`R-04`); the capture screen draws no shutter while it does.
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

String _$idCaptureSdkHash() => r'd97b010169757f4d24d17fcfbcbfa4ed36115bb6';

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
