import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';

/// Transmits the chosen intent to the backend (FR-ON-03).
///
/// ONB-3's second criterion requires the intent to be "recorded **and transmitted to the
/// backend**". Recording is done — [IntentStore]. Transmitting has nowhere to go:
///
/// * `packages/contracts/…/onboarding.contract.ts` publishes `POST /onboarding/step`, and
///   its `OnboardingStepEnum` still has **no step for the client intent Annex A screen 3
///   captures** — `notarize`, `sign`, `invited`, `explore`. It has gained `client_profile`
///   since, which is a profile step and not an intent.
///
/// **One of the two reasons recorded here was obsolete and is removed** (`WN-145`). It read:
/// "every `/api/v1` route authenticates by cookie, so a native client could not call it yet
/// regardless". BEN-1 landed the bearer plugin an epic ago and every call the app makes now
/// carries a bearer token. It was true when written, nothing re-read it, and a seam whose
/// stated blocker is false is a seam nobody re-examines — `WN-142` found this, and `R-04`
/// cost three tickets to the same rot (`WN-127`). `BEN3-T02` now fails when the real
/// blocker lifts, so the next person is told rather than trusted to check.
///
/// **The open question, which is smaller than a blocker.** `SubmitOnboardingStepSchema` is
/// `{ step, data }` with `data` a free-form bounded record, so the intent could ride there
/// under some step. Whether it should — and under which — is a contract decision for the
/// backend owner, not something this client may pick unilaterally and file under a name the
/// server does not know it by.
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
