/// The shape of a one-time code, wherever one is used (FR-AU-03, FR-ON-06).
///
/// **One definition, two flows.** ONB-6 verifies an email address and AUTH-2 challenges a
/// login; both issue a six-digit code from the same backend table
/// (`emailVerificationOtps`, distinguished only by `purpose`). Two copies of these
/// constants would drift the day the server changes one of them, and the drift would show
/// up as a code that is rejected for being the wrong length.
///
/// Lives in `core/auth` rather than in either feature, so neither feature depends on the
/// other: `email-mfa.schema.ts` and `email-verification` are the same contract shape, and
/// this is the client's transcription of it.
class OneTimeCode {
  const OneTimeCode._();

  /// `generateOtp()` is `String(randomInt(0, 1_000_000)).padStart(6, "0")`.
  ///
  /// **Six digits, leading zeros kept.** The leading zero matters: trimming it, or storing
  /// the code as an `int`, turns `004821` into `4821` and the server rejects it — as a
  /// wrong code, with no hint that the client mangled it.
  static const int length = 6;

  /// The server's own TTL: `OTP_TTL_MS = 5 * 60_000`, identical in both services.
  static const Duration life = Duration(minutes: 5);

  /// SF-22's ceiling on the resend countdown.
  ///
  /// **Neither service honours this.** Both set `resendAvailableAt = expiresAt`, so a
  /// resend is refused for the full five minutes — five times the permitted wait. Clients
  /// count down from the server's value rather than this one, because showing 60 seconds
  /// and then failing with `429` is worse than showing the truth: the user would tap a
  /// button that had just told them it was ready. Recorded in `WN-029` and confirmed a
  /// second time at AUTH-2 (`WN-038`).
  static const Duration maxResendCountdown = Duration(seconds: 60);

  /// `z.string().regex(/^\d{6}$/)` — the server's own rule, in both contracts.
  static final RegExp shape = RegExp('^\\d{$length}\$');

  static bool isWellFormed(String value) => shape.hasMatch(value.trim());

  /// `4:46` — minutes and zero-padded seconds, the one form every resend countdown uses.
  ///
  /// **One formatter for both flows** (MQA-1 F5). The login code screen drew `0:52` while
  /// the email-verification screen drew `52s` for the same server timer, so the same wait
  /// read as two different things depending on the screen.
  static String formatCountdown(Duration remaining) {
    final int total = remaining.inSeconds;
    final int minutes = total ~/ 60;
    final String seconds = (total % 60).toString().padLeft(2, '0');
    return '$minutes:$seconds';
  }
}

/// Kept for ONB-6, which named it after the flow rather than the shape.
///
/// A `typedef` rather than a second class: the two flows must never be able to disagree
/// about how long a code is.
typedef VerificationCode = OneTimeCode;
