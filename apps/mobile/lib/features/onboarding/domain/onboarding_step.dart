import 'package:mobile/core/navigation/app_router.dart';

/// The ten screens of Annex A, in order (FR-ON-RES-01).
///
/// An enum rather than a list of route strings, because resumption needs an *ordering* —
/// "furthest reached" is meaningless without one — and because a step that has no route
/// does not compile.
enum OnboardingStep {
  /// The single sign-up page. Stands in for the removed Annex A screens 1 to 5.
  signUp(AppRoutes.signUp),
  verifyEmail(AppRoutes.verifyEmail),
  identityIntro(AppRoutes.identityIntro),
  idCapture(AppRoutes.idCapture),
  liveness(AppRoutes.liveness),
  success(AppRoutes.onboardingSuccess);

  const OnboardingStep(this.route);

  /// Where this step lives. Screens 7–9 are registered by ONB-11 so a resume can land on
  /// them; the screens themselves are ONB-7..9's, and the provider they need is still
  /// missing (`R-04`).
  final String route;

  /// The 1-based position shown to the user, matching the "① of ⑩" chips.
  int get position => index + 1;

  /// The stored form of this step.
  ///
  /// Deliberately not `index`: a stored ordinal silently becomes a different step when a
  /// screen is inserted, and the user resumes somewhere they have never been. Names are
  /// stable, and an unrecognised one reads as "no progress" rather than as step 0.
  String get wireName => name;

  static OnboardingStep? fromWireName(String? value) {
    for (final OnboardingStep step in values) {
      if (step.wireName == value) return step;
    }
    // Recorded by builds before the auth redesign, whose sign-up had five screens.
    if (_legacySignUp.contains(value)) return OnboardingStep.signUp;
    return null;
  }

  static const Set<String> _legacySignUp = <String>{
    'welcome',
    'howItWorks',
    'chooseOption',
    'yourName',
    'yourEmail',
  };

  static OnboardingStep? forRoute(String route) {
    for (final OnboardingStep step in values) {
      if (step.route == route) return step;
    }
    return null;
  }

  bool isAtOrAfter(OnboardingStep other) => index >= other.index;

  /// The later of the two. Progress only ever moves forward: a user who taps Back to check
  /// what they typed has not un-finished the steps ahead of it, and recording the backward
  /// move would resume them at the screen they were reviewing rather than the one they had
  /// got to.
  static OnboardingStep furthest(OnboardingStep a, OnboardingStep b) =>
      a.index >= b.index ? a : b;
}

/// The backend's onboarding vocabulary (`packages/contracts/…/shared/enums.ts`).
///
/// Transcribed rather than referenced — a Dart client cannot import the Zod enum — and
/// kept as the *server's* words, not translated into Annex A's, so the mapping between the
/// two is one visible function ([resumeAt]) instead of an assumption spread across the app.
///
/// Only the values a client account can reach are given a mapping. The ENP professional
/// path (`professional_profile`, `certification_course`, `certificate_upload`,
/// `commission_details`) belongs to the web app; if one arrives here it is treated as
/// unknown rather than mapped to something plausible.
enum ServerOnboardingStage {
  profile('profile'),
  clientProfile('client_profile'),
  identityVerification('identity_verification'),
  review('review'),
  complete('complete');

  const ServerOnboardingStage(this.wireName);

  final String wireName;

  static ServerOnboardingStage? fromWire(String? value) {
    for (final ServerOnboardingStage stage in values) {
      if (stage.wireName == value) return stage;
    }
    return null;
  }

  /// The **earliest** Annex A screen belonging to this stage.
  ///
  /// The server's vocabulary is coarser than Annex A's ten screens — one
  /// `identity_verification` covers screens 7, 8 and 9 — so a stage names a range, not a
  /// screen. Taking the earliest is the safe end of that range: re-reading an instruction
  /// costs a tap, whereas landing past an unfinished screen leaves a gap nothing will
  /// come back for. [OnboardingResume] then refines it with local progress. See `WN-033`.
  OnboardingStep get resumeAt => switch (this) {
    ServerOnboardingStage.profile => OnboardingStep.signUp,
    ServerOnboardingStage.clientProfile => OnboardingStep.signUp,
    ServerOnboardingStage.identityVerification => OnboardingStep.identityIntro,
    ServerOnboardingStage.review => OnboardingStep.success,
    ServerOnboardingStage.complete => OnboardingStep.success,
  };

  /// The last screen belonging to this stage — the limit local progress may refine to.
  OnboardingStep get lastStep => switch (this) {
    // `verifyEmail` again (PAL-111): a phone sign-up stops there until the code is
    // entered or deferred, so a device that recorded it resumes on it. CON-DEV-10 had
    // pulled this back to `yourEmail` while the step was not part of sign-up.
    ServerOnboardingStage.profile => OnboardingStep.verifyEmail,
    ServerOnboardingStage.clientProfile => OnboardingStep.verifyEmail,
    ServerOnboardingStage.identityVerification => OnboardingStep.liveness,
    ServerOnboardingStage.review => OnboardingStep.success,
    ServerOnboardingStage.complete => OnboardingStep.success,
  };

  bool get isFinished => this == ServerOnboardingStage.complete;
}
