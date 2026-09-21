import 'package:flutter/foundation.dart';

import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// The verification state, shaped from the backend's own response.
///
/// `GET /api/v1/email/verification/status` returns
/// `{ emailVerified, expiresAt, resendAvailableAt }` — see
/// `apps/backend/src/modules/v1/email-verification/email-verification.service.ts`.
/// Transcribed rather than designed, so the polling loop reads what the server actually
/// sends.
@immutable
class EmailVerificationStatus {
  const EmailVerificationStatus({
    required this.isVerified,
    this.expiresAt,
    this.resendAvailableAt,
  });

  /// The one field that ends the wait.
  final bool isVerified;

  /// When the current code stops working. `null` when there is no active code — which
  /// the server also uses to mean "expired", so the two are indistinguishable by design
  /// and both mean the same thing to the user: ask for a new one.
  final DateTime? expiresAt;

  /// When a new code may be requested. Before this the server answers 429.
  final DateTime? resendAvailableAt;

  bool isExpiredAt(DateTime now) =>
      !isVerified && (expiresAt == null || !now.isBefore(expiresAt!));

  /// How long until a resend is allowed. Zero when it is allowed now.
  Duration resendWaitAt(DateTime now) {
    final DateTime? available = resendAvailableAt;
    if (available == null) return Duration.zero;
    final Duration left = available.difference(now);
    return left.isNegative ? Duration.zero : left;
  }
}

/// The verification transport (FR-ON-06).
///
/// **The backend verifies by one-time code, not by link.** `requestOtp`, `verifyOtp`, a
/// six-digit value and a five-minute life — the conflict with ONB-6's title and Annex A
/// screen 6 is recorded as `WN-029`. This interface follows the implementation, because a
/// link flow cannot be built against a backend that issues no links.
///
/// Session issuance on success is AUTH-1's, and AUTH-1's transport is waiting on the
/// bearer contract (`R-01`), so the shipped implementation refuses — the same seam used
/// for the analytics vendor, the chat vendor, the connectivity probe, the intent and the
/// registrar.
abstract interface class EmailVerifier {
  /// Sends a new code. Throws a [QFailure] with [FailureKind.server] if the server is
  /// still inside its resend window (it answers 429).
  Future<EmailVerificationStatus> requestCode();

  /// Submits a code. `false` means the code was wrong or expired — not an exception,
  /// because a wrong code is an ordinary thing a person does, not a fault.
  Future<bool> submitCode(String code);

  /// Polls. AC 2's "verification on another device advances the app without manual
  /// navigation" is this, called on a timer.
  Future<EmailVerificationStatus> status();
}

/// The shipped implementation: refuses rather than pretending.
class UnavailableEmailVerifier implements EmailVerifier {
  const UnavailableEmailVerifier();

  Never _unavailable() => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<EmailVerificationStatus> requestCode() async => _unavailable();

  @override
  Future<bool> submitCode(String code) async => _unavailable();

  @override
  Future<EmailVerificationStatus> status() async => _unavailable();
}
