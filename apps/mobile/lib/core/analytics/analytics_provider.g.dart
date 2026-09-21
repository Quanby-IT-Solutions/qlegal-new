// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'analytics_provider.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The user's analytics consent, persisted (SEC-09).
///
/// ONB-7 captures the decision and SET-1 lets it be withdrawn (FR-SET-05); both write
/// through here, and everything that emits reads it. One switch, not a flag each feature
/// remembers to check.

@ProviderFor(AnalyticsConsentController)
const analyticsConsentControllerProvider =
    AnalyticsConsentControllerProvider._();

/// The user's analytics consent, persisted (SEC-09).
///
/// ONB-7 captures the decision and SET-1 lets it be withdrawn (FR-SET-05); both write
/// through here, and everything that emits reads it. One switch, not a flag each feature
/// remembers to check.
final class AnalyticsConsentControllerProvider
    extends $NotifierProvider<AnalyticsConsentController, AnalyticsConsent> {
  /// The user's analytics consent, persisted (SEC-09).
  ///
  /// ONB-7 captures the decision and SET-1 lets it be withdrawn (FR-SET-05); both write
  /// through here, and everything that emits reads it. One switch, not a flag each feature
  /// remembers to check.
  const AnalyticsConsentControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'analyticsConsentControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$analyticsConsentControllerHash();

  @$internal
  @override
  AnalyticsConsentController create() => AnalyticsConsentController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(AnalyticsConsent value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<AnalyticsConsent>(value),
    );
  }
}

String _$analyticsConsentControllerHash() =>
    r'3f1d35edc3a03bd3370800b420c4b837cedadc66';

/// The user's analytics consent, persisted (SEC-09).
///
/// ONB-7 captures the decision and SET-1 lets it be withdrawn (FR-SET-05); both write
/// through here, and everything that emits reads it. One switch, not a flag each feature
/// remembers to check.

abstract class _$AnalyticsConsentController
    extends $Notifier<AnalyticsConsent> {
  AnalyticsConsent build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<AnalyticsConsent, AnalyticsConsent>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AnalyticsConsent, AnalyticsConsent>,
              AnalyticsConsent,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// The sink events are delivered to.
///
/// **Open item #5 (INT-10): no vendor is selected, so no vendor is wired.** Overriding
/// this provider is the entire integration surface — one line in `main.dart` — which is
/// what AC-5's "so the vendor can change without re-instrumenting" asks for.
///
/// Debug builds print to the console instead, so the Definition of Done's "events verified
/// emitting from the component gallery" is something a person can watch happen as well as
/// something a test asserts. Neither sink can transmit: `analytics-gate.mjs` fails the
/// build if anything in this directory so much as imports a network client.

@ProviderFor(analyticsSink)
const analyticsSinkProvider = AnalyticsSinkProvider._();

/// The sink events are delivered to.
///
/// **Open item #5 (INT-10): no vendor is selected, so no vendor is wired.** Overriding
/// this provider is the entire integration surface — one line in `main.dart` — which is
/// what AC-5's "so the vendor can change without re-instrumenting" asks for.
///
/// Debug builds print to the console instead, so the Definition of Done's "events verified
/// emitting from the component gallery" is something a person can watch happen as well as
/// something a test asserts. Neither sink can transmit: `analytics-gate.mjs` fails the
/// build if anything in this directory so much as imports a network client.

final class AnalyticsSinkProvider
    extends $FunctionalProvider<AnalyticsSink, AnalyticsSink, AnalyticsSink>
    with $Provider<AnalyticsSink> {
  /// The sink events are delivered to.
  ///
  /// **Open item #5 (INT-10): no vendor is selected, so no vendor is wired.** Overriding
  /// this provider is the entire integration surface — one line in `main.dart` — which is
  /// what AC-5's "so the vendor can change without re-instrumenting" asks for.
  ///
  /// Debug builds print to the console instead, so the Definition of Done's "events verified
  /// emitting from the component gallery" is something a person can watch happen as well as
  /// something a test asserts. Neither sink can transmit: `analytics-gate.mjs` fails the
  /// build if anything in this directory so much as imports a network client.
  const AnalyticsSinkProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'analyticsSinkProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$analyticsSinkHash();

  @$internal
  @override
  $ProviderElement<AnalyticsSink> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  AnalyticsSink create(Ref ref) {
    return analyticsSink(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(AnalyticsSink value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<AnalyticsSink>(value),
    );
  }
}

String _$analyticsSinkHash() => r'897eb99befdaf517c5733c764cef44a948dc0aba';

/// The dispatcher every emission goes through.

@ProviderFor(analyticsService)
const analyticsServiceProvider = AnalyticsServiceProvider._();

/// The dispatcher every emission goes through.

final class AnalyticsServiceProvider
    extends
        $FunctionalProvider<
          AnalyticsService,
          AnalyticsService,
          AnalyticsService
        >
    with $Provider<AnalyticsService> {
  /// The dispatcher every emission goes through.
  const AnalyticsServiceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'analyticsServiceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$analyticsServiceHash();

  @$internal
  @override
  $ProviderElement<AnalyticsService> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  AnalyticsService create(Ref ref) {
    return analyticsService(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(AnalyticsService value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<AnalyticsService>(value),
    );
  }
}

String _$analyticsServiceHash() => r'36202c9f6d347f22e5e965fb15626ed1a531e80e';
