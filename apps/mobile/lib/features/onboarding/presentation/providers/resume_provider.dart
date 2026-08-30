import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/auth/auth_provider.dart';

import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/onboarding/data/onboarding_progress_store.dart';
import 'package:mobile/features/onboarding/domain/invitation_context.dart';
import 'package:mobile/features/onboarding/domain/onboarding_resume.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';

part 'resume_provider.g.dart';

/// The vault the resume state sits in.
///
/// Its own provider, like FND-6's, so tests can substitute one and so the namespace
/// separation from AUTH-1's `auth_` keys and FND-6's `draft_` keys is visible.
@Riverpod(keepAlive: true)
SecureKeyValueStore onboardingProgressStorage(Ref ref) =>
    const FlutterSecureKeyValueStore(FlutterSecureStorage());

@Riverpod(keepAlive: true)
OnboardingProgressStore onboardingProgressStore(Ref ref) =>
    OnboardingProgressStore(ref.watch(onboardingProgressStorageProvider));

/// Where a returning user should land (FR-ON-RES-01, AC-F-04).
///
/// **Asks the server first, every launch** — not only when the device has no record. A
/// second device, a reinstall and a relaunch are indistinguishable from inside the app,
/// and a design that consulted the server only when local state was missing would resume
/// a *stale* device at the wrong screen while confidently believing it knew better.
///
/// The server's refusal is not an error to show. It is the expected state until `R-01`
/// closes, and the device's own record answers the question meanwhile — the user gets
/// their screen back, and [ResumePoint.source] records that it came from the device.
@Riverpod(keepAlive: true)
class OnboardingResumeController extends _$OnboardingResumeController {
  @override
  Future<ResumePoint> build() => _resolve();

  Future<ResumePoint> _resolve() async {
    final OnboardingProgressStore store = ref.read(
      onboardingProgressStoreProvider,
    );
    final OnboardingStep? local = await store.readFurthestStep();

    ServerOnboardingStage? stage;
    // **Only asked when there is somebody to ask about** (`WN-116`).
    //
    // `GET /onboarding/progress` is per-user, so without a session there is no question to
    // put — the server can only answer "who?". This ran on every launch regardless, so a
    // signed-out start made a round trip that could not succeed and left
    // `EmailVerifiedGuard: Session context missing` in the backend log, on every launch,
    // for ever.
    //
    // That line is worth more than the round trip it cost: it is genuine and permanent, so
    // it reads as background noise — and during `WN-102`, `WN-108` and `WN-109` it was in
    // every log and was skimmed past each time as context rather than read as a finding.
    // A warning that is always there teaches people not to look at warnings.
    if (ref.read(hasValidSessionProvider)) {
      try {
        stage = await ref.read(onboardingProgressSourceProvider).stage();
      } on Object {
        // Deliberately swallowed. Falling back is the designed behaviour, not a recovery:
        // see the class comment. Surfacing it would put an error in front of every user on
        // every launch for a transport that is known to be missing.
        stage = null;
      }
    }

    return OnboardingResume.resolve(
      serverStage: stage,
      localFurthestStep: local,
    );
  }

  /// Records that the user has reached [step], and updates the resume point.
  ///
  /// Called by every Annex A screen on mount. Monotonic — see
  /// [OnboardingProgressStore.recordStep].
  Future<void> record(OnboardingStep step) async {
    await ref.read(onboardingProgressStoreProvider).recordStep(step);
    final ResumePoint? current = state.value;
    if (current != null && current.step.isAtOrAfter(step)) return;
    state = AsyncData(ResumePoint(step: step, source: ResumeSource.local));
  }

  /// Re-asks the server. Used after a step that changes the server's stage.
  Future<void> refresh() async {
    state = await AsyncValue.guard(_resolve);
  }
}

/// The invitation the user arrived with, if any (FR-ON-RES-05).
@Riverpod(keepAlive: true)
class InvitationContextController extends _$InvitationContextController {
  @override
  Future<InvitationContext?> build() =>
      ref.read(onboardingProgressStoreProvider).readInvitation();

  /// Captures an invitation. Called by the deep-link entry INV-1 owns.
  Future<void> capture(InvitationContext invitation) async {
    await ref.read(onboardingProgressStoreProvider).saveInvitation(invitation);
    state = AsyncData(invitation);
  }

  /// Called once the invitation has been delivered to its destination.
  ///
  /// **Only after delivery, never on arrival at screen 10.** An invitation cleared when
  /// onboarding finishes, in a build where the destination does not resolve yet, is an
  /// invited signer with nothing to open and no second chance.
  Future<void> resolved() async {
    await ref.read(onboardingProgressStoreProvider).clearInvitation();
    state = const AsyncData(null);
  }
}

/// What the user was doing when deferred verification interrupted them
/// (FR-ON-RES-03).
@Riverpod(keepAlive: true)
class InterruptedActionController extends _$InterruptedActionController {
  @override
  Future<InterruptedAction?> build() =>
      ref.read(onboardingProgressStoreProvider).readInterruptedAction();

  Future<void> remember(InterruptedAction action) async {
    await ref
        .read(onboardingProgressStoreProvider)
        .saveInterruptedAction(action);
    state = AsyncData(action);
  }

  /// Takes the action and forgets it in one step, so a return cannot happen twice.
  Future<InterruptedAction?> take() async {
    final InterruptedAction? action = state.value;
    await ref.read(onboardingProgressStoreProvider).clearInterruptedAction();
    state = const AsyncData(null);
    return action;
  }
}
