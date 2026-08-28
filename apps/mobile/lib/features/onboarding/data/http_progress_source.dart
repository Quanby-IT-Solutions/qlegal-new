import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/data/completion_source.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';

/// The shipped onboarding-progress transport (WIR-9, FR-ON-RES-01, FR-ON-RES-05).
///
/// ONB-11 kept progress **locally only**, so resume worked after a force-close or a
/// reinstall on the same phone and not on a second device — which FR-ON-RES-01 requires.
/// This is the server's copy, reachable because of BEN-1.
class HttpOnboardingProgressSource implements OnboardingProgressSource {
  const HttpOnboardingProgressSource(this._dio);

  final Dio _dio;

  static String get progressEndpoint =>
      '${ApiConstants.versionedUrl}/onboarding/progress';
  static String get stepEndpoint =>
      '${ApiConstants.versionedUrl}/onboarding/step';

  @override
  Future<ServerOnboardingStage> stage() async {
    final Response<Object?> response = await _dio.get<Object?>(
      progressEndpoint,
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }

    // `isComplete` is authoritative when true. The step vocabulary is coarser than Annex
    // A's ten screens, and a user who has finished should not be resumed at `review`
    // because the step field lagged.
    if (body['isComplete'] == true) return ServerOnboardingStage.complete;

    final ServerOnboardingStage? parsed = ServerOnboardingStage.fromWire(
      body['currentStep'] as String?,
    );
    if (parsed == null) {
      // **Refuses rather than guessing**, which is this seam's whole contract. Four of the
      // server's nine steps are ENP-side — `professional_profile`, `certification_course`,
      // `certificate_upload`, `commission_details` — and a client user should never be at
      // one. If they are, something is wrong that a guess would hide: `profile` would send
      // someone who finished verification back through ten screens, and `complete` would
      // let an unverified user past. Those are the two worst answers available.
      throw FailureMapper.of(FailureKind.server);
    }
    return parsed;
  }

  /// ONB-10's completion check. Implemented rather than inherited: Dart's `implements` does
  /// not carry a default body, and the default is exactly right here.
  @override
  Future<bool> isComplete() async => (await stage()).isFinished;

  /// Records a completed step on the server (FR-ON-RES-05).
  ///
  /// **Best-effort by design.** ONB-11 writes locally first and this follows, because a
  /// crash between the two must not lose the step the user just finished — and resume must
  /// keep working with no network at all. A failure here is not shown to the user: they
  /// completed the step, and telling them otherwise would be false.
  Future<bool> recordStep(OnboardingStep step) async {
    final String? wire = _wireFor(step);
    if (wire == null) return false;
    try {
      await _dio.post<Object?>(
        stepEndpoint,
        // The server's own field names, from `SubmitOnboardingStepSchema`. `data` is
        // required and deliberately **empty**: the step's answers are personal data that
        // ONB-11 keeps in the encrypted vault, and this call is about *where the user is*,
        // not what they entered.
        data: <String, Object?>{'step': wire, 'data': <String, Object?>{}},
      );
      return true;
    } on Object {
      return false;
    }
  }

  /// Which server step an Annex A screen belongs to.
  ///
  /// Only the screens that map to a **client-side** stage are sent. `null` for the rest —
  /// the server's vocabulary is coarser than Annex A's, and inventing a step for a screen
  /// it does not model would move the user's server-side position backwards.
  static String? _wireFor(OnboardingStep step) => switch (step) {
    OnboardingStep.yourName ||
    OnboardingStep.yourEmail => ServerOnboardingStage.profile.wireName,
    OnboardingStep.verifyEmail => ServerOnboardingStage.clientProfile.wireName,
    OnboardingStep.identityIntro ||
    OnboardingStep.idCapture ||
    OnboardingStep.liveness =>
      ServerOnboardingStage.identityVerification.wireName,
    OnboardingStep.success => ServerOnboardingStage.complete.wireName,
    _ => null,
  };
}
