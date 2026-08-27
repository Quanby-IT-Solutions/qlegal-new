// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'operational_gate.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Where the last-known-good state lives.
///
/// **Plain preferences, not the vault.** A maintenance flag and three feature booleans
/// identify nobody, and SEC-02's audit stays meaningful only while the vault has few doors
/// — adding one for data that is not personal makes the list longer without making anything
/// safer. The storage audit caught the first draft of this file reaching for the vault out
/// of habit, which is exactly what it is for.

@ProviderFor(opsStorage)
const opsStorageProvider = OpsStorageProvider._();

/// Where the last-known-good state lives.
///
/// **Plain preferences, not the vault.** A maintenance flag and three feature booleans
/// identify nobody, and SEC-02's audit stays meaningful only while the vault has few doors
/// — adding one for data that is not personal makes the list longer without making anything
/// safer. The storage audit caught the first draft of this file reaching for the vault out
/// of habit, which is exactly what it is for.

final class OpsStorageProvider
    extends
        $FunctionalProvider<
          SecureKeyValueStore,
          SecureKeyValueStore,
          SecureKeyValueStore
        >
    with $Provider<SecureKeyValueStore> {
  /// Where the last-known-good state lives.
  ///
  /// **Plain preferences, not the vault.** A maintenance flag and three feature booleans
  /// identify nobody, and SEC-02's audit stays meaningful only while the vault has few doors
  /// — adding one for data that is not personal makes the list longer without making anything
  /// safer. The storage audit caught the first draft of this file reaching for the vault out
  /// of habit, which is exactly what it is for.
  const OpsStorageProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'opsStorageProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$opsStorageHash();

  @$internal
  @override
  $ProviderElement<SecureKeyValueStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SecureKeyValueStore create(Ref ref) {
    return opsStorage(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SecureKeyValueStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SecureKeyValueStore>(value),
    );
  }
}

String _$opsStorageHash() => r'b40782c8b9bef8e4364add5d662368328d6d9ae8';

@ProviderFor(operationalStateCache)
const operationalStateCacheProvider = OperationalStateCacheProvider._();

final class OperationalStateCacheProvider
    extends
        $FunctionalProvider<
          OperationalStateCache,
          OperationalStateCache,
          OperationalStateCache
        >
    with $Provider<OperationalStateCache> {
  const OperationalStateCacheProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'operationalStateCacheProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$operationalStateCacheHash();

  @$internal
  @override
  $ProviderElement<OperationalStateCache> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  OperationalStateCache create(Ref ref) {
    return operationalStateCache(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(OperationalStateCache value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<OperationalStateCache>(value),
    );
  }
}

String _$operationalStateCacheHash() =>
    r'030f9d3acf94d3eb255a4224a091dd2674ac2517';

/// **A real client.** `/maintenance/status` and `/platform-modules/*` are public.

@ProviderFor(remoteConfigClient)
const remoteConfigClientProvider = RemoteConfigClientProvider._();

/// **A real client.** `/maintenance/status` and `/platform-modules/*` are public.

final class RemoteConfigClientProvider
    extends
        $FunctionalProvider<
          RemoteConfigClient,
          RemoteConfigClient,
          RemoteConfigClient
        >
    with $Provider<RemoteConfigClient> {
  /// **A real client.** `/maintenance/status` and `/platform-modules/*` are public.
  const RemoteConfigClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'remoteConfigClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$remoteConfigClientHash();

  @$internal
  @override
  $ProviderElement<RemoteConfigClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  RemoteConfigClient create(Ref ref) {
    return remoteConfigClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(RemoteConfigClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<RemoteConfigClient>(value),
    );
  }
}

String _$remoteConfigClientHash() =>
    r'9ab8b83b1da97eb8091cae7649ca3c292edf2b2d';

/// The platform's operational state, with NFR-REL-05's last-known-good fallback.

@ProviderFor(OperationalStateController)
const operationalStateControllerProvider =
    OperationalStateControllerProvider._();

/// The platform's operational state, with NFR-REL-05's last-known-good fallback.
final class OperationalStateControllerProvider
    extends
        $AsyncNotifierProvider<OperationalStateController, OperationalState> {
  /// The platform's operational state, with NFR-REL-05's last-known-good fallback.
  const OperationalStateControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'operationalStateControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$operationalStateControllerHash();

  @$internal
  @override
  OperationalStateController create() => OperationalStateController();
}

String _$operationalStateControllerHash() =>
    r'd2db633b74376d8ac1d0d48ed2f0d030b7c0cae5';

/// The platform's operational state, with NFR-REL-05's last-known-good fallback.

abstract class _$OperationalStateController
    extends $AsyncNotifier<OperationalState> {
  FutureOr<OperationalState> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref =
        this.ref as $Ref<AsyncValue<OperationalState>, OperationalState>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<OperationalState>, OperationalState>,
              AsyncValue<OperationalState>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// Whether a risk-bearing feature may run right now (NFR-REL-05).
///
/// Reads the same state as the gate, so a feature cannot be enabled on one screen and
/// disabled on another. Defaults to **enabled** while the state is loading: a flag that
/// blinks off for one frame on every launch is worse than one that arrives a moment late.

@ProviderFor(isFeatureEnabled)
const isFeatureEnabledProvider = IsFeatureEnabledFamily._();

/// Whether a risk-bearing feature may run right now (NFR-REL-05).
///
/// Reads the same state as the gate, so a feature cannot be enabled on one screen and
/// disabled on another. Defaults to **enabled** while the state is loading: a flag that
/// blinks off for one frame on every launch is worse than one that arrives a moment late.

final class IsFeatureEnabledProvider
    extends $FunctionalProvider<bool, bool, bool>
    with $Provider<bool> {
  /// Whether a risk-bearing feature may run right now (NFR-REL-05).
  ///
  /// Reads the same state as the gate, so a feature cannot be enabled on one screen and
  /// disabled on another. Defaults to **enabled** while the state is loading: a flag that
  /// blinks off for one frame on every launch is worse than one that arrives a moment late.
  const IsFeatureEnabledProvider._({
    required IsFeatureEnabledFamily super.from,
    required FeatureFlag super.argument,
  }) : super(
         retry: null,
         name: r'isFeatureEnabledProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$isFeatureEnabledHash();

  @override
  String toString() {
    return r'isFeatureEnabledProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $ProviderElement<bool> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  bool create(Ref ref) {
    final argument = this.argument as FeatureFlag;
    return isFeatureEnabled(ref, argument);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<bool>(value),
    );
  }

  @override
  bool operator ==(Object other) {
    return other is IsFeatureEnabledProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$isFeatureEnabledHash() => r'6bddc8f9b65d36ab812dcf5f4f7c2d19e206ca26';

/// Whether a risk-bearing feature may run right now (NFR-REL-05).
///
/// Reads the same state as the gate, so a feature cannot be enabled on one screen and
/// disabled on another. Defaults to **enabled** while the state is loading: a flag that
/// blinks off for one frame on every launch is worse than one that arrives a moment late.

final class IsFeatureEnabledFamily extends $Family
    with $FunctionalFamilyOverride<bool, FeatureFlag> {
  const IsFeatureEnabledFamily._()
    : super(
        retry: null,
        name: r'isFeatureEnabledProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// Whether a risk-bearing feature may run right now (NFR-REL-05).
  ///
  /// Reads the same state as the gate, so a feature cannot be enabled on one screen and
  /// disabled on another. Defaults to **enabled** while the state is loading: a flag that
  /// blinks off for one frame on every launch is worse than one that arrives a moment late.

  IsFeatureEnabledProvider call(FeatureFlag flag) =>
      IsFeatureEnabledProvider._(argument: flag, from: this);

  @override
  String toString() => r'isFeatureEnabledProvider';
}

/// The shipped opener: reports that it could not open.
///
/// No store URL exists to open — the application ID is unfixed while access item A-13 is
/// open (`WN-006`), and a guessed listing URL would send a locked-out user to a 404 or,
/// worse, to somebody else's app. The screen's fallback copy names two other ways forward.

@ProviderFor(storeOpener)
const storeOpenerProvider = StoreOpenerProvider._();

/// The shipped opener: reports that it could not open.
///
/// No store URL exists to open — the application ID is unfixed while access item A-13 is
/// open (`WN-006`), and a guessed listing URL would send a locked-out user to a 404 or,
/// worse, to somebody else's app. The screen's fallback copy names two other ways forward.

final class StoreOpenerProvider
    extends $FunctionalProvider<StoreOpener, StoreOpener, StoreOpener>
    with $Provider<StoreOpener> {
  /// The shipped opener: reports that it could not open.
  ///
  /// No store URL exists to open — the application ID is unfixed while access item A-13 is
  /// open (`WN-006`), and a guessed listing URL would send a locked-out user to a 404 or,
  /// worse, to somebody else's app. The screen's fallback copy names two other ways forward.
  const StoreOpenerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'storeOpenerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$storeOpenerHash();

  @$internal
  @override
  $ProviderElement<StoreOpener> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  StoreOpener create(Ref ref) {
    return storeOpener(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(StoreOpener value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<StoreOpener>(value),
    );
  }
}

String _$storeOpenerHash() => r'3ecad5ed1f95ec0c7aa1c321c250dfbc625bb984';
