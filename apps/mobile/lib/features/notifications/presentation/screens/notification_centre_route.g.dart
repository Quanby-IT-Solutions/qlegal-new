// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'notification_centre_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The vault the notification drawer sits in (SEC-05).
///
/// Its own provider, on the `documents_`/`onboarding_` precedent, so tests can substitute
/// an in-memory vault and so the namespace separation from AUTH-1's `auth_` keys stays
/// visible (D-02).

@ProviderFor(notificationStorage)
const notificationStorageProvider = NotificationStorageProvider._();

/// The vault the notification drawer sits in (SEC-05).
///
/// Its own provider, on the `documents_`/`onboarding_` precedent, so tests can substitute
/// an in-memory vault and so the namespace separation from AUTH-1's `auth_` keys stays
/// visible (D-02).

final class NotificationStorageProvider
    extends
        $FunctionalProvider<
          SecureKeyValueStore,
          SecureKeyValueStore,
          SecureKeyValueStore
        >
    with $Provider<SecureKeyValueStore> {
  /// The vault the notification drawer sits in (SEC-05).
  ///
  /// Its own provider, on the `documents_`/`onboarding_` precedent, so tests can substitute
  /// an in-memory vault and so the namespace separation from AUTH-1's `auth_` keys stays
  /// visible (D-02).
  const NotificationStorageProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notificationStorageProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notificationStorageHash();

  @$internal
  @override
  $ProviderElement<SecureKeyValueStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SecureKeyValueStore create(Ref ref) {
    return notificationStorage(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SecureKeyValueStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SecureKeyValueStore>(value),
    );
  }
}

String _$notificationStorageHash() =>
    r'e47877c68a2e859d03bdbacc8c5d59de9c793d11';

@ProviderFor(notificationStore)
const notificationStoreProvider = NotificationStoreProvider._();

final class NotificationStoreProvider
    extends
        $FunctionalProvider<
          NotificationStore,
          NotificationStore,
          NotificationStore
        >
    with $Provider<NotificationStore> {
  const NotificationStoreProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notificationStoreProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notificationStoreHash();

  @$internal
  @override
  $ProviderElement<NotificationStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  NotificationStore create(Ref ref) {
    return notificationStore(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(NotificationStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<NotificationStore>(value),
    );
  }
}

String _$notificationStoreHash() => r'd2e33686e6d9ce9c9f6a269c418745e1bbc1172c';

/// The push transport (INT-08). Refuses, until `FCM_*`/`APNS_*` exist — see R-24.

@ProviderFor(pushRegistrar)
const pushRegistrarProvider = PushRegistrarProvider._();

/// The push transport (INT-08). Refuses, until `FCM_*`/`APNS_*` exist — see R-24.

final class PushRegistrarProvider
    extends $FunctionalProvider<PushRegistrar, PushRegistrar, PushRegistrar>
    with $Provider<PushRegistrar> {
  /// The push transport (INT-08). Refuses, until `FCM_*`/`APNS_*` exist — see R-24.
  const PushRegistrarProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'pushRegistrarProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$pushRegistrarHash();

  @$internal
  @override
  $ProviderElement<PushRegistrar> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  PushRegistrar create(Ref ref) {
    return pushRegistrar(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(PushRegistrar value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<PushRegistrar>(value),
    );
  }
}

String _$pushRegistrarHash() => r'2be90a3f6a8c395d8fcebe4fc65df2eed9c587b6';

/// The OS permission seam (SEC-10).

@ProviderFor(notificationPermission)
const notificationPermissionProvider = NotificationPermissionProvider._();

/// The OS permission seam (SEC-10).

final class NotificationPermissionProvider
    extends
        $FunctionalProvider<
          NotificationPermission,
          NotificationPermission,
          NotificationPermission
        >
    with $Provider<NotificationPermission> {
  /// The OS permission seam (SEC-10).
  const NotificationPermissionProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notificationPermissionProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notificationPermissionHash();

  @$internal
  @override
  $ProviderElement<NotificationPermission> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  NotificationPermission create(Ref ref) {
    return notificationPermission(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(NotificationPermission value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<NotificationPermission>(value),
    );
  }
}

String _$notificationPermissionHash() =>
    r'467a1696b623c78d93c2a9ab2ca7b5bfd4ef0327';

@ProviderFor(pushGateway)
const pushGatewayProvider = PushGatewayProvider._();

final class PushGatewayProvider
    extends $FunctionalProvider<PushGateway, PushGateway, PushGateway>
    with $Provider<PushGateway> {
  const PushGatewayProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'pushGatewayProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$pushGatewayHash();

  @$internal
  @override
  $ProviderElement<PushGateway> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  PushGateway create(Ref ref) {
    return pushGateway(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(PushGateway value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<PushGateway>(value),
    );
  }
}

String _$pushGatewayHash() => r'f154f38d7c006c5b7ce00c7ab861e52d2d11c9bc';

/// The deep link a terminated-state launch arrived with (FR-NOT-03).
///
/// `keepAlive` and app-wide: the tap happens before any screen exists, so the holder must
/// outlive every screen that could claim it.

@ProviderFor(pendingDeepLink)
const pendingDeepLinkProvider = PendingDeepLinkProvider._();

/// The deep link a terminated-state launch arrived with (FR-NOT-03).
///
/// `keepAlive` and app-wide: the tap happens before any screen exists, so the holder must
/// outlive every screen that could claim it.

final class PendingDeepLinkProvider
    extends
        $FunctionalProvider<PendingDeepLink, PendingDeepLink, PendingDeepLink>
    with $Provider<PendingDeepLink> {
  /// The deep link a terminated-state launch arrived with (FR-NOT-03).
  ///
  /// `keepAlive` and app-wide: the tap happens before any screen exists, so the holder must
  /// outlive every screen that could claim it.
  const PendingDeepLinkProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'pendingDeepLinkProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$pendingDeepLinkHash();

  @$internal
  @override
  $ProviderElement<PendingDeepLink> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  PendingDeepLink create(Ref ref) {
    return pendingDeepLink(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(PendingDeepLink value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<PendingDeepLink>(value),
    );
  }
}

String _$pendingDeepLinkHash() => r'0301af6546790cd51f1507c86ead49526ce9869c';

/// Registers the device and retires the registration on sign-out (FR-NOT-01).
///
/// **De-registration is a purge step, not a courtesy.** Signing out on a shared handset
/// while the device still holds a live push token means the next person receives the last
/// person's "Your notarized document is ready". `SignOutPurge` runs every step even when
/// one throws, so a registrar that cannot reach the server still leaves the local token
/// deleted rather than aborting the purge — see `SignOutPurge.run`.

@ProviderFor(PushRegistration)
const pushRegistrationProvider = PushRegistrationProvider._();

/// Registers the device and retires the registration on sign-out (FR-NOT-01).
///
/// **De-registration is a purge step, not a courtesy.** Signing out on a shared handset
/// while the device still holds a live push token means the next person receives the last
/// person's "Your notarized document is ready". `SignOutPurge` runs every step even when
/// one throws, so a registrar that cannot reach the server still leaves the local token
/// deleted rather than aborting the purge — see `SignOutPurge.run`.
final class PushRegistrationProvider
    extends $AsyncNotifierProvider<PushRegistration, String?> {
  /// Registers the device and retires the registration on sign-out (FR-NOT-01).
  ///
  /// **De-registration is a purge step, not a courtesy.** Signing out on a shared handset
  /// while the device still holds a live push token means the next person receives the last
  /// person's "Your notarized document is ready". `SignOutPurge` runs every step even when
  /// one throws, so a registrar that cannot reach the server still leaves the local token
  /// deleted rather than aborting the purge — see `SignOutPurge.run`.
  const PushRegistrationProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'pushRegistrationProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$pushRegistrationHash();

  @$internal
  @override
  PushRegistration create() => PushRegistration();
}

String _$pushRegistrationHash() => r'79455e27b2753e92f59fa084e081900084b742a6';

/// Registers the device and retires the registration on sign-out (FR-NOT-01).
///
/// **De-registration is a purge step, not a courtesy.** Signing out on a shared handset
/// while the device still holds a live push token means the next person receives the last
/// person's "Your notarized document is ready". `SignOutPurge` runs every step even when
/// one throws, so a registrar that cannot reach the server still leaves the local token
/// deleted rather than aborting the purge — see `SignOutPurge.run`.

abstract class _$PushRegistration extends $AsyncNotifier<String?> {
  FutureOr<String?> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<AsyncValue<String?>, String?>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<String?>, String?>,
              AsyncValue<String?>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// The notification centre's contents (FR-NOT-04).

@ProviderFor(NotificationCentre)
const notificationCentreProvider = NotificationCentreProvider._();

/// The notification centre's contents (FR-NOT-04).
final class NotificationCentreProvider
    extends $AsyncNotifierProvider<NotificationCentre, NotificationInbox> {
  /// The notification centre's contents (FR-NOT-04).
  const NotificationCentreProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notificationCentreProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notificationCentreHash();

  @$internal
  @override
  NotificationCentre create() => NotificationCentre();
}

String _$notificationCentreHash() =>
    r'f49a8a9f54adbbf5cc99d95821bb18be07e36abc';

/// The notification centre's contents (FR-NOT-04).

abstract class _$NotificationCentre extends $AsyncNotifier<NotificationInbox> {
  FutureOr<NotificationInbox> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref =
        this.ref as $Ref<AsyncValue<NotificationInbox>, NotificationInbox>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<NotificationInbox>, NotificationInbox>,
              AsyncValue<NotificationInbox>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// Whether the pre-prompt may be shown, and what happens to the answer (FR-NOT-02).

@ProviderFor(NotificationPrePromptState)
const notificationPrePromptStateProvider =
    NotificationPrePromptStateProvider._();

/// Whether the pre-prompt may be shown, and what happens to the answer (FR-NOT-02).
final class NotificationPrePromptStateProvider
    extends
        $AsyncNotifierProvider<
          NotificationPrePromptState,
          NotificationPermissionPolicy
        > {
  /// Whether the pre-prompt may be shown, and what happens to the answer (FR-NOT-02).
  const NotificationPrePromptStateProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notificationPrePromptStateProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notificationPrePromptStateHash();

  @$internal
  @override
  NotificationPrePromptState create() => NotificationPrePromptState();
}

String _$notificationPrePromptStateHash() =>
    r'99dde292feb59fbea32e99a16d406f001212cc73';

/// Whether the pre-prompt may be shown, and what happens to the answer (FR-NOT-02).

abstract class _$NotificationPrePromptState
    extends $AsyncNotifier<NotificationPermissionPolicy> {
  FutureOr<NotificationPermissionPolicy> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref =
        this.ref
            as $Ref<
              AsyncValue<NotificationPermissionPolicy>,
              NotificationPermissionPolicy
            >;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<
                AsyncValue<NotificationPermissionPolicy>,
                NotificationPermissionPolicy
              >,
              AsyncValue<NotificationPermissionPolicy>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}
