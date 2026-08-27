// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'locale_storage_service.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Provider for [LocaleStorageService].

@ProviderFor(localeStorageService)
const localeStorageServiceProvider = LocaleStorageServiceProvider._();

/// Provider for [LocaleStorageService].

final class LocaleStorageServiceProvider
    extends
        $FunctionalProvider<
          LocaleStorageService,
          LocaleStorageService,
          LocaleStorageService
        >
    with $Provider<LocaleStorageService> {
  /// Provider for [LocaleStorageService].
  const LocaleStorageServiceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'localeStorageServiceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$localeStorageServiceHash();

  @$internal
  @override
  $ProviderElement<LocaleStorageService> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  LocaleStorageService create(Ref ref) {
    return localeStorageService(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(LocaleStorageService value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<LocaleStorageService>(value),
    );
  }
}

String _$localeStorageServiceHash() =>
    r'fb941d8d613d6fe427c531b428565f062e364254';
