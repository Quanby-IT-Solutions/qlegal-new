// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'daily_liveness_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The daily check's transport.

@ProviderFor(dailyLivenessClient)
const dailyLivenessClientProvider = DailyLivenessClientProvider._();

/// The daily check's transport.

final class DailyLivenessClientProvider
    extends
        $FunctionalProvider<
          DailyLivenessClient,
          DailyLivenessClient,
          DailyLivenessClient
        >
    with $Provider<DailyLivenessClient> {
  /// The daily check's transport.
  const DailyLivenessClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'dailyLivenessClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$dailyLivenessClientHash();

  @$internal
  @override
  $ProviderElement<DailyLivenessClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  DailyLivenessClient create(Ref ref) {
    return dailyLivenessClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DailyLivenessClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DailyLivenessClient>(value),
    );
  }
}

String _$dailyLivenessClientHash() =>
    r'2f1ab13cfe4388b0e871026c75063337fbd48a33';

/// Reads and runs the once-per-day check.
///
/// **The live status outranks the cached profile, which is where this diverges from web.**
/// `DailyLivenessCard` on web ORs `profile.dailyLivenessComplete` with the status query and
/// treats either as a pass, which is safe there because React Query refetches the profile
/// on mount and focus. Mobile's `currentProfileProvider` is `keepAlive` with the session as
/// its only reactive input, so a profile fetched yesterday evening still says "complete"
/// after midnight in Manila — the exact staleness that let a stale `identityStatus` send a
/// verified-looking user into a refused submission. The profile decides only whether the
/// rule *applies*; whether today is satisfied comes from the server.

@ProviderFor(DailyLivenessController)
const dailyLivenessControllerProvider = DailyLivenessControllerProvider._();

/// Reads and runs the once-per-day check.
///
/// **The live status outranks the cached profile, which is where this diverges from web.**
/// `DailyLivenessCard` on web ORs `profile.dailyLivenessComplete` with the status query and
/// treats either as a pass, which is safe there because React Query refetches the profile
/// on mount and focus. Mobile's `currentProfileProvider` is `keepAlive` with the session as
/// its only reactive input, so a profile fetched yesterday evening still says "complete"
/// after midnight in Manila — the exact staleness that let a stale `identityStatus` send a
/// verified-looking user into a refused submission. The profile decides only whether the
/// rule *applies*; whether today is satisfied comes from the server.
final class DailyLivenessControllerProvider
    extends $AsyncNotifierProvider<DailyLivenessController, DailyLiveness> {
  /// Reads and runs the once-per-day check.
  ///
  /// **The live status outranks the cached profile, which is where this diverges from web.**
  /// `DailyLivenessCard` on web ORs `profile.dailyLivenessComplete` with the status query and
  /// treats either as a pass, which is safe there because React Query refetches the profile
  /// on mount and focus. Mobile's `currentProfileProvider` is `keepAlive` with the session as
  /// its only reactive input, so a profile fetched yesterday evening still says "complete"
  /// after midnight in Manila — the exact staleness that let a stale `identityStatus` send a
  /// verified-looking user into a refused submission. The profile decides only whether the
  /// rule *applies*; whether today is satisfied comes from the server.
  const DailyLivenessControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'dailyLivenessControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$dailyLivenessControllerHash();

  @$internal
  @override
  DailyLivenessController create() => DailyLivenessController();
}

String _$dailyLivenessControllerHash() =>
    r'65fa263d868ab8d99c67ae82cec4f5a5f3430b03';

/// Reads and runs the once-per-day check.
///
/// **The live status outranks the cached profile, which is where this diverges from web.**
/// `DailyLivenessCard` on web ORs `profile.dailyLivenessComplete` with the status query and
/// treats either as a pass, which is safe there because React Query refetches the profile
/// on mount and focus. Mobile's `currentProfileProvider` is `keepAlive` with the session as
/// its only reactive input, so a profile fetched yesterday evening still says "complete"
/// after midnight in Manila — the exact staleness that let a stale `identityStatus` send a
/// verified-looking user into a refused submission. The profile decides only whether the
/// rule *applies*; whether today is satisfied comes from the server.

abstract class _$DailyLivenessController extends $AsyncNotifier<DailyLiveness> {
  FutureOr<DailyLiveness> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<AsyncValue<DailyLiveness>, DailyLiveness>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<DailyLiveness>, DailyLiveness>,
              AsyncValue<DailyLiveness>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}
