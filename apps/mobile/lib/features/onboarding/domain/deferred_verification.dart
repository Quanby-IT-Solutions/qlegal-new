import 'package:mobile/features/onboarding/domain/invitation_context.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';

/// Where a user goes when onboarding hands them off (FR-ON-RES-03, FR-ON-RES-05).
///
/// Three things can want the user at the end of screen 10, and they are not equal:
///
/// 1. An **invitation** — someone else is waiting on them, and the reference expires.
/// 2. An **interrupted action** — they started a transaction, were sent to verify, and
///    still mean to finish it.
/// 3. Their **Screen-3 intent** — what they said they came for, which is the weakest of
///    the three because it is the oldest and the least specific.
///
/// Ordering them here rather than at the call site is the point: this decision is made in
/// exactly one place, so a later ticket adding a fourth reason has to come here and see
/// the other three.
class HandOffDestination {
  const HandOffDestination._(this.route, this.reason);

  final String route;
  final HandOffReason reason;

  /// Resolves the hand-off. [intentRoute] is ONB-3's destination and is always available,
  /// so this never returns null.
  static HandOffDestination resolve({
    required String intentRoute,
    InvitationContext? invitation,
    InterruptedAction? interrupted,
    String Function(InvitationContext)? invitationRoute,
  }) {
    if (invitation != null && invitationRoute != null) {
      return HandOffDestination._(
        invitationRoute(invitation),
        HandOffReason.invitation,
      );
    }
    if (interrupted != null) {
      return HandOffDestination._(
        interrupted.route,
        HandOffReason.interruptedAction,
      );
    }
    return HandOffDestination._(intentRoute, HandOffReason.intent);
  }

  @override
  bool operator ==(Object other) =>
      other is HandOffDestination &&
      other.route == route &&
      other.reason == reason;

  @override
  int get hashCode => Object.hash(route, reason);

  @override
  String toString() => 'HandOffDestination($route, ${reason.name})';
}

enum HandOffReason { invitation, interruptedAction, intent }

/// The deferred-verification contract (FR-ON-RES-03).
///
/// "Just exploring" defers identity verification. NAV-1 and the transaction epics own the
/// moment a real transaction begins; what they need from onboarding is a single question —
/// *where do I send this user, and how do they get back?* — and this is it.
class DeferredVerification {
  const DeferredVerification._();

  /// The screen a user who deferred verification must start at.
  ///
  /// Screen 7, not screen 1. They have already given their name, their email and their
  /// intent; sending them back through those is the "restart from zero" the ticket's
  /// problem statement is written against. Screen 7 is where the deferral began.
  static const OnboardingStep entryStep = OnboardingStep.identityIntro;

  /// Whether [step] still leaves verification outstanding.
  static bool isOutstanding(OnboardingStep? furthest) =>
      furthest == null || !furthest.isAtOrAfter(OnboardingStep.success);
}
