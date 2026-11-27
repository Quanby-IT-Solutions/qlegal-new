// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'intent_store.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning

@ProviderFor(intentStore)
const intentStoreProvider = IntentStoreProvider._();

final class IntentStoreProvider
    extends $FunctionalProvider<IntentStore, IntentStore, IntentStore>
    with $Provider<IntentStore> {
  const IntentStoreProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'intentStoreProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$intentStoreHash();

  @$internal
  @override
  $ProviderElement<IntentStore> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  IntentStore create(Ref ref) {
    return intentStore(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(IntentStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<IntentStore>(value),
    );
  }
}

String _$intentStoreHash() => r'ac81f0e63ec46b759f3e2c8de7b2e6d6d6ff9993';
