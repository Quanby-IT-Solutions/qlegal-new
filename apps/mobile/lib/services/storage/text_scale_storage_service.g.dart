// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'text_scale_storage_service.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Provider for [TextScaleStorageService].

@ProviderFor(textScaleStorageService)
const textScaleStorageServiceProvider = TextScaleStorageServiceProvider._();

/// Provider for [TextScaleStorageService].

final class TextScaleStorageServiceProvider
    extends
        $FunctionalProvider<
          TextScaleStorageService,
          TextScaleStorageService,
          TextScaleStorageService
        >
    with $Provider<TextScaleStorageService> {
  /// Provider for [TextScaleStorageService].
  const TextScaleStorageServiceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'textScaleStorageServiceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$textScaleStorageServiceHash();

  @$internal
  @override
  $ProviderElement<TextScaleStorageService> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  TextScaleStorageService create(Ref ref) {
    return textScaleStorageService(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(TextScaleStorageService value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<TextScaleStorageService>(value),
    );
  }
}

String _$textScaleStorageServiceHash() =>
    r'ed7e6e11f7cc824664d77cb67c0f737a73c33d9c';
