// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'support_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The hotline configuration (open item #9 — unconfigured today).

@ProviderFor(supportContact)
const supportContactProvider = SupportContactProvider._();

/// The hotline configuration (open item #9 — unconfigured today).

final class SupportContactProvider
    extends $FunctionalProvider<SupportContact, SupportContact, SupportContact>
    with $Provider<SupportContact> {
  /// The hotline configuration (open item #9 — unconfigured today).
  const SupportContactProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'supportContactProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$supportContactHash();

  @$internal
  @override
  $ProviderElement<SupportContact> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  SupportContact create(Ref ref) {
    return supportContact(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SupportContact value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SupportContact>(value),
    );
  }
}

String _$supportContactHash() => r'a56de32c440d7bf796fe3744cf70e450add83be9';

/// What the user is doing, for FR-SUP-03 and SF-29.
///
/// Screens report their context as they mount; the support sheet reads it. Screens do not
/// build a payload themselves — that is how one screen ends up sending a different shape
/// and the agent stops trusting any of it.

@ProviderFor(SupportContextController)
const supportContextControllerProvider = SupportContextControllerProvider._();

/// What the user is doing, for FR-SUP-03 and SF-29.
///
/// Screens report their context as they mount; the support sheet reads it. Screens do not
/// build a payload themselves — that is how one screen ends up sending a different shape
/// and the agent stops trusting any of it.
final class SupportContextControllerProvider
    extends $NotifierProvider<SupportContextController, SupportContext> {
  /// What the user is doing, for FR-SUP-03 and SF-29.
  ///
  /// Screens report their context as they mount; the support sheet reads it. Screens do not
  /// build a payload themselves — that is how one screen ends up sending a different shape
  /// and the agent stops trusting any of it.
  const SupportContextControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'supportContextControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$supportContextControllerHash();

  @$internal
  @override
  SupportContextController create() => SupportContextController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SupportContext value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SupportContext>(value),
    );
  }
}

String _$supportContextControllerHash() =>
    r'cdf0f32a40ff55c13b31536e26753b5620f79103';

/// What the user is doing, for FR-SUP-03 and SF-29.
///
/// Screens report their context as they mount; the support sheet reads it. Screens do not
/// build a payload themselves — that is how one screen ends up sending a different shape
/// and the agent stops trusting any of it.

abstract class _$SupportContextController extends $Notifier<SupportContext> {
  SupportContext build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<SupportContext, SupportContext>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<SupportContext, SupportContext>,
              SupportContext,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// Whether help should be surfaced without the user looking for it (SF-29).

@ProviderFor(shouldOfferProactiveHelp)
const shouldOfferProactiveHelpProvider = ShouldOfferProactiveHelpProvider._();

/// Whether help should be surfaced without the user looking for it (SF-29).

final class ShouldOfferProactiveHelpProvider
    extends $FunctionalProvider<bool, bool, bool>
    with $Provider<bool> {
  /// Whether help should be surfaced without the user looking for it (SF-29).
  const ShouldOfferProactiveHelpProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'shouldOfferProactiveHelpProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$shouldOfferProactiveHelpHash();

  @$internal
  @override
  $ProviderElement<bool> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  bool create(Ref ref) {
    return shouldOfferProactiveHelp(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<bool>(value),
    );
  }
}

String _$shouldOfferProactiveHelpHash() =>
    r'1c5e99864f237dd2bbadbf4d6b2b54aa3d9835fd';
