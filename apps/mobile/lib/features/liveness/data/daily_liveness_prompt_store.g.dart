// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'daily_liveness_prompt_store.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning

@ProviderFor(dailyLivenessPromptStore)
const dailyLivenessPromptStoreProvider = DailyLivenessPromptStoreProvider._();

final class DailyLivenessPromptStoreProvider
    extends
        $FunctionalProvider<
          DailyLivenessPromptStore,
          DailyLivenessPromptStore,
          DailyLivenessPromptStore
        >
    with $Provider<DailyLivenessPromptStore> {
  const DailyLivenessPromptStoreProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'dailyLivenessPromptStoreProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$dailyLivenessPromptStoreHash();

  @$internal
  @override
  $ProviderElement<DailyLivenessPromptStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  DailyLivenessPromptStore create(Ref ref) {
    return dailyLivenessPromptStore(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DailyLivenessPromptStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DailyLivenessPromptStore>(value),
    );
  }
}

String _$dailyLivenessPromptStoreHash() =>
    r'ed540809b9ca518cf187e698794754abfc679c89';
