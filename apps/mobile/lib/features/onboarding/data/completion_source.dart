import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// Reads whether the server considers onboarding finished (ONB-10 AC 3).
///
/// AC 3 says onboarding is "marked complete **server-side**". The backend does not work
/// that way, and it is worth being precise about the difference rather than inventing a
/// call that would fail:
///
/// * `apps/backend/…/onboarding/derive-onboarding-step.ts` **derives** completion from
///   profile state (`deriveOnboardingStep` → `complete`). `GET /onboarding/progress`
///   reports the derivation as `isComplete`.
/// * `POST /onboarding/step` exists, but its `OnboardingStepEnum` is the ENP professional
///   path — `profile`, `certification_course`, `commission_details`. There is no step a
///   client app could submit that means "I finished Annex A".
///
/// So there is nothing for this app to assert: a client that could declare itself
/// onboarded could declare itself verified, which is the same hole in a different place.
/// The server's answer is read, never written. Recorded as `WN-032`.
///
/// Until the native client can authenticate (INT-02, `R-01`, shared with [IntentSync] and
/// [AuthClient]) this cannot be called at all, so the shipped implementation refuses and
/// the local flag stands in — see [OnboardingStorageService].
abstract interface class OnboardingCompletionSource {
  /// The server's view of completion. Throws a [QFailure] if it cannot be obtained.
  ///
  /// Never returns `false` to mean "could not tell". A false answer sends a user who has
  /// finished verification back through ten screens, which is worse than an error they
  /// can retry.
  Future<bool> isComplete();
}

/// The shipped implementation: refuses rather than guessing.
class UnavailableOnboardingCompletionSource
    implements OnboardingCompletionSource {
  const UnavailableOnboardingCompletionSource();

  @override
  Future<bool> isComplete() async =>
      throw FailureMapper.of(FailureKind.unknown);
}
