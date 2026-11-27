// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'resume_provider.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The vault the resume state sits in.
///
/// Its own provider, like FND-6's, so tests can substitute one and so the namespace
/// separation from AUTH-1's `auth_` keys and FND-6's `draft_` keys is visible.

@ProviderFor(onboardingProgressStorage)
const onboardingProgressStorageProvider = OnboardingProgressStorageProvider._();

/// The vault the resume state sits in.
///
/// Its own provider, like FND-6's, so tests can substitute one and so the namespace
/// separation from AUTH-1's `auth_` keys and FND-6's `draft_` keys is visible.

final class OnboardingProgressStorageProvider
    extends
        $FunctionalProvider<
          SecureKeyValueStore,
          SecureKeyValueStore,
          SecureKeyValueStore
        >
    with $Provider<SecureKeyValueStore> {
  /// The vault the resume state sits in.
  ///
  /// Its own provider, like FND-6's, so tests can substitute one and so the namespace
  /// separation from AUTH-1's `auth_` keys and FND-6's `draft_` keys is visible.
  const OnboardingProgressStorageProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'onboardingProgressStorageProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$onboardingProgressStorageHash();

  @$internal
  @override
  $ProviderElement<SecureKeyValueStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SecureKeyValueStore create(Ref ref) {
    return onboardingProgressStorage(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SecureKeyValueStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SecureKeyValueStore>(value),
    );
  }
}

String _$onboardingProgressStorageHash() =>
    r'0a34a45c6076763794115334d8d6e875c95c3820';

@ProviderFor(onboardingProgressStore)
const onboardingProgressStoreProvider = OnboardingProgressStoreProvider._();

final class OnboardingProgressStoreProvider
    extends
        $FunctionalProvider<
          OnboardingProgressStore,
          OnboardingProgressStore,
          OnboardingProgressStore
        >
    with $Provider<OnboardingProgressStore> {
  const OnboardingProgressStoreProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'onboardingProgressStoreProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$onboardingProgressStoreHash();

  @$internal
  @override
  $ProviderElement<OnboardingProgressStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  OnboardingProgressStore create(Ref ref) {
    return onboardingProgressStore(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(OnboardingProgressStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<OnboardingProgressStore>(value),
    );
  }
}

String _$onboardingProgressStoreHash() =>
    r'746ced075fa54d1990d4138870e8d0ff051e5cb0';

/// Where a returning user should land (FR-ON-RES-01, AC-F-04).
///
/// **Asks the server first, every launch** — not only when the device has no record. A
/// second device, a reinstall and a relaunch are indistinguishable from inside the app,
/// and a design that consulted the server only when local state was missing would resume
/// a *stale* device at the wrong screen while confidently believing it knew better.
///
/// The server's refusal is not an error to show. It is the expected state until `R-01`
/// closes, and the device's own record answers the question meanwhile — the user gets
/// their screen back, and [ResumePoint.source] records that it came from the device.

@ProviderFor(OnboardingResumeController)
const onboardingResumeControllerProvider =
    OnboardingResumeControllerProvider._();

/// Where a returning user should land (FR-ON-RES-01, AC-F-04).
///
/// **Asks the server first, every launch** — not only when the device has no record. A
/// second device, a reinstall and a relaunch are indistinguishable from inside the app,
/// and a design that consulted the server only when local state was missing would resume
/// a *stale* device at the wrong screen while confidently believing it knew better.
///
/// The server's refusal is not an error to show. It is the expected state until `R-01`
/// closes, and the device's own record answers the question meanwhile — the user gets
/// their screen back, and [ResumePoint.source] records that it came from the device.
final class OnboardingResumeControllerProvider
    extends $AsyncNotifierProvider<OnboardingResumeController, ResumePoint> {
  /// Where a returning user should land (FR-ON-RES-01, AC-F-04).
  ///
  /// **Asks the server first, every launch** — not only when the device has no record. A
  /// second device, a reinstall and a relaunch are indistinguishable from inside the app,
  /// and a design that consulted the server only when local state was missing would resume
  /// a *stale* device at the wrong screen while confidently believing it knew better.
  ///
  /// The server's refusal is not an error to show. It is the expected state until `R-01`
  /// closes, and the device's own record answers the question meanwhile — the user gets
  /// their screen back, and [ResumePoint.source] records that it came from the device.
  const OnboardingResumeControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'onboardingResumeControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$onboardingResumeControllerHash();

  @$internal
  @override
  OnboardingResumeController create() => OnboardingResumeController();
}

String _$onboardingResumeControllerHash() =>
    r'83905d4e99bcbf4f81d1d69b04493751bc33b184';

/// Where a returning user should land (FR-ON-RES-01, AC-F-04).
///
/// **Asks the server first, every launch** — not only when the device has no record. A
/// second device, a reinstall and a relaunch are indistinguishable from inside the app,
/// and a design that consulted the server only when local state was missing would resume
/// a *stale* device at the wrong screen while confidently believing it knew better.
///
/// The server's refusal is not an error to show. It is the expected state until `R-01`
/// closes, and the device's own record answers the question meanwhile — the user gets
/// their screen back, and [ResumePoint.source] records that it came from the device.

abstract class _$OnboardingResumeController
    extends $AsyncNotifier<ResumePoint> {
  FutureOr<ResumePoint> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<AsyncValue<ResumePoint>, ResumePoint>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<ResumePoint>, ResumePoint>,
              AsyncValue<ResumePoint>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// The invitation the user arrived with, if any (FR-ON-RES-05).

@ProviderFor(InvitationContextController)
const invitationContextControllerProvider =
    InvitationContextControllerProvider._();

/// The invitation the user arrived with, if any (FR-ON-RES-05).
final class InvitationContextControllerProvider
    extends
        $AsyncNotifierProvider<
          InvitationContextController,
          InvitationContext?
        > {
  /// The invitation the user arrived with, if any (FR-ON-RES-05).
  const InvitationContextControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'invitationContextControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$invitationContextControllerHash();

  @$internal
  @override
  InvitationContextController create() => InvitationContextController();
}

String _$invitationContextControllerHash() =>
    r'34bf7d28eded22e34e80edf48ab1dda403fe6cf2';

/// The invitation the user arrived with, if any (FR-ON-RES-05).

abstract class _$InvitationContextController
    extends $AsyncNotifier<InvitationContext?> {
  FutureOr<InvitationContext?> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref =
        this.ref as $Ref<AsyncValue<InvitationContext?>, InvitationContext?>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<InvitationContext?>, InvitationContext?>,
              AsyncValue<InvitationContext?>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// What the user was doing when deferred verification interrupted them
/// (FR-ON-RES-03).

@ProviderFor(InterruptedActionController)
const interruptedActionControllerProvider =
    InterruptedActionControllerProvider._();

/// What the user was doing when deferred verification interrupted them
/// (FR-ON-RES-03).
final class InterruptedActionControllerProvider
    extends
        $AsyncNotifierProvider<
          InterruptedActionController,
          InterruptedAction?
        > {
  /// What the user was doing when deferred verification interrupted them
  /// (FR-ON-RES-03).
  const InterruptedActionControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'interruptedActionControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$interruptedActionControllerHash();

  @$internal
  @override
  InterruptedActionController create() => InterruptedActionController();
}

String _$interruptedActionControllerHash() =>
    r'feeda72f019364ef3aa6861f83348836300cae88';

/// What the user was doing when deferred verification interrupted them
/// (FR-ON-RES-03).

abstract class _$InterruptedActionController
    extends $AsyncNotifier<InterruptedAction?> {
  FutureOr<InterruptedAction?> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref =
        this.ref as $Ref<AsyncValue<InterruptedAction?>, InterruptedAction?>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<InterruptedAction?>, InterruptedAction?>,
              AsyncValue<InterruptedAction?>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}
