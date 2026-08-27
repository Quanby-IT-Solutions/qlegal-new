import 'package:mobile/core/support/support_contact.dart';

/// A way back in (FR-AU-07, SF-22, SF-26).
///
/// Three routes, drawn in the order `mock_recovery.png` draws them — self-service first,
/// then a person, then chat. The order is not arbitrary: a user who can do it themselves
/// is not made to wait for someone, and a user who cannot is one tap from someone who can.
enum RecoveryRoute {
  /// "Reset by email · We'll send you a simple link."
  email,

  /// "Call us and we'll help." Needs open item #9.
  call,

  /// "Chat with support." Needs FND-4's chat provider (open item #4).
  chat,
}

/// Why a route cannot be offered right now.
///
/// **A route is never silently dropped.** SF-26 forbids dead ends, and a card that
/// vanishes is a dead end the user cannot even name — they remember there being three
/// options and now see two, with nothing to tell a support agent. So an unavailable route
/// is still drawn, still says why, and still points somewhere.
enum RecoveryUnavailability {
  /// No hotline is configured (Annex E open item #9).
  noHotline,

  /// No chat provider is wired (FND-4, open item #4).
  noChatProvider,
}

/// Which routes can be offered, and what to say about the ones that cannot.
///
/// Computed in one place rather than in the screen, so the SF-26 rule — **at least one
/// route always works** — is a property that can be asserted rather than a layout that
/// happens to be right.
class RecoveryOptions {
  const RecoveryOptions({
    required this.support,
    required this.hasChatProvider,
    required this.canSendResetEmail,
  });

  final SupportContact support;

  /// Whether FND-4's `SupportChatOpener` is a real one.
  final bool hasChatProvider;

  /// Whether the reset-email transport exists.
  ///
  /// **Usually true, unlike most things in this app.** `POST /auth/forget-password` is
  /// unauthenticated by design — the whole point is that the user cannot sign in — so it
  /// is not blocked by `R-01`, which is about routes that need a session cookie.
  final bool canSendResetEmail;

  RecoveryUnavailability? unavailabilityOf(RecoveryRoute route) =>
      switch (route) {
        RecoveryRoute.email => null,
        RecoveryRoute.call =>
          support.isConfigured ? null : RecoveryUnavailability.noHotline,
        RecoveryRoute.chat =>
          hasChatProvider ? null : RecoveryUnavailability.noChatProvider,
      };

  bool isAvailable(RecoveryRoute route) => unavailabilityOf(route) == null;

  /// Routes the user can actually complete right now.
  List<RecoveryRoute> get available =>
      RecoveryRoute.values.where(isAvailable).toList();

  /// **The SF-26 invariant.** At least one route must work, always.
  ///
  /// If this were ever false the screen would be a dead end at the exact moment a user is
  /// already locked out — the worst place in the product to have one. A test asserts it
  /// holds even with the hotline and the chat provider both missing, which is today's
  /// configuration.
  bool get hasForwardPath => available.isNotEmpty;
}

/// What happened when a reset email was requested.
///
/// **`sent` is returned whether or not the address has an account.** Better Auth answers
/// `{ status: true }` either way, and that is correct: a different answer for a registered
/// address turns this screen into a tool for discovering who has a QLegal account. The
/// copy says "if that address has an account" for the same reason — it is honest about
/// what the app knows rather than implying a confirmation it did not receive.
enum ResetEmailOutcome {
  /// The request was accepted. Says nothing about whether an account exists.
  sent,

  /// Asked again too soon.
  throttled,

  /// The request could not be made — no connection, or the service is down.
  ///
  /// Distinct from [throttled] because the forward paths differ: waiting fixes one and
  /// not the other.
  failed,
}

/// Facts about the reset link, transcribed from `packages/auth/src/config.ts`.
class PasswordReset {
  const PasswordReset._();

  /// `resetPasswordTokenExpiresIn: 60 * 60`.
  ///
  /// Stated on screen. An hour is generous, but a user who opens the email tomorrow needs
  /// to know why the link no longer works — otherwise the failure looks like the app
  /// being broken rather than the link being old.
  static const Duration linkLife = Duration(hours: 1);

  /// `revokeSessionsOnPasswordReset: true`.
  ///
  /// Said out loud before the user commits. Being signed out of every device is the right
  /// behaviour and a genuine surprise: someone who resets on a phone and then finds their
  /// tablet logged out will assume something went wrong.
  static const bool signsOutEverywhere = true;
}
