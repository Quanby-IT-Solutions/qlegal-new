// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'settings_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The profile transport (WIR-11). Reachable because of BEN-1.

@ProviderFor(profileClient)
const profileClientProvider = ProfileClientProvider._();

/// The profile transport (WIR-11). Reachable because of BEN-1.

final class ProfileClientProvider
    extends $FunctionalProvider<ProfileClient, ProfileClient, ProfileClient>
    with $Provider<ProfileClient> {
  /// The profile transport (WIR-11). Reachable because of BEN-1.
  const ProfileClientProvider._()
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
const currentProfileProvider = CurrentProfileProvider._();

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
  const CurrentProfileProvider._()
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

String _$currentProfileHash() => r'681f670cb9bd61eb57ca2bfa4bb5ed02b4024648';

/// The data-subject-rights transport (BEN-3). Reachable because of BEN-1.

@ProviderFor(dataRightsClient)
const dataRightsClientProvider = DataRightsClientProvider._();

/// The data-subject-rights transport (BEN-3). Reachable because of BEN-1.

final class DataRightsClientProvider
    extends
        $FunctionalProvider<
          DataRightsClient,
          DataRightsClient,
          DataRightsClient
        >
    with $Provider<DataRightsClient> {
  /// The data-subject-rights transport (BEN-3). Reachable because of BEN-1.
  const DataRightsClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'dataRightsClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$dataRightsClientHash();

  @$internal
  @override
  $ProviderElement<DataRightsClient> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DataRightsClient create(Ref ref) {
    return dataRightsClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DataRightsClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DataRightsClient>(value),
    );
  }
}

String _$dataRightsClientHash() => r'1c003f75b10485facb63445e97f7748d61ca2eef';

/// The consents on file (BEN-3, SEC-08, FR-SET-04).
///
/// **Errors are not swallowed into an empty list.** "You have agreed to nothing" is false,
/// and is exactly the reassuring lie a privacy screen must not tell — so a failed fetch
/// stays a failure the screen can report.

@ProviderFor(consentRecords)
const consentRecordsProvider = ConsentRecordsProvider._();

/// The consents on file (BEN-3, SEC-08, FR-SET-04).
///
/// **Errors are not swallowed into an empty list.** "You have agreed to nothing" is false,
/// and is exactly the reassuring lie a privacy screen must not tell — so a failed fetch
/// stays a failure the screen can report.

final class ConsentRecordsProvider
    extends
        $FunctionalProvider<
          AsyncValue<List<ConsentRecordSummary>>,
          List<ConsentRecordSummary>,
          FutureOr<List<ConsentRecordSummary>>
        >
    with
        $FutureModifier<List<ConsentRecordSummary>>,
        $FutureProvider<List<ConsentRecordSummary>> {
  /// The consents on file (BEN-3, SEC-08, FR-SET-04).
  ///
  /// **Errors are not swallowed into an empty list.** "You have agreed to nothing" is false,
  /// and is exactly the reassuring lie a privacy screen must not tell — so a failed fetch
  /// stays a failure the screen can report.
  const ConsentRecordsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'consentRecordsProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$consentRecordsHash();

  @$internal
  @override
  $FutureProviderElement<List<ConsentRecordSummary>> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<List<ConsentRecordSummary>> create(Ref ref) {
    return consentRecords(ref);
  }
}

String _$consentRecordsHash() => r'71076845ce2f18c8be9e71a4f3bfc3a6a6f8ae3d';

/// The notification preferences NOT-1 owns, as a settings-editable value (FR-SET-03).

@ProviderFor(NotificationPreferencesController)
const notificationPreferencesControllerProvider =
    NotificationPreferencesControllerProvider._();

/// The notification preferences NOT-1 owns, as a settings-editable value (FR-SET-03).
final class NotificationPreferencesControllerProvider
    extends
        $AsyncNotifierProvider<
          NotificationPreferencesController,
          NotificationPreferences
        > {
  /// The notification preferences NOT-1 owns, as a settings-editable value (FR-SET-03).
  const NotificationPreferencesControllerProvider._()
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
  void runBuild() {
    final created = build();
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
    element.handleValue(ref, created);
  }
}
