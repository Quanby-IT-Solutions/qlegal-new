import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';

/// Reads the server's view of onboarding progress — `GET /onboarding/progress`.
///
/// **One seam for one endpoint.** ONB-10 needs to know whether onboarding is finished
/// (AC 3); ONB-11 needs to know *which stage* it stopped at (FR-ON-RES-01). Both answers
/// come out of the same call, so this returns the stage and completion is a property of
/// it — rather than two seams asking the same endpoint two questions and being able to
/// disagree.
///
/// **Nothing is ever written.** ONB-10 AC 3 says onboarding is "marked complete
/// server-side", and the backend does not work that way:
///
/// * `apps/backend/…/onboarding/derive-onboarding-step.ts` **derives** completion from
///   profile state (`deriveOnboardingStep` → `complete`).
/// * `POST /onboarding/step` exists, but its `OnboardingStepEnum` is the ENP professional
///   path — `profile`, `certification_course`, `commission_details`. No step a client app
///   could submit means "I finished Annex A".
///
/// That is the right design and no change is requested: a client that could declare itself
/// onboarded could declare itself verified. Recorded as `WN-032`.
///
/// Until the native client can authenticate (INT-02, `R-01`, shared with `IntentSync` and
/// `AuthClient`) this cannot be called at all, so the shipped implementation refuses and
/// `OnboardingProgressStore` stands in — see `OnboardingResume`.
abstract interface class OnboardingProgressSource {
  /// The server's current stage. Throws a [QFailure] if it cannot be obtained.
  ///
  /// Never returns a stage to mean "could not tell". Guessing `profile` would send a user
  /// who has finished verification back through ten screens, and guessing `complete` would
  /// let an unverified user past — the two worst answers available.
  Future<ServerOnboardingStage> stage();

  /// Convenience for ONB-10's completion check.
  Future<bool> isComplete() async => (await stage()).isFinished;
}

/// The shipped implementation: refuses rather than guessing.
class UnavailableOnboardingProgressSource implements OnboardingProgressSource {
  const UnavailableOnboardingProgressSource();

  @override
  Future<ServerOnboardingStage> stage() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<bool> isComplete() async => (await stage()).isFinished;
}
