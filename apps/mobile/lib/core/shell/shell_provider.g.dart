// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'shell_provider.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// How reachability is discovered. Overridden in tests; swappable for a platform plugin
/// without touching a single consumer.
///
/// **WIR-2 — two probes, in order.** DNS answers "does this device have a connection"; the
/// public `/health/ready` route answers "is the service answering". Asking only the first
/// cannot tell a user whose signal is fine that the fault is ours, and asking only the
/// second reports a service outage to everyone in a tunnel.

@ProviderFor(connectivityProbe)
const connectivityProbeProvider = ConnectivityProbeProvider._();

/// How reachability is discovered. Overridden in tests; swappable for a platform plugin
/// without touching a single consumer.
///
/// **WIR-2 — two probes, in order.** DNS answers "does this device have a connection"; the
/// public `/health/ready` route answers "is the service answering". Asking only the first
/// cannot tell a user whose signal is fine that the fault is ours, and asking only the
/// second reports a service outage to everyone in a tunnel.

final class ConnectivityProbeProvider
    extends
        $FunctionalProvider<
          ConnectivityProbe,
          ConnectivityProbe,
          ConnectivityProbe
        >
    with $Provider<ConnectivityProbe> {
  /// How reachability is discovered. Overridden in tests; swappable for a platform plugin
  /// without touching a single consumer.
  ///
  /// **WIR-2 — two probes, in order.** DNS answers "does this device have a connection"; the
  /// public `/health/ready` route answers "is the service answering". Asking only the first
  /// cannot tell a user whose signal is fine that the fault is ours, and asking only the
  /// second reports a service outage to everyone in a tunnel.
  const ConnectivityProbeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'connectivityProbeProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$connectivityProbeHash();

  @$internal
  @override
  $ProviderElement<ConnectivityProbe> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  ConnectivityProbe create(Ref ref) {
    return connectivityProbe(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ConnectivityProbe value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ConnectivityProbe>(value),
    );
  }
}

String _$connectivityProbeHash() => r'2ff84d11f14cdd7aa4e6f0d2bcc80bd4b13fa110';

/// The single connectivity monitor (NFR-OFF-01).

@ProviderFor(connectivityMonitor)
const connectivityMonitorProvider = ConnectivityMonitorProvider._();

/// The single connectivity monitor (NFR-OFF-01).

final class ConnectivityMonitorProvider
    extends
        $FunctionalProvider<
          ConnectivityMonitor,
          ConnectivityMonitor,
          ConnectivityMonitor
        >
    with $Provider<ConnectivityMonitor> {
  /// The single connectivity monitor (NFR-OFF-01).
  const ConnectivityMonitorProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'connectivityMonitorProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$connectivityMonitorHash();

  @$internal
  @override
  $ProviderElement<ConnectivityMonitor> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  ConnectivityMonitor create(Ref ref) {
    return connectivityMonitor(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ConnectivityMonitor value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ConnectivityMonitor>(value),
    );
  }
}

String _$connectivityMonitorHash() =>
    r'b7ede025b7b1608f54fb0c3aaa25c80f557bac4e';

/// Whether the app currently believes it is offline.
///
/// A separate provider from the monitor so widgets rebuild on the *status* rather than on
/// the notifier's identity — a `ChangeNotifier` watched directly rebuilds nothing.

@ProviderFor(ConnectivityStatusController)
const connectivityStatusControllerProvider =
    ConnectivityStatusControllerProvider._();

/// Whether the app currently believes it is offline.
///
/// A separate provider from the monitor so widgets rebuild on the *status* rather than on
/// the notifier's identity — a `ChangeNotifier` watched directly rebuilds nothing.
final class ConnectivityStatusControllerProvider
    extends
        $NotifierProvider<ConnectivityStatusController, ConnectivityStatus> {
  /// Whether the app currently believes it is offline.
  ///
  /// A separate provider from the monitor so widgets rebuild on the *status* rather than on
  /// the notifier's identity — a `ChangeNotifier` watched directly rebuilds nothing.
  const ConnectivityStatusControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'connectivityStatusControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$connectivityStatusControllerHash();

  @$internal
  @override
  ConnectivityStatusController create() => ConnectivityStatusController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ConnectivityStatus value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ConnectivityStatus>(value),
    );
  }
}

String _$connectivityStatusControllerHash() =>
    r'6a22b79f9f21d498bab56bb0804191cdb2cc0aeb';

/// Whether the app currently believes it is offline.
///
/// A separate provider from the monitor so widgets rebuild on the *status* rather than on
/// the notifier's identity — a `ChangeNotifier` watched directly rebuilds nothing.

abstract class _$ConnectivityStatusController
    extends $Notifier<ConnectivityStatus> {
  ConnectivityStatus build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<ConnectivityStatus, ConnectivityStatus>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<ConnectivityStatus, ConnectivityStatus>,
              ConnectivityStatus,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// Where preserved form input lives (NFR-OFF-03).
///
/// Keychain/Keystore-backed rather than shared preferences: a draft of an onboarding form
/// holds the user's name and email, and by ONB-7 their identity answers. See [DraftStore].

@ProviderFor(draftStore)
const draftStoreProvider = DraftStoreProvider._();

/// Where preserved form input lives (NFR-OFF-03).
///
/// Keychain/Keystore-backed rather than shared preferences: a draft of an onboarding form
/// holds the user's name and email, and by ONB-7 their identity answers. See [DraftStore].

final class DraftStoreProvider
    extends $FunctionalProvider<DraftStore, DraftStore, DraftStore>
    with $Provider<DraftStore> {
  /// Where preserved form input lives (NFR-OFF-03).
  ///
  /// Keychain/Keystore-backed rather than shared preferences: a draft of an onboarding form
  /// holds the user's name and email, and by ONB-7 their identity answers. See [DraftStore].
  const DraftStoreProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'draftStoreProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$draftStoreHash();

  @$internal
  @override
  $ProviderElement<DraftStore> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DraftStore create(Ref ref) {
    return draftStore(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DraftStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DraftStore>(value),
    );
  }
}

String _$draftStoreHash() => r'84ae8f5f639a19876a2c42a48ea9fc66e016aa8d';

/// The vault the drafts sit in. Its own provider so tests can substitute one, and so the
/// namespace separation from AUTH-1's token store is visible rather than implied.

@ProviderFor(draftSecureStorage)
const draftSecureStorageProvider = DraftSecureStorageProvider._();

/// The vault the drafts sit in. Its own provider so tests can substitute one, and so the
/// namespace separation from AUTH-1's token store is visible rather than implied.

final class DraftSecureStorageProvider
    extends
        $FunctionalProvider<
          SecureKeyValueStore,
          SecureKeyValueStore,
          SecureKeyValueStore
        >
    with $Provider<SecureKeyValueStore> {
  /// The vault the drafts sit in. Its own provider so tests can substitute one, and so the
  /// namespace separation from AUTH-1's token store is visible rather than implied.
  const DraftSecureStorageProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'draftSecureStorageProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$draftSecureStorageHash();

  @$internal
  @override
  $ProviderElement<SecureKeyValueStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SecureKeyValueStore create(Ref ref) {
    return draftSecureStorage(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SecureKeyValueStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SecureKeyValueStore>(value),
    );
  }
}

String _$draftSecureStorageHash() =>
    r'b636f8c081b2834a557618bfb10f33104a65ca3f';

/// Timeouts, backoff and the idempotency allow-list (NFR-OFF-07).

@ProviderFor(networkPolicy)
const networkPolicyProvider = NetworkPolicyProvider._();

/// Timeouts, backoff and the idempotency allow-list (NFR-OFF-07).

final class NetworkPolicyProvider
    extends $FunctionalProvider<NetworkPolicy, NetworkPolicy, NetworkPolicy>
    with $Provider<NetworkPolicy> {
  /// Timeouts, backoff and the idempotency allow-list (NFR-OFF-07).
  const NetworkPolicyProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'networkPolicyProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$networkPolicyHash();

  @$internal
  @override
  $ProviderElement<NetworkPolicy> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  NetworkPolicy create(Ref ref) {
    return networkPolicy(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(NetworkPolicy value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<NetworkPolicy>(value),
    );
  }
}

String _$networkPolicyHash() => r'496eb5993ac467a32ed63efe6a20821bb72bfdd7';

/// Whether the shell should refuse to start a step that needs a connection (NFR-OFF-06).

@ProviderFor(requiresConnection)
const requiresConnectionProvider = RequiresConnectionProvider._();

/// Whether the shell should refuse to start a step that needs a connection (NFR-OFF-06).

final class RequiresConnectionProvider
    extends $FunctionalProvider<bool, bool, bool>
    with $Provider<bool> {
  /// Whether the shell should refuse to start a step that needs a connection (NFR-OFF-06).
  const RequiresConnectionProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'requiresConnectionProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$requiresConnectionHash();

  @$internal
  @override
  $ProviderElement<bool> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  bool create(Ref ref) {
    return requiresConnection(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<bool>(value),
    );
  }
}

String _$requiresConnectionHash() =>
    r'555998626ae3859e7ba02a511e93e93075135207';
