import 'package:mobile/features/onboarding/domain/onboarding_step.dart';

/// Where a resume point came from.
///
/// Kept on the result rather than discarded, because the three cases behave differently
/// and a screen that cannot tell them apart cannot say anything honest about them: the
/// server's answer is authoritative, a local one is a best effort while the device is
/// offline or the transport is missing, and a fresh start is neither.
enum ResumeSource {
  /// `GET /onboarding/progress` answered (FR-ON-RES-01).
  server,

  /// The server could not be reached, so the device's own record was used.
  local,

  /// Nothing is stored anywhere: this is a first run.
  fresh,
}

/// The screen to open, and why (FR-ON-RES-01).
class ResumePoint {
  const ResumePoint({required this.step, required this.source});

  final OnboardingStep step;
  final ResumeSource source;

  /// The route to navigate to.
  String get route => step.route;

  /// Whether onboarding is behind the user entirely (FR-GEN-07).
  bool get isComplete => step == OnboardingStep.success;

  @override
  bool operator ==(Object other) =>
      other is ResumePoint && other.step == step && other.source == source;

  @override
  int get hashCode => Object.hash(step, source);

  @override
  String toString() => 'ResumePoint(${step.wireName} via ${source.name})';
}

/// Resolves the screen a returning user should land on (FR-ON-RES-01, AC-F-04).
///
/// The criterion says relaunch, reinstall **and sign-in from another device** all resume
/// at the *server-derived* step. Those three cases are what forces the server to win:
/// a reinstall and a second device have no local record at all, so any design that
/// preferred the device would restart both from zero — which is the thing the ticket
/// exists to prevent.
///
/// **But the server's vocabulary is coarser than Annex A's.**
/// `packages/contracts/…/shared/enums.ts` has one `identity_verification` covering screens
/// 7, 8 and 9, and no value at all for the Screen-3 intent or for email verification. So
/// the server names a *stage* and the device refines it to a *screen inside that stage* —
/// never outside it. The server can move the user forward or back a stage; the device can
/// only say where within the stage it had got to. Recorded as `WN-033`.
class OnboardingResume {
  const OnboardingResume._();

  /// The resume point.
  ///
  /// [serverStage] is null when the server could not be asked — no connection, or the
  /// transport that `R-01` is still waiting on.
  static ResumePoint resolve({
    required ServerOnboardingStage? serverStage,
    required OnboardingStep? localFurthestStep,
  }) {
    if (serverStage == null) {
      // No server answer. The device's record is the best available, and a first run has
      // none — which is screen 1, not an error.
      return localFurthestStep == null
          ? const ResumePoint(
              step: OnboardingStep.welcome,
              source: ResumeSource.fresh,
            )
          : ResumePoint(step: localFurthestStep, source: ResumeSource.local);
    }

    if (serverStage.isFinished) {
      // Finished is finished. Local progress cannot contradict it — a device that thinks
      // the user is on screen 8 after the server has approved them is a stale device.
      return const ResumePoint(
        step: OnboardingStep.success,
        source: ResumeSource.server,
      );
    }

    final OnboardingStep stageStart = serverStage.resumeAt;
    final OnboardingStep stageEnd = serverStage.lastStep;
    final OnboardingStep? local = localFurthestStep;

    // Local progress refines the stage only while it falls *inside* it. Ahead of the
    // stage, the device is claiming work the server has no record of — which after a
    // failed upload is exactly the claim that would skip the re-upload. Behind it, the
    // device simply has not caught up.
    if (local != null &&
        local.isAtOrAfter(stageStart) &&
        stageEnd.isAtOrAfter(local)) {
      return ResumePoint(step: local, source: ResumeSource.server);
    }

    return ResumePoint(step: stageStart, source: ResumeSource.server);
  }
}
