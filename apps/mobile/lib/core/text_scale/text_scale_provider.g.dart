// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'text_scale_provider.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The text-scaling engine (SF-02, SF-03).
///
/// DOMAIN-MODEL's engines-vs-controls rule: "FND-2 owns the text-scaling engine and LOC-1
/// the locale engine; SET-1 owns only the Settings controls that drive them." This is the
/// engine. `FR-SET-01`'s RTM row belongs to SET-1; `SF-02` — the capability — belongs here.
///
/// The acceptance criterion is that a step "applies instantly app-wide and persists across
/// sessions". Both halves are structural rather than remembered: [TextScaleScope] wraps the
/// whole app and watches this provider, so a change rebuilds every text in one frame, and
/// [setTextScale] writes to storage before it updates state, so a crash between the two
/// cannot leave the screen and the store disagreeing.

@ProviderFor(TextScaleController)
const textScaleControllerProvider = TextScaleControllerProvider._();

/// The text-scaling engine (SF-02, SF-03).
///
/// DOMAIN-MODEL's engines-vs-controls rule: "FND-2 owns the text-scaling engine and LOC-1
/// the locale engine; SET-1 owns only the Settings controls that drive them." This is the
/// engine. `FR-SET-01`'s RTM row belongs to SET-1; `SF-02` — the capability — belongs here.
///
/// The acceptance criterion is that a step "applies instantly app-wide and persists across
/// sessions". Both halves are structural rather than remembered: [TextScaleScope] wraps the
/// whole app and watches this provider, so a change rebuilds every text in one frame, and
/// [setTextScale] writes to storage before it updates state, so a crash between the two
/// cannot leave the screen and the store disagreeing.
final class TextScaleControllerProvider
    extends $NotifierProvider<TextScaleController, AppTextScale> {
  /// The text-scaling engine (SF-02, SF-03).
  ///
  /// DOMAIN-MODEL's engines-vs-controls rule: "FND-2 owns the text-scaling engine and LOC-1
  /// the locale engine; SET-1 owns only the Settings controls that drive them." This is the
  /// engine. `FR-SET-01`'s RTM row belongs to SET-1; `SF-02` — the capability — belongs here.
  ///
  /// The acceptance criterion is that a step "applies instantly app-wide and persists across
  /// sessions". Both halves are structural rather than remembered: [TextScaleScope] wraps the
  /// whole app and watches this provider, so a change rebuilds every text in one frame, and
  /// [setTextScale] writes to storage before it updates state, so a crash between the two
  /// cannot leave the screen and the store disagreeing.
  const TextScaleControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'textScaleControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$textScaleControllerHash();

  @$internal
  @override
  TextScaleController create() => TextScaleController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(AppTextScale value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<AppTextScale>(value),
    );
  }
}

String _$textScaleControllerHash() =>
    r'df6ee54812d59892877b4f0e715980ccf0856cef';

/// The text-scaling engine (SF-02, SF-03).
///
/// DOMAIN-MODEL's engines-vs-controls rule: "FND-2 owns the text-scaling engine and LOC-1
/// the locale engine; SET-1 owns only the Settings controls that drive them." This is the
/// engine. `FR-SET-01`'s RTM row belongs to SET-1; `SF-02` — the capability — belongs here.
///
/// The acceptance criterion is that a step "applies instantly app-wide and persists across
/// sessions". Both halves are structural rather than remembered: [TextScaleScope] wraps the
/// whole app and watches this provider, so a change rebuilds every text in one frame, and
/// [setTextScale] writes to storage before it updates state, so a crash between the two
/// cannot leave the screen and the store disagreeing.

abstract class _$TextScaleController extends $Notifier<AppTextScale> {
  AppTextScale build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<AppTextScale, AppTextScale>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AppTextScale, AppTextScale>,
              AppTextScale,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// Every step a control may offer, in order (SET-1 reads this to build its list).

@ProviderFor(textScaleSteps)
const textScaleStepsProvider = TextScaleStepsProvider._();

/// Every step a control may offer, in order (SET-1 reads this to build its list).

final class TextScaleStepsProvider
    extends
        $FunctionalProvider<
          List<AppTextScale>,
          List<AppTextScale>,
          List<AppTextScale>
        >
    with $Provider<List<AppTextScale>> {
  /// Every step a control may offer, in order (SET-1 reads this to build its list).
  const TextScaleStepsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'textScaleStepsProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$textScaleStepsHash();

  @$internal
  @override
  $ProviderElement<List<AppTextScale>> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  List<AppTextScale> create(Ref ref) {
    return textScaleSteps(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(List<AppTextScale> value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<List<AppTextScale>>(value),
    );
  }
}

String _$textScaleStepsHash() => r'a6b2549778f2d8c34f92a964ae50ac2ce8d21e50';
