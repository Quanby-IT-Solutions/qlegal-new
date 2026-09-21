import 'package:mobile/core/auth/otp.dart';

/// The server's view of MFA for the current session.
///
/// Transcribed from `packages/contracts/…/email-mfa/email-mfa.schema.ts`
/// (`EmailMfaStatusSchema`) rather than invented. **The ticket's technical note says mobile
/// MFA is a backend gap; it is not** — `/email/mfa/{status,request,verify,preference}` are
/// all published and implemented. See `WN-038`.
class MfaStatus {
  const MfaStatus({
    required this.enabled,
    required this.mfaVerified,
    this.expiresAt,
    this.resendAvailableAt,
  });

  /// Whether the user turned MFA on in Settings → Security.
  ///
  /// The schema is explicit that when this is false "clients must not challenge — treat
  /// the session as MFA-clear". A client that challenged anyway would demand a code the
  /// server will not send.
  final bool enabled;

  /// Whether this session already passed MFA for this login.
  final bool mfaVerified;

  final DateTime? expiresAt;
  final DateTime? resendAvailableAt;

  /// Whether the user must be shown the OTP screen.
  ///
  /// Both conditions, never one: `enabled && !mfaVerified`. Challenging a verified session
  /// asks someone to re-enter a code they just typed.
  bool get requiresChallenge => enabled && !mfaVerified;

  static MfaStatus? fromJson(Map<String, Object?> json) {
    final Object? enabled = json['enabled'];
    final Object? verified = json['mfaVerified'];
    if (enabled is! bool || verified is! bool) return null;
    return MfaStatus(
      enabled: enabled,
      mfaVerified: verified,
      expiresAt: DateTime.tryParse(json['expiresAt'] as String? ?? ''),
      resendAvailableAt: DateTime.tryParse(
        json['resendAvailableAt'] as String? ?? '',
      ),
    );
  }
}

/// What `POST /email/mfa/request` returns (`RequestEmailMfaOtpResultSchema`).
class MfaChallenge {
  const MfaChallenge({
    required this.expiresAt,
    required this.resendAvailableAt,
  });

  final DateTime expiresAt;

  /// When the server will accept a resend.
  ///
  /// **Counted down from, rather than from [OneTimeCode.maxResendCountdown].** The server
  /// sets this to `expiresAt` — five minutes, five times SF-22's ceiling — and a client
  /// that showed 60 seconds would offer a button that fails with `429` the moment it is
  /// tapped. See `WN-038`.
  final DateTime resendAvailableAt;

  /// How long until a resend is permitted, from [now]. Never negative.
  Duration resendWaitFrom(DateTime now) {
    final Duration remaining = resendAvailableAt.difference(now);
    return remaining.isNegative ? Duration.zero : remaining;
  }

  /// How long the code is still good for, from [now]. Never negative.
  Duration remainingLifeFrom(DateTime now) {
    final Duration remaining = expiresAt.difference(now);
    return remaining.isNegative ? Duration.zero : remaining;
  }

  bool hasExpiredAt(DateTime now) => !now.isBefore(expiresAt);

  static MfaChallenge? fromJson(Map<String, Object?> json) {
    final DateTime? expires = DateTime.tryParse(
      json['expiresAt'] as String? ?? '',
    );
    final DateTime? resend = DateTime.tryParse(
      json['resendAvailableAt'] as String? ?? '',
    );
    if (expires == null || resend == null) return null;
    return MfaChallenge(expiresAt: expires, resendAvailableAt: resend);
  }
}

/// Why a submitted code was not accepted.
///
/// **The server sends all four as `BAD_REQUEST` with different English messages** —
/// "No active OTP found.", "OTP has expired.", "OTP must be 6 digits.", "Invalid OTP
/// code." — and no machine-readable code. The client has to tell them apart to say
/// anything useful (SF-19 requires *what happened → why → what to do*, and "something went
/// wrong" satisfies none of it), so the messages are transcribed as the specification and
/// `WN-038` asks for a stable code. Matching on English is fragile by construction: a
/// backend copy edit changes client behaviour silently, which is why [unrecognised] exists
/// and resolves to the safest of the four rather than to a guess.
enum MfaFailure {
  /// "Invalid OTP code." — the common case, and the only one that is the user's doing.
  wrongCode,

  /// "OTP has expired." — five minutes elapsed. Recoverable by resending.
  expired,

  /// "No active OTP found." — nothing was issued for this session, or it was consumed.
  noChallenge,

  /// "OTP must be 6 digits." — should never reach the server; the client checks first.
  malformed,

  /// The message did not match any known one.
  ///
  /// Treated as [wrongCode] for display, because that is the only outcome whose advice
  /// ("check the code and try again") is safe if any of the others is what actually
  /// happened — telling someone their code expired when it did not sends them to resend
  /// and re-enter for no reason.
  unrecognised;

  /// Maps the server's message.
  static MfaFailure fromMessage(String? message) {
    final String text = (message ?? '').toLowerCase();
    if (text.contains('expired')) return MfaFailure.expired;
    if (text.contains('no active otp')) return MfaFailure.noChallenge;
    if (text.contains('6 digits')) return MfaFailure.malformed;
    if (text.contains('invalid otp')) return MfaFailure.wrongCode;
    return MfaFailure.unrecognised;
  }

  /// The failure this should be *displayed* as.
  MfaFailure get displayAs =>
      this == MfaFailure.unrecognised ? MfaFailure.wrongCode : this;

  /// Whether resending is the way out.
  bool get isResolvedByResending =>
      this == MfaFailure.expired || this == MfaFailure.noChallenge;
}
