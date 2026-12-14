// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'pending_daily_liveness_store.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning

@ProviderFor(pendingDailyLivenessStore)
final pendingDailyLivenessStoreProvider = PendingDailyLivenessStoreProvider._();

final class PendingDailyLivenessStoreProvider
    extends
        $FunctionalProvider<
          PendingDailyLivenessStore,
          PendingDailyLivenessStore,
          PendingDailyLivenessStore
        >
    with $Provider<PendingDailyLivenessStore> {
  PendingDailyLivenessStoreProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'pendingDailyLivenessStoreProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$pendingDailyLivenessStoreHash();

  @$internal
  @override
  $ProviderElement<PendingDailyLivenessStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  PendingDailyLivenessStore create(Ref ref) {
    return pendingDailyLivenessStore(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(PendingDailyLivenessStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<PendingDailyLivenessStore>(value),
    );
  }
}

String _$pendingDailyLivenessStoreHash() =>
    r'08d101f08365d689afafb709084ddccf127b442b';
