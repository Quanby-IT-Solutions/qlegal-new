// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'a11y_storage_service.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Provider for [A11yStorageService].

@ProviderFor(a11yStorageService)
const a11yStorageServiceProvider = A11yStorageServiceProvider._();

/// Provider for [A11yStorageService].

final class A11yStorageServiceProvider
    extends
        $FunctionalProvider<
          A11yStorageService,
          A11yStorageService,
          A11yStorageService
        >
    with $Provider<A11yStorageService> {
  /// Provider for [A11yStorageService].
  const A11yStorageServiceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'a11yStorageServiceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$a11yStorageServiceHash();

  @$internal
  @override
  $ProviderElement<A11yStorageService> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  A11yStorageService create(Ref ref) {
    return a11yStorageService(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(A11yStorageService value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<A11yStorageService>(value),
    );
  }
}

String _$a11yStorageServiceHash() =>
    r'2594d74516a8d5f30b335904de84ec5f99f723ab';
