import 'package:mobile/core/support/support_contact.dart';
import 'package:mobile/core/support/support_context.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'support_controller.g.dart';

/// The hotline configuration (open item #9 — unconfigured today).
@riverpod
SupportContact supportContact(Ref ref) => SupportContact.fromConfig();

/// What the user is doing, for FR-SUP-03 and SF-29.
///
/// Screens report their context as they mount; the support sheet reads it. Screens do not
/// build a payload themselves — that is how one screen ends up sending a different shape
/// and the agent stops trusting any of it.
@Riverpod(keepAlive: true)
class SupportContextController extends _$SupportContextController {
  @override
  SupportContext build() => const SupportContext(routeName: 'unknown');

  /// Records the screen the user is on. Called by the route shell, not by screens.
  void enterRoute(String routeName) {
    if (state.routeName == routeName) return;
    // Failure counts belong to a step, not to a session: arriving somewhere new clears
    // them, or a user who failed twice on ID capture would be offered help on every
    // screen afterwards.
    state = SupportContext(
      routeName: routeName,
      accountReference: state.accountReference,
    );
  }

  /// Records the step within a multi-step flow, for the agent's context.
  void setStep(String? stepLabel) {
    state = state.copyWith(stepLabel: stepLabel);
  }

  /// Attaches the opaque account reference once a session exists (AUTH-1 supplies it).
  void setAccountReference(String? reference) {
    state = state.copyWith(accountReference: reference);
  }

  /// Records that [stepId] failed (SF-29).
  ///
  /// Counting per step rather than per screen is the point: SF-29 says "the **same** step
  /// twice". Failing ID capture once and liveness once is two different problems, and
  /// offering help then would be noise that trains the user to dismiss it.
  void recordFailure(String stepId) {
    final int count = state.failedStepId == stepId ? state.failureCount + 1 : 1;
    state = state.copyWith(failedStepId: stepId, failureCount: count);
  }

  /// Records that [stepId] succeeded, clearing its failure count.
  void recordSuccess(String stepId) {
    if (state.failedStepId != stepId) return;
    state = SupportContext(
      routeName: state.routeName,
      stepLabel: state.stepLabel,
      accountReference: state.accountReference,
    );
  }
}

/// Whether help should be surfaced without the user looking for it (SF-29).
@riverpod
bool shouldOfferProactiveHelp(Ref ref) =>
    ref.watch(supportContextControllerProvider).warrantsProactiveHelp;
