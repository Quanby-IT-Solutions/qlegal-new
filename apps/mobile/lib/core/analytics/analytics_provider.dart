import 'package:flutter/foundation.dart';

import 'package:mobile/core/analytics/analytics_consent.dart';
import 'package:mobile/core/analytics/analytics_service.dart';
import 'package:mobile/core/analytics/analytics_sink.dart';
import 'package:mobile/services/storage/analytics_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'analytics_provider.g.dart';

/// The user's analytics consent, persisted (SEC-09).
///
/// ONB-7 captures the decision and SET-1 lets it be withdrawn (FR-SET-05); both write
/// through here, and everything that emits reads it. One switch, not a flag each feature
/// remembers to check.
@Riverpod(keepAlive: true)
class AnalyticsConsentController extends _$AnalyticsConsentController {
  @override
  AnalyticsConsent build() =>
      ref.watch(analyticsStorageServiceProvider).getConsent();

  /// Records the user's decision.
  Future<void> set(AnalyticsConsent consent) async {
    await ref.read(analyticsStorageServiceProvider).setConsent(consent);
    state = consent;
  }

  /// Forgets it — sign-out purge (AUTH-1, SEC-05).
  Future<void> clear() async {
    await ref.read(analyticsStorageServiceProvider).clear();
    state = AnalyticsConsent.unknown;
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
@Riverpod(keepAlive: true)
AnalyticsSink analyticsSink(Ref ref) =>
    kDebugMode ? const DebugAnalyticsSink() : const NoOpAnalyticsSink();

/// The dispatcher every emission goes through.
@Riverpod(keepAlive: true)
AnalyticsService analyticsService(Ref ref) => AnalyticsService(
  sink: ref.watch(analyticsSinkProvider),
  consent: ref.watch(analyticsConsentControllerProvider),
);
