// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'feedback_service.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The feedback service configured from the user's toggles.

@ProviderFor(feedbackService)
final feedbackServiceProvider = FeedbackServiceProvider._();

/// The feedback service configured from the user's toggles.

final class FeedbackServiceProvider
    extends
        $FunctionalProvider<FeedbackService, FeedbackService, FeedbackService>
    with $Provider<FeedbackService> {
  /// The feedback service configured from the user's toggles.
  FeedbackServiceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'feedbackServiceProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$feedbackServiceHash();

  @$internal
  @override
  $ProviderElement<FeedbackService> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  FeedbackService create(Ref ref) {
    return feedbackService(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(FeedbackService value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<FeedbackService>(value),
    );
  }
}

String _$feedbackServiceHash() => r'2f42713d8818a3d47f7ddba536d11bd92227ebb3';

/// Whether haptic feedback is on (SF-32). **SET-1 surfaces this toggle** (FR-SET-03).

@ProviderFor(HapticEnabled)
final hapticEnabledProvider = HapticEnabledProvider._();

/// Whether haptic feedback is on (SF-32). **SET-1 surfaces this toggle** (FR-SET-03).
final class HapticEnabledProvider
    extends $NotifierProvider<HapticEnabled, bool> {
  /// Whether haptic feedback is on (SF-32). **SET-1 surfaces this toggle** (FR-SET-03).
  HapticEnabledProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'hapticEnabledProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$hapticEnabledHash();

  @$internal
  @override
  HapticEnabled create() => HapticEnabled();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<bool>(value),
    );
  }
}

String _$hapticEnabledHash() => r'6ab7952e162e3743c2c7780515cc4607e503b117';

/// Whether haptic feedback is on (SF-32). **SET-1 surfaces this toggle** (FR-SET-03).

abstract class _$HapticEnabled extends $Notifier<bool> {
  bool build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<bool, bool>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<bool, bool>,
              bool,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}

/// Whether audio feedback is on (SF-32). **SET-1 surfaces this toggle** (FR-SET-03).

@ProviderFor(SoundEnabled)
final soundEnabledProvider = SoundEnabledProvider._();

/// Whether audio feedback is on (SF-32). **SET-1 surfaces this toggle** (FR-SET-03).
final class SoundEnabledProvider extends $NotifierProvider<SoundEnabled, bool> {
  /// Whether audio feedback is on (SF-32). **SET-1 surfaces this toggle** (FR-SET-03).
  SoundEnabledProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'soundEnabledProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$soundEnabledHash();

  @$internal
  @override
  SoundEnabled create() => SoundEnabled();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<bool>(value),
    );
  }
}

String _$soundEnabledHash() => r'9d3b70dc4a34402e497d2bb346fc216052486acc';

/// Whether audio feedback is on (SF-32). **SET-1 surfaces this toggle** (FR-SET-03).

abstract class _$SoundEnabled extends $Notifier<bool> {
  bool build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<bool, bool>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<bool, bool>,
              bool,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
