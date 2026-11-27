// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'bottom_obstruction.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// How much of the bottom of the screen is already occupied by app chrome (`WN-098`).
///
/// **FND-4's affordance is mounted above the Navigator**, which is what lets it float over
/// modals, camera capture and the video session (FR-SUP-01). The cost of that placement is
/// that it cannot see anything a route puts below it — and NAV-1's navigation bar is exactly
/// that: a `Scaffold.bottomNavigationBar`, outside the body and outside the `SafeArea` the
/// gutter reservation works through (`WN-097`).
///
/// So the obstruction is published upwards instead. The shell measures its own bar and
/// reports the height; [SupportScope] lifts the affordance clear of it.
///
/// Zero when no shell is mounted, which is every onboarding and auth screen.

@ProviderFor(BottomObstruction)
const bottomObstructionProvider = BottomObstructionProvider._();

/// How much of the bottom of the screen is already occupied by app chrome (`WN-098`).
///
/// **FND-4's affordance is mounted above the Navigator**, which is what lets it float over
/// modals, camera capture and the video session (FR-SUP-01). The cost of that placement is
/// that it cannot see anything a route puts below it — and NAV-1's navigation bar is exactly
/// that: a `Scaffold.bottomNavigationBar`, outside the body and outside the `SafeArea` the
/// gutter reservation works through (`WN-097`).
///
/// So the obstruction is published upwards instead. The shell measures its own bar and
/// reports the height; [SupportScope] lifts the affordance clear of it.
///
/// Zero when no shell is mounted, which is every onboarding and auth screen.
final class BottomObstructionProvider
    extends $NotifierProvider<BottomObstruction, double> {
  /// How much of the bottom of the screen is already occupied by app chrome (`WN-098`).
  ///
  /// **FND-4's affordance is mounted above the Navigator**, which is what lets it float over
  /// modals, camera capture and the video session (FR-SUP-01). The cost of that placement is
  /// that it cannot see anything a route puts below it — and NAV-1's navigation bar is exactly
  /// that: a `Scaffold.bottomNavigationBar`, outside the body and outside the `SafeArea` the
  /// gutter reservation works through (`WN-097`).
  ///
  /// So the obstruction is published upwards instead. The shell measures its own bar and
  /// reports the height; [SupportScope] lifts the affordance clear of it.
  ///
  /// Zero when no shell is mounted, which is every onboarding and auth screen.
  const BottomObstructionProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'bottomObstructionProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$bottomObstructionHash();

  @$internal
  @override
  BottomObstruction create() => BottomObstruction();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(double value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<double>(value),
    );
  }
}

String _$bottomObstructionHash() => r'd6a751a696db5e193574731b603f98da17e89063';

/// How much of the bottom of the screen is already occupied by app chrome (`WN-098`).
///
/// **FND-4's affordance is mounted above the Navigator**, which is what lets it float over
/// modals, camera capture and the video session (FR-SUP-01). The cost of that placement is
/// that it cannot see anything a route puts below it — and NAV-1's navigation bar is exactly
/// that: a `Scaffold.bottomNavigationBar`, outside the body and outside the `SafeArea` the
/// gutter reservation works through (`WN-097`).
///
/// So the obstruction is published upwards instead. The shell measures its own bar and
/// reports the height; [SupportScope] lifts the affordance clear of it.
///
/// Zero when no shell is mounted, which is every onboarding and auth screen.

abstract class _$BottomObstruction extends $Notifier<double> {
  double build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<double, double>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<double, double>,
              double,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}
