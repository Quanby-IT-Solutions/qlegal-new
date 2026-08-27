// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'analytics_storage_service.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Provider for [AnalyticsStorageService].

@ProviderFor(analyticsStorageService)
const analyticsStorageServiceProvider = AnalyticsStorageServiceProvider._();

/// Provider for [AnalyticsStorageService].

final class AnalyticsStorageServiceProvider
    extends
        $FunctionalProvider<
          AnalyticsStorageService,
          AnalyticsStorageService,
          AnalyticsStorageService
        >
    with $Provider<AnalyticsStorageService> {
  /// Provider for [AnalyticsStorageService].
  const AnalyticsStorageServiceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'analyticsStorageServiceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$analyticsStorageServiceHash();

  @$internal
  @override
  $ProviderElement<AnalyticsStorageService> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  AnalyticsStorageService create(Ref ref) {
    return analyticsStorageService(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(AnalyticsStorageService value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<AnalyticsStorageService>(value),
    );
  }
}

String _$analyticsStorageServiceHash() =>
    r'90eba779ab0631c77098fd7b0a1f5ff241026445';
