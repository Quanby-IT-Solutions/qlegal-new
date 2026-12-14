// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'settings_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The profile transport (WIR-11). Reachable because of BEN-1.

@ProviderFor(profileClient)
final profileClientProvider = ProfileClientProvider._();

/// The profile transport (WIR-11). Reachable because of BEN-1.

final class ProfileClientProvider
    extends $FunctionalProvider<ProfileClient, ProfileClient, ProfileClient>
    with $Provider<ProfileClient> {
  /// The profile transport (WIR-11). Reachable because of BEN-1.
  ProfileClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'profileClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$profileClientHash();

  @$internal
  @override
  $ProviderElement<ProfileClient> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  ProfileClient create(Ref ref) {
    return profileClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ProfileClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ProfileClient>(value),
    );
  }
}

String _$profileClientHash() => r'13f3cd561b53d867d2cbb010a0f4f9e9dd3bec5b';

/// Who the signed-in user is, for display.
///
/// **Its own provider, separate from the session.** A profile that cannot be fetched is a
/// card with a neutral heading; a session that cannot be read is signed out. Conflating them
/// would sign a user out because a display name failed to load.

@ProviderFor(currentProfile)
final currentProfileProvider = CurrentProfileProvider._();

/// Who the signed-in user is, for display.
///
/// **Its own provider, separate from the session.** A profile that cannot be fetched is a
/// card with a neutral heading; a session that cannot be read is signed out. Conflating them
/// would sign a user out because a display name failed to load.

final class CurrentProfileProvider
    extends
        $FunctionalProvider<
          AsyncValue<UserProfile?>,
          UserProfile?,
          FutureOr<UserProfile?>
        >
    with $FutureModifier<UserProfile?>, $FutureProvider<UserProfile?> {
  /// Who the signed-in user is, for display.
  ///
  /// **Its own provider, separate from the session.** A profile that cannot be fetched is a
  /// card with a neutral heading; a session that cannot be read is signed out. Conflating them
  /// would sign a user out because a display name failed to load.
  CurrentProfileProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'currentProfileProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$currentProfileHash();

  @$internal
  @override
  $FutureProviderElement<UserProfile?> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<UserProfile?> create(Ref ref) {
    return currentProfile(ref);
  }
}

String _$currentProfileHash() => r'e005ea3c95e4fb9298ba9e6ea0887ad61cb3b6a9';

/// The notification preferences NOT-1 owns, as a settings-editable value (FR-SET-03).

@ProviderFor(NotificationPreferencesController)
final notificationPreferencesControllerProvider =
    NotificationPreferencesControllerProvider._();

/// The notification preferences NOT-1 owns, as a settings-editable value (FR-SET-03).
final class NotificationPreferencesControllerProvider
    extends
        $AsyncNotifierProvider<
          NotificationPreferencesController,
          NotificationPreferences
        > {
  /// The notification preferences NOT-1 owns, as a settings-editable value (FR-SET-03).
  NotificationPreferencesControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'notificationPreferencesControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() =>
      _$notificationPreferencesControllerHash();

  @$internal
  @override
  NotificationPreferencesController create() =>
      NotificationPreferencesController();
}

String _$notificationPreferencesControllerHash() =>
    r'1a8691dc1d2cd24664d48160354c675eb6d61eb4';

/// The notification preferences NOT-1 owns, as a settings-editable value (FR-SET-03).

abstract class _$NotificationPreferencesController
    extends $AsyncNotifier<NotificationPreferences> {
  FutureOr<NotificationPreferences> build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref =
        this.ref
            as $Ref<
              AsyncValue<NotificationPreferences>,
              NotificationPreferences
            >;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<
                AsyncValue<NotificationPreferences>,
                NotificationPreferences
              >,
              AsyncValue<NotificationPreferences>,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
