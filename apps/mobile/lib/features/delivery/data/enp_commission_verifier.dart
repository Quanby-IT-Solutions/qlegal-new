import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/features/delivery/domain/enp_commission_status.dart';

/// Checks a notary's commission against the registry.
///
/// The second check a sealed instrument offers: the document QR answers "is this act
/// real", and the seal's own `quanby_url` QR answers "is the person who performed it
/// commissioned". Web has had this since the commission-verification page shipped; this is
/// the seam behind its mobile half.
abstract interface class EnpCommissionVerifier {
  Future<EnpCommissionStatus> lookup(EnpCommissionRef ref);
}

/// The shipped implementation — **a real one**.
///
/// `GET /verify/enp-commission` carries `@AllowAnonymous()` and is declared with no
/// security, exactly like `POST /verify/document`, so `R-01` does not reach it: a client
/// holding a printed document is not signed in, and requiring a session would make the QR
/// on the page undecodable by the person it is printed for.
class HttpEnpCommissionVerifier implements EnpCommissionVerifier {
  const HttpEnpCommissionVerifier(this._dio);

  final Dio _dio;

  static String get endpoint =>
      '${ApiConstants.versionedUrl}/verify/enp-commission';

  @override
  Future<EnpCommissionStatus> lookup(EnpCommissionRef ref) async {
    final String commission = ref.commissionNo.trim();
    final String roll = ref.rollNo.trim();
    // The server answers `400` for either one missing. Asking anyway would spend one of a
    // rate-limited allowance of requests to be told what is already known here.
    if (commission.isEmpty || roll.isEmpty) {
      return const EnpCommissionStatus.couldNotCheck();
    }

    try {
      final Response<Object?> response = await _dio.get<Object?>(
        endpoint,
        queryParameters: <String, String>{
          // The parameter names the controller reads — `@Query("commission")` and
          // `@Query("roll")`. Not `commissionNo`/`rollNo`, which are what the *response*
          // calls them.
          'commission': commission,
          'roll': roll,
        },
      );
      final Object? body = response.data;
      if (body is! Map<String, Object?>) {
        // A 200 whose body we cannot read says nothing about the commission.
        return const EnpCommissionStatus.couldNotCheck();
      }
      return EnpCommissionStatus.fromJson(body);
    } on QFailure {
      // **Every transport failure is `couldNotCheck`, never `notFound`.** The route shares
      // `VERIFY_DOCUMENT_RATE_LIMIT_PER_IP` and answers `429` with a retry window, so a
      // user who checked twice must not be told the notary standing in front of them holds
      // no commission because they were quick. This is `WN-054`'s lesson applied to the
      // person rather than the document, and the stakes are higher: the document-side
      // mistake impugns a file, this one would impugn a professional.
      return const EnpCommissionStatus.couldNotCheck();
    } on Object {
      return const EnpCommissionStatus.couldNotCheck();
    }
  }
}

/// Used in tests and anywhere a real check must not be made.
///
/// Answers `couldNotCheck` rather than throwing, for the same reason
/// [UnavailableDocumentVerifier] does: to the screen above it, a refusal and a negative
/// verdict would be indistinguishable, and only one of them is true.
class UnavailableEnpCommissionVerifier implements EnpCommissionVerifier {
  const UnavailableEnpCommissionVerifier();

  @override
  Future<EnpCommissionStatus> lookup(EnpCommissionRef ref) async =>
      const EnpCommissionStatus.couldNotCheck();
}
