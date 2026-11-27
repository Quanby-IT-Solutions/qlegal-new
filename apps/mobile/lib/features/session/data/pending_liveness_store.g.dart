// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'pending_liveness_store.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning

@ProviderFor(pendingLivenessStore)
const pendingLivenessStoreProvider = PendingLivenessStoreProvider._();

final class PendingLivenessStoreProvider
    extends
        $FunctionalProvider<
          PendingLivenessStore,
          PendingLivenessStore,
          PendingLivenessStore
        >
    with $Provider<PendingLivenessStore> {
  const PendingLivenessStoreProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'pendingLivenessStoreProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$pendingLivenessStoreHash();

  @$internal
  @override
  $ProviderElement<PendingLivenessStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  PendingLivenessStore create(Ref ref) {
    return pendingLivenessStore(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(PendingLivenessStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<PendingLivenessStore>(value),
    );
  }
}

String _$pendingLivenessStoreHash() =>
    r'14ecf1172731018c562cb27ede103fa5f4eed411';
