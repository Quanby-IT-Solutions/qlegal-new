// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'settings_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The data-subject-rights transport. Refuses — no such route exists (`WN-058`).

@ProviderFor(dataRightsClient)
const dataRightsClientProvider = DataRightsClientProvider._();

/// The data-subject-rights transport. Refuses — no such route exists (`WN-058`).

final class DataRightsClientProvider
    extends
        $FunctionalProvider<
          DataRightsClient,
          DataRightsClient,
          DataRightsClient
        >
    with $Provider<DataRightsClient> {
  /// The data-subject-rights transport. Refuses — no such route exists (`WN-058`).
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

String _$dataRightsClientHash() => r'9a25626f49c9019def94508fc022a396f4db39d2';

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
