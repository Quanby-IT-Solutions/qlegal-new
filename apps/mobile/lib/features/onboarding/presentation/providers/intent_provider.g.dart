// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'intent_provider.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The backend transmission seam. Refuses until the contract exists — see [IntentSync].

@ProviderFor(intentSync)
const intentSyncProvider = IntentSyncProvider._();

/// The backend transmission seam. Refuses until the contract exists — see [IntentSync].

final class IntentSyncProvider
    extends $FunctionalProvider<IntentSync, IntentSync, IntentSync>
    with $Provider<IntentSync> {
  /// The backend transmission seam. Refuses until the contract exists — see [IntentSync].
  const IntentSyncProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'intentSyncProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$intentSyncHash();

  @$internal
  @override
  $ProviderElement<IntentSync> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  IntentSync create(Ref ref) {
    return intentSync(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(IntentSync value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<IntentSync>(value),
    );
  }
}

String _$intentSyncHash() => r'1cdce8259656f82a56afe524334a84c3ce3408fa';

/// The user's chosen intent (FR-ON-03).
///
/// **Reversible by construction.** ONB-3's third criterion requires the choice to be
/// changeable while onboarding is in progress, so this is a plain setter rather than a
/// one-shot commit — returning to screen 3 and tapping a different card is the whole
/// mechanism, and nothing needs to detect "a change of mind" as a special case.

@ProviderFor(OnboardingIntentController)
const onboardingIntentControllerProvider =
    OnboardingIntentControllerProvider._();

/// The user's chosen intent (FR-ON-03).
///
/// **Reversible by construction.** ONB-3's third criterion requires the choice to be
/// changeable while onboarding is in progress, so this is a plain setter rather than a
/// one-shot commit — returning to screen 3 and tapping a different card is the whole
/// mechanism, and nothing needs to detect "a change of mind" as a special case.
final class OnboardingIntentControllerProvider
    extends $NotifierProvider<OnboardingIntentController, OnboardingIntent?> {
  /// The user's chosen intent (FR-ON-03).
  ///
  /// **Reversible by construction.** ONB-3's third criterion requires the choice to be
  /// changeable while onboarding is in progress, so this is a plain setter rather than a
  /// one-shot commit — returning to screen 3 and tapping a different card is the whole
  /// mechanism, and nothing needs to detect "a change of mind" as a special case.
  const OnboardingIntentControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'onboardingIntentControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$onboardingIntentControllerHash();

  @$internal
  @override
  OnboardingIntentController create() => OnboardingIntentController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(OnboardingIntent? value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<OnboardingIntent?>(value),
    );
  }
}

String _$onboardingIntentControllerHash() =>
    r'2b01a5773ddbe8d8734a2e707f1adaa75e88f898';

/// The user's chosen intent (FR-ON-03).
///
/// **Reversible by construction.** ONB-3's third criterion requires the choice to be
/// changeable while onboarding is in progress, so this is a plain setter rather than a
/// one-shot commit — returning to screen 3 and tapping a different card is the whole
/// mechanism, and nothing needs to detect "a change of mind" as a special case.

abstract class _$OnboardingIntentController
    extends $Notifier<OnboardingIntent?> {
  OnboardingIntent? build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<OnboardingIntent?, OnboardingIntent?>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<OnboardingIntent?, OnboardingIntent?>,
              OnboardingIntent?,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}
