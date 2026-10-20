import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// What the server said to an acceptance (SHIP-13).
enum TermsAcceptance {
  /// `users.termsAcceptedAt` is now set.
  accepted,

  /// The server refuses to record the acceptance until identity is verified.
  ///
  /// Not a failure to show: it is the first step of the web's "Before you enter the
  /// platform" flow, and the way forward is identity verification, then back to accept.
  identityRequired,
}

/// Records that the signed-in account accepted the Terms of Use and the Privacy Policy
/// (SHIP-13).
///
/// **Mobile never called this.** `users.termsAcceptedAt` is one timestamp and
/// `POST /profile/me/accept-terms` is its only writer; the web calls it from its platform
/// entry step, and once `PlatformEntryGuard` landed, an account made on a phone met
/// `403 Terms acceptance required` on every call, with no way to clear it.
///
/// Kept apart from `ProfileClient` so the profile reads and their many test doubles are
/// untouched by an unrelated write.
abstract interface class TermsAcceptanceClient {
  Future<TermsAcceptance> accept();
}

class HttpTermsAcceptanceClient implements TermsAcceptanceClient {
  const HttpTermsAcceptanceClient(this._dio);

  final Dio _dio;

  static String get endpoint =>
      '${ApiConstants.versionedUrl}/profile/me/accept-terms';

  @override
  Future<TermsAcceptance> accept() async {
    try {
      await _dio.post<Object?>(endpoint);
      return TermsAcceptance.accepted;
    } on Object catch (error) {
      // The shell has already mapped the refusal, and reading its body is the shell's job
      // (FR-GEN-05): this only asks which kind it came out as.
      if (failureOf(error)?.kind == FailureKind.identityUnverified) {
        return TermsAcceptance.identityRequired;
      }
      rethrow;
    }
  }
}

/// Used where an acceptance must not be sent.
class UnavailableTermsAcceptanceClient implements TermsAcceptanceClient {
  const UnavailableTermsAcceptanceClient();

  @override
  Future<TermsAcceptance> accept() async =>
      throw FailureMapper.of(FailureKind.unknown);
}
