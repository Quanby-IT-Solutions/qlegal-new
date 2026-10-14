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
    r'fda45859ca63b08246232c5e0e438ee5d6cbab3e';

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

/// Where the push token comes from (INT-08).
///
/// BEN-2 delivered the association; the token itself still needs INT-08's plugin and
/// credentials, so this half refuses and `register()` therefore still fails. Its own
/// provider so the registration lifecycle can be tested against a source that produces and
/// rotates tokens (NTF-2), and so the day credentials land only this line changes
/// (`docs/integrations/ntf-1-push-determination.md`).

@ProviderFor(pushTokenSource)
const pushTokenSourceProvider = PushTokenSourceProvider._();

/// Where the push token comes from (INT-08).
///
/// BEN-2 delivered the association; the token itself still needs INT-08's plugin and
/// credentials, so this half refuses and `register()` therefore still fails. Its own
/// provider so the registration lifecycle can be tested against a source that produces and
/// rotates tokens (NTF-2), and so the day credentials land only this line changes
/// (`docs/integrations/ntf-1-push-determination.md`).

final class PushTokenSourceProvider
    extends
        $FunctionalProvider<PushTokenSource, PushTokenSource, PushTokenSource>
    with $Provider<PushTokenSource> {
  /// Where the push token comes from (INT-08).
  ///
  /// BEN-2 delivered the association; the token itself still needs INT-08's plugin and
  /// credentials, so this half refuses and `register()` therefore still fails. Its own
  /// provider so the registration lifecycle can be tested against a source that produces and
  /// rotates tokens (NTF-2), and so the day credentials land only this line changes
  /// (`docs/integrations/ntf-1-push-determination.md`).
  const PushTokenSourceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'pushTokenSourceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$pushTokenSourceHash();

  @$internal
  @override
  $ProviderElement<PushTokenSource> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  PushTokenSource create(Ref ref) {
    return pushTokenSource(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(PushTokenSource value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<PushTokenSource>(value),
    );
  }
}

String _$pushTokenSourceHash() => r'c3d247d75741f81e5a0aa24ad7d40ec69f6870d5';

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

String _$pushRegistrarHash() => r'da6cef3438d3db82b7c226362865b54556c1559c';

/// The OS permission seam (SEC-10) — **real since `WN-141`**.
///
/// The refusing implementation stays in the tree and stays tested: it is what a build with
/// no plugin must do, and `WN-026` is the reason that case has a name. What changed is that
/// this build has one.
///
/// Backed by preferences rather than the Keychain: "have we shown the OS prompt" is not a
/// secret, and putting it behind the vault would make a notification question wait on a
/// biometric one.

@ProviderFor(notificationPermission)
const notificationPermissionProvider = NotificationPermissionProvider._();

/// The OS permission seam (SEC-10) — **real since `WN-141`**.
///
/// The refusing implementation stays in the tree and stays tested: it is what a build with
/// no plugin must do, and `WN-026` is the reason that case has a name. What changed is that
/// this build has one.
///
/// Backed by preferences rather than the Keychain: "have we shown the OS prompt" is not a
/// secret, and putting it behind the vault would make a notification question wait on a
/// biometric one.

final class NotificationPermissionProvider
    extends
        $FunctionalProvider<
          NotificationPermission,
          NotificationPermission,
          NotificationPermission
        >
    with $Provider<NotificationPermission> {
  /// The OS permission seam (SEC-10) — **real since `WN-141`**.
  ///
  /// The refusing implementation stays in the tree and stays tested: it is what a build with
  /// no plugin must do, and `WN-026` is the reason that case has a name. What changed is that
  /// this build has one.
  ///
  /// Backed by preferences rather than the Keychain: "have we shown the OS prompt" is not a
  /// secret, and putting it behind the vault would make a notification question wait on a
  /// biometric one.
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
    r'4af187aa4bd3fb80c962a73f49ab3df851bb1617';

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

/// Raises the OS notification (NOT-1, `WN-149`).

@ProviderFor(notificationPresenter)
const notificationPresenterProvider = NotificationPresenterProvider._();

/// Raises the OS notification (NOT-1, `WN-149`).

final class NotificationPresenterProvider
    extends
        $FunctionalProvider<
          NotificationPresenter,
          NotificationPresenter,
          NotificationPresenter
        >
    with $Provider<NotificationPresenter> {
  /// Raises the OS notification (NOT-1, `WN-149`).
  const NotificationPresenterProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notificationPresenterProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notificationPresenterHash();

  @$internal
  @override
  $ProviderElement<NotificationPresenter> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  NotificationPresenter create(Ref ref) {
    return notificationPresenter(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(NotificationPresenter value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<NotificationPresenter>(value),
    );
  }
}

String _$notificationPresenterHash() =>
    r'7f81a3af13077c4f58d5f4d2305f9de5658509cc';

/// **The join `PushGateway` never had** (`WN-149`).
///
/// The gateway could rule on a message and nothing acted on the ruling — it has had no
/// caller since it was written. This pairs the decision with the display, so a suppressed
/// notification is suppressed in one place rather than in each caller's discretion.
/// Tells the user a message arrived, wherever they are (`WN-150`).
///
/// Started and stopped by the session, in `main.dart`: a channel opened before sign-in has
/// no token to open with, and one left open after sign-out keeps telling a signed-out
/// device things.

@ProviderFor(messageAlerts)
const messageAlertsProvider = MessageAlertsProvider._();

/// **The join `PushGateway` never had** (`WN-149`).
///
/// The gateway could rule on a message and nothing acted on the ruling — it has had no
/// caller since it was written. This pairs the decision with the display, so a suppressed
/// notification is suppressed in one place rather than in each caller's discretion.
/// Tells the user a message arrived, wherever they are (`WN-150`).
///
/// Started and stopped by the session, in `main.dart`: a channel opened before sign-in has
/// no token to open with, and one left open after sign-out keeps telling a signed-out
/// device things.

final class MessageAlertsProvider
    extends $FunctionalProvider<MessageAlerts, MessageAlerts, MessageAlerts>
    with $Provider<MessageAlerts> {
  /// **The join `PushGateway` never had** (`WN-149`).
  ///
  /// The gateway could rule on a message and nothing acted on the ruling — it has had no
  /// caller since it was written. This pairs the decision with the display, so a suppressed
  /// notification is suppressed in one place rather than in each caller's discretion.
  /// Tells the user a message arrived, wherever they are (`WN-150`).
  ///
  /// Started and stopped by the session, in `main.dart`: a channel opened before sign-in has
  /// no token to open with, and one left open after sign-out keeps telling a signed-out
  /// device things.
  const MessageAlertsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'messageAlertsProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$messageAlertsHash();

  @$internal
  @override
  $ProviderElement<MessageAlerts> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  MessageAlerts create(Ref ref) {
    return messageAlerts(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(MessageAlerts value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<MessageAlerts>(value),
    );
  }
}

String _$messageAlertsHash() => r'6b7f48255b35c0febf3b6b1f19c6520128e20b47';

@ProviderFor(pushDelivery)
const pushDeliveryProvider = PushDeliveryProvider._();

final class PushDeliveryProvider
    extends $FunctionalProvider<PushDelivery, PushDelivery, PushDelivery>
    with $Provider<PushDelivery> {
  const PushDeliveryProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'pushDeliveryProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$pushDeliveryHash();

  @$internal
  @override
  $ProviderElement<PushDelivery> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  PushDelivery create(Ref ref) {
    return pushDelivery(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(PushDelivery value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<PushDelivery>(value),
    );
  }
}

String _$pushDeliveryHash() => r'025a04d6f674df5fe1578ed00fc64f2c7f680318';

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

/// Turns a tapped notification into a pending destination (FR-NOT-03, `AC-F-05`).
///
/// **The writer `PendingDeepLink` never had.** The holder, its one-shot `take`, and the
/// router's own gating were all built; nothing put anything in. This listens for taps the
/// OS delivers while the app is running, and asks once for the tap that launched it from
/// terminated.
///
/// It only *parks* the destination. Claiming it is the router's, because only the redirect
/// knows whether the target's gate is satisfied yet — a link into a session route tapped
/// while signed out has to wait for sign-in rather than be spent on a bounce to the login
/// screen.

@ProviderFor(NotificationTapRouter)
const notificationTapRouterProvider = NotificationTapRouterProvider._();

/// Turns a tapped notification into a pending destination (FR-NOT-03, `AC-F-05`).
///
/// **The writer `PendingDeepLink` never had.** The holder, its one-shot `take`, and the
/// router's own gating were all built; nothing put anything in. This listens for taps the
/// OS delivers while the app is running, and asks once for the tap that launched it from
/// terminated.
///
/// It only *parks* the destination. Claiming it is the router's, because only the redirect
/// knows whether the target's gate is satisfied yet — a link into a session route tapped
/// while signed out has to wait for sign-in rather than be spent on a bounce to the login
/// screen.
final class NotificationTapRouterProvider
    extends $AsyncNotifierProvider<NotificationTapRouter, void> {
  /// Turns a tapped notification into a pending destination (FR-NOT-03, `AC-F-05`).
  ///
  /// **The writer `PendingDeepLink` never had.** The holder, its one-shot `take`, and the
  /// router's own gating were all built; nothing put anything in. This listens for taps the
  /// OS delivers while the app is running, and asks once for the tap that launched it from
  /// terminated.
  ///
  /// It only *parks* the destination. Claiming it is the router's, because only the redirect
  /// knows whether the target's gate is satisfied yet — a link into a session route tapped
  /// while signed out has to wait for sign-in rather than be spent on a bounce to the login
  /// screen.
  const NotificationTapRouterProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notificationTapRouterProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notificationTapRouterHash();

  @$internal
  @override
  NotificationTapRouter create() => NotificationTapRouter();
}

String _$notificationTapRouterHash() =>
    r'059d875a0e927b58cec1192978bbe257fda2b358';

/// Turns a tapped notification into a pending destination (FR-NOT-03, `AC-F-05`).
///
/// **The writer `PendingDeepLink` never had.** The holder, its one-shot `take`, and the
/// router's own gating were all built; nothing put anything in. This listens for taps the
/// OS delivers while the app is running, and asks once for the tap that launched it from
/// terminated.
///
/// It only *parks* the destination. Claiming it is the router's, because only the redirect
/// knows whether the target's gate is satisfied yet — a link into a session route tapped
/// while signed out has to wait for sign-in rather than be spent on a bounce to the login
/// screen.

abstract class _$NotificationTapRouter extends $AsyncNotifier<void> {
  FutureOr<void> build();
  @$mustCallSuper
  @override
  void runBuild() {
    build();
    final ref = this.ref as $Ref<AsyncValue<void>, void>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<void>, void>,
              AsyncValue<void>,
              Object?,
              Object?
            >;
    element.handleValue(ref, null);
  }
}

/// Bumped whenever a destination is parked, so the router re-runs its redirect.
///
/// The tap arrives from the OS, outside any navigation, so nothing would otherwise ask
/// the redirect to look again.

@ProviderFor(notificationTapSignal)
const notificationTapSignalProvider = NotificationTapSignalProvider._();

/// Bumped whenever a destination is parked, so the router re-runs its redirect.
///
/// The tap arrives from the OS, outside any navigation, so nothing would otherwise ask
/// the redirect to look again.

final class NotificationTapSignalProvider
    extends
        $FunctionalProvider<
          ValueNotifier<int>,
          ValueNotifier<int>,
          ValueNotifier<int>
        >
    with $Provider<ValueNotifier<int>> {
  /// Bumped whenever a destination is parked, so the router re-runs its redirect.
  ///
  /// The tap arrives from the OS, outside any navigation, so nothing would otherwise ask
  /// the redirect to look again.
  const NotificationTapSignalProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notificationTapSignalProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$notificationTapSignalHash();

  @$internal
  @override
  $ProviderElement<ValueNotifier<int>> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  ValueNotifier<int> create(Ref ref) {
    return notificationTapSignal(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ValueNotifier<int> value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ValueNotifier<int>>(value),
    );
  }
}

String _$notificationTapSignalHash() =>
    r'71adbf8e7b193340c798b99476236000e3ca7602';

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

String _$pushRegistrationHash() => r'8c0aab66a476024c1b0894d8f167b2a6c9e4ef77';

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
    r'891636cec39aa62bb1e1c001d6083c33e024d8b5';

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

/// Registers the device each time a session begins (NTF-2, FR-NOT-01).
///
/// The sign-in half of the token lifecycle; the sign-out half is `SignOutPurge`. Fires
/// immediately as well, because a cold start that restores a session is a session start.
/// Watched by `App`, on the [sessionGainedRefresh] precedent: a provider nobody listens to
/// is paused, and a paused provider's `ref.listen` hears nothing.

@ProviderFor(pushRegistrationFollowsSession)
const pushRegistrationFollowsSessionProvider =
    PushRegistrationFollowsSessionProvider._();

/// Registers the device each time a session begins (NTF-2, FR-NOT-01).
///
/// The sign-in half of the token lifecycle; the sign-out half is `SignOutPurge`. Fires
/// immediately as well, because a cold start that restores a session is a session start.
/// Watched by `App`, on the [sessionGainedRefresh] precedent: a provider nobody listens to
/// is paused, and a paused provider's `ref.listen` hears nothing.

final class PushRegistrationFollowsSessionProvider
    extends $FunctionalProvider<void, void, void>
    with $Provider<void> {
  /// Registers the device each time a session begins (NTF-2, FR-NOT-01).
  ///
  /// The sign-in half of the token lifecycle; the sign-out half is `SignOutPurge`. Fires
  /// immediately as well, because a cold start that restores a session is a session start.
  /// Watched by `App`, on the [sessionGainedRefresh] precedent: a provider nobody listens to
  /// is paused, and a paused provider's `ref.listen` hears nothing.
  const PushRegistrationFollowsSessionProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'pushRegistrationFollowsSessionProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$pushRegistrationFollowsSessionHash();

  @$internal
  @override
  $ProviderElement<void> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  void create(Ref ref) {
    return pushRegistrationFollowsSession(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(void value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<void>(value),
    );
  }
}

String _$pushRegistrationFollowsSessionHash() =>
    r'275ec15353cda446dcea5c4271de82cd789fd241';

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
    r'6568ecb5309f73c9bc578cd6871fe58644e04fc0';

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
