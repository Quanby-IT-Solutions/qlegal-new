import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/features/delivery/domain/verification_outcome.dart';

/// Checks a document against the notarial registry (DEL-1, FR-DEL-04, INT-07).
abstract interface class DocumentVerifier {
  /// Verifies by the DocOnChain vault code printed on the sealed PDF.
  Future<VerificationResult> verifyByCode(String code);
}

/// The shipped implementation — **a real one**.
///
/// `POST /verify/document` is declared `security: []` and the controller carries
/// `@AllowAnonymous()`, so `R-01` does not block it: no session cookie is involved. This is
/// the second genuinely reachable route in the app, after AUTH-3's password reset, and it
/// is the one that matters most here — FR-DEL-04's whole promise is that the reference can
/// be checked, and a refusing seam would have made that promise unkeepable.
class HttpDocumentVerifier implements DocumentVerifier {
  const HttpDocumentVerifier(this._dio);

  final Dio _dio;

  static String get endpoint => '${ApiConstants.versionedUrl}/verify/document';

  @override
  Future<VerificationResult> verifyByCode(String code) async {
    try {
      final Response<Object?> response = await _dio.post<Object?>(
        endpoint,
        data: <String, String>{'code': code.trim()},
      );
      final Object? body = response.data;
      if (body is! Map<String, Object?>) {
        // A 200 whose body we cannot read is not a negative verdict on the document.
        return const VerificationResult(
          outcome: VerificationOutcome.couldNotCheck,
        );
      }
      return VerificationResult.fromJson(body);
    } on QFailure {
      // **Every transport failure is `couldNotCheck`, never `notVerified`.** The route is
      // rate-limited per IP (429 with a retry window), and a user who checked twice must
      // not be told their deed is fraudulent because they were quick. FND-6 has already
      // classified the failure; the distinction that matters here is only "did the
      // registry answer", and it did not.
      return const VerificationResult(
        outcome: VerificationOutcome.couldNotCheck,
      );
    } on Object {
      return const VerificationResult(
        outcome: VerificationOutcome.couldNotCheck,
      );
    }
  }
}

/// Used in tests and anywhere a real check must not be made.
///
/// Reports `couldNotCheck` rather than throwing: this is the one seam in the app where a
/// refusal and a negative answer would be indistinguishable to the screen above it, and
/// `couldNotCheck` is the honest reading of "no verifier is wired".
class UnavailableDocumentVerifier implements DocumentVerifier {
  const UnavailableDocumentVerifier();

  @override
  Future<VerificationResult> verifyByCode(String code) async =>
      const VerificationResult(outcome: VerificationOutcome.couldNotCheck);
}
