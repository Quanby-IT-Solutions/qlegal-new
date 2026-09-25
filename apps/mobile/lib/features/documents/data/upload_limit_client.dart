import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';

/// The aggregate upload cap and its paid upgrades (NPR-1).
///
/// **Its own transport, not another method on the request client.** The cap belongs to the
/// *client*, not to any one request: it is read before a request exists, and the payment it
/// sells is consumed by whichever request is submitted next. Folding it into
/// `RequestClient` would tie a per-account fact to a per-request object.
abstract interface class UploadLimitClient {
  /// `GET /document-review-requests/upload-limit/payment-status`.
  Future<UploadLimitStatus> status();

  /// `POST /document-review-requests/upload-limit/pay-with-wallet`.
  ///
  /// Returns the status the server reports *after* the debit, so the caller reads the
  /// succeeded intent from the server rather than assuming the call implies one.
  Future<UploadLimitStatus> payWithWallet({required int targetLimitMb});
}

class HttpUploadLimitClient implements UploadLimitClient {
  const HttpUploadLimitClient(this._dio);

  final Dio _dio;

  static String get statusEndpoint =>
      '${ApiConstants.versionedUrl}/document-review-requests/upload-limit/payment-status';
  static String get walletEndpoint =>
      '${ApiConstants.versionedUrl}/document-review-requests/upload-limit/pay-with-wallet';

  @override
  Future<UploadLimitStatus> status() async {
    final Response<Object?> response = await _dio.get<Object?>(statusEndpoint);
    return _parse(response.data);
  }

  @override
  Future<UploadLimitStatus> payWithWallet({required int targetLimitMb}) async {
    final Response<Object?> response = await _dio.post<Object?>(
      walletEndpoint,
      data: <String, Object?>{'targetLimitMb': targetLimitMb},
    );
    return _parse(response.data);
  }

  /// **A 2xx that is not a status is a failure, not an empty cap.**
  ///
  /// Reading an unparseable body as "no limit configured" would let an oversized upload
  /// through to a server that refuses it; reading it as "nothing was paid" after a debit
  /// would hide a payment the user has made. Either way the honest answer is that the
  /// server did not say.
  UploadLimitStatus _parse(Object? body) {
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    return UploadLimitStatus.fromJson(body);
  }
}
