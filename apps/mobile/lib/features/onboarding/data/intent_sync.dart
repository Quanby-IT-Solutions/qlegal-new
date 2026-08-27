import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';

/// Transmits the chosen intent to the backend (FR-ON-03).
///
/// ONB-3's second criterion requires the intent to be "recorded **and transmitted to the
/// backend**". Recording is done — [IntentStore]. Transmitting has nowhere to go:
///
/// * `packages/contracts/…/onboarding.contract.ts` publishes `POST /onboarding/step`, but
///   its `OnboardingStepEnum` is the ENP professional flow — `profile`,
///   `certification_course`, `commission_details` — with **no step for the client intent
///   Annex A screen 3 captures**.
/// * Every `/api/v1` route authenticates by cookie, so a native client could not call it
///   yet regardless (INT-02, `R-01`).
///
/// So the interface is the specification, the shipped implementation refuses, and a test
/// asserts it still refuses. The local record is authoritative meanwhile, which is enough
/// for ONB-10 and NAV-1 — both read it from the device.
abstract interface class IntentSync {
  /// Records the intent server-side. Throws a [QFailure] if it cannot.
  Future<void> submit(OnboardingIntent intent);
}

/// The shipped implementation: refuses rather than pretending.
///
/// **Deliberately not a silent no-op.** A no-op would let the app believe the backend
/// knows the user's intent when it does not, and the first thing to notice would be a
/// support call about a user who landed in the wrong place after signing in on a new
/// device. Failing loudly keeps the gap visible.
class UnavailableIntentSync implements IntentSync {
  const UnavailableIntentSync();

  @override
  Future<void> submit(OnboardingIntent intent) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
