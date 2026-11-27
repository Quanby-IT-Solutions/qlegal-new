import 'package:flutter/widgets.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/help/presentation/open_support_chat.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';

import 'package:mobile/core/support/support_contact.dart';
import 'package:mobile/core/support/support_sheet.dart';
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

/// The chat opener, or `null` when there is no session to chat from.
///
/// **Added at AUTH-3, and belongs here.** AUTH-3 needs to *ask* whether chat exists, so
/// that its Call/Chat cards can say why a route is unavailable rather than pretending
/// (SF-26). Two places deciding this independently is how a screen ends up offering a chat
/// that cannot connect. `SupportScope` reads the same provider, so they cannot disagree.
///
/// **Wired at MQA-8 F3.** This answered `null` for good while INT-09 was unselected, and
/// WIR-19 then gave the Help tab the platform's own support chat without coming back here,
/// so the support sheet's "Chat with us" stayed a no-op on every screen. Support chat is a
/// conversation on the user's account, so it exists only with a session: signed out this is
/// `null`, and the sheet and AUTH-3 both drop the card instead of offering a dead one.
@Riverpod(keepAlive: true)
SupportChatOpener? supportChatOpener(Ref ref) {
  final SessionStatus status = ref.watch(sessionStatusControllerProvider);
  if (status != SessionStatus.active && status != SessionStatus.expiring) {
    return null;
  }
  return (SupportContext supportContext) async {
    // `SupportScope` sits above the Navigator, so the opening sheet needs the router's own
    // navigator context to be shown at all.
    final BuildContext? context = ref
        .read(appRouterProvider)
        .routerDelegate
        .navigatorKey
        .currentContext;
    if (context == null || !context.mounted) return;
    final Uri? target = ref.read(supportContactProvider).dialUri;
    await openSupportChat(
      context,
      chat: ref.read(qChatProvider),
      supportContext: supportContext,
      onCall: target == null
          ? null
          : () => ref.read(supportDiallerProvider)(target),
    );
  };
}

/// Opens a `tel:` URI. Its own provider so a test can watch the dial without a plugin,
/// and so AUTH-3's Call card and FND-4's hotline card share one implementation.
@Riverpod(keepAlive: true)
SupportDialler supportDialler(Ref ref) => launchUrl;

/// Whether help should be surfaced without the user looking for it (SF-29).
@riverpod
bool shouldOfferProactiveHelp(Ref ref) =>
    ref.watch(supportContextControllerProvider).warrantsProactiveHelp;
