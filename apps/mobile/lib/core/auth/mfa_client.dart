import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// The email-MFA endpoints (FR-AU-02, FR-AU-03).
///
/// **Unusually for this project, the backend half exists.** AUTH-2's technical note says
/// "mobile MFA is a listed backend gap", and `packages/contracts/…/email-mfa/` publishes
/// five routes that `email-mfa.service.ts` implements. So this interface is a
/// transcription, not a proposal — every method, argument and outcome below is taken from
/// the contract, and wiring it is one class rather than a negotiation.
///
/// What is still missing is the same thing `R-01` has blocked since AUTH-1: every
/// `/api/v1` route authenticates by cookie, and a native client cannot hold one. So the
/// shipped implementation refuses.
abstract interface class MfaClient {
  /// `GET /email/mfa/status`.
  Future<MfaStatus> status();

  /// `POST /email/mfa/request`.
  ///
  /// With [resend] false (no body) the server reuses the live code and **sends no email**:
  /// it already emailed one when the session was created. With [resend] true it issues and
  /// emails a fresh code, and answers `429` before the resend cooldown is over.
  ///
  /// Throws a [QFailure] if the server refuses. A refusal is usually the resend window
  /// (`429`), which the UI must show as a wait rather than as an error.
  Future<MfaChallenge> requestCode({bool resend = false});

  /// `POST /email/mfa/verify`.
  ///
  /// Returns `null` on success, or the reason it failed. **Failures are values, not
  /// exceptions**: a wrong code is the expected path through this screen — most people
  /// mistype at least once — and routing the ordinary case through the error surface
  /// would show a user who fat-fingered a digit the same treatment as a server outage.
  Future<MfaFailure?> verify(String code);

  /// `GET /email/mfa/preference`.
  Future<bool> preference();

  /// `POST /email/mfa/preference` — SET-1 owns the screen; this is the call.
  Future<bool> setPreference({required bool enabled});
}

/// The shipped implementation: refuses rather than pretending.
///
/// [status] refuses too, deliberately. Returning `enabled: false` would be the convenient
/// answer and would silently wave every user past a challenge the server may be waiting
/// for — a security control disabled by a stub.
class UnavailableMfaClient implements MfaClient {
  const UnavailableMfaClient();

  @override
  Future<MfaStatus> status() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<MfaChallenge> requestCode({bool resend = false}) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<MfaFailure?> verify(String code) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<bool> preference() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<bool> setPreference({required bool enabled}) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
