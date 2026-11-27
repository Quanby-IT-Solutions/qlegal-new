import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';

/// Certified true copies and void requests (NPR-6).
///
/// **The whole post-notarization lifecycle mobile had none of.** Web has had these routes
/// since the CTC work landed; the phone could show a finished document and nothing else —
/// no way to ask for a certified copy, resolve its fee, pay it, or ask for an entry to be
/// voided.
abstract interface class CertifiedCopyClient {
  /// `GET /signed/documents` — the client's finished documents and where each lifecycle
  /// has got to.
  ///
  /// **The row, not a guess.** Everything the surface offers — whether a copy may be
  /// asked for, what it costs, whether the entry can be voided, which registry entry the
  /// compliance form must name — is on this payload. A document with no row here is one
  /// the server is not offering the lifecycle for.
  Future<List<SignedDocumentRecord>> documents();

  /// `POST /signed/documents/certified-true-copy`.
  ///
  /// The signature image is a data URL the server bounds at 600 KB; the compliance answers
  /// are the requester's own. Returns the created request so the caller reads its state
  /// from the server rather than assuming one.
  Future<CertifiedCopyRequest?> request({
    required String appointmentId,
    required String documentFileId,
    required String requesterAddress,
    required String signatureImageData,
    required CtcComplianceForm compliance,
  });

  /// `GET /signed/ctc/{requestId}/payment` — fee, breakdown, wallet balance, paid state.
  Future<CertifiedCopyRequest?> paymentStatus(String requestId);

  /// `POST /signed/ctc/{requestId}/payment` — starts AltPayNet checkout.
  ///
  /// **A repeat call is a refresh, not a second charge.** The server keys the intent to the
  /// request and holds a partial unique index limiting it to one succeeded CTC payment, so
  /// an interrupted response is reconciled by reading [paymentStatus] again rather than by
  /// retrying blind. Returns the status the server now holds, including the `checkoutUrl`
  /// to hand the client to.
  ///
  /// Replaced `POST /signed/ctc/{requestId}/payment/wallet`, which was removed with the
  /// client wallet path.
  Future<CertifiedCopyRequest?> startPayment(
    String requestId, {
    String? optionCode,
  });

  /// `POST /signed/documents/void-request`.
  Future<void> requestVoid({
    required String appointmentId,
    required String documentFileId,
    required String reason,
  });
}

class HttpCertifiedCopyClient implements CertifiedCopyClient {
  const HttpCertifiedCopyClient(this._dio);

  final Dio _dio;

  static String get documentsEndpoint =>
      '${ApiConstants.versionedUrl}/signed/documents';

  static String get requestEndpoint =>
      '${ApiConstants.versionedUrl}/signed/documents/certified-true-copy';

  static String get voidEndpoint =>
      '${ApiConstants.versionedUrl}/signed/documents/void-request';

  static String paymentEndpoint(String requestId) =>
      '${ApiConstants.versionedUrl}/signed/ctc/$requestId/payment';

  @override
  Future<List<SignedDocumentRecord>> documents() async {
    final Response<Object?> response = await _dio.get<Object?>(
      documentsEndpoint,
    );
    return rowsFrom(response.data);
  }

  /// Reads the list, discarding rows this build cannot address.
  ///
  /// **A row that is dropped is dropped silently and completely.** It is not rendered as
  /// a document with no actions: the pair of ids is what every route in the lifecycle is
  /// addressed by, and a row missing one of them could only produce controls that fail.
  @visibleForTesting
  static List<SignedDocumentRecord> rowsFrom(Object? body) {
    if (body is! List<Object?>) return const <SignedDocumentRecord>[];
    return <SignedDocumentRecord>[
      for (final Object? row in body)
        if (row is Map<String, Object?>)
          if (SignedDocumentRecord.fromJson(row)
              case final SignedDocumentRecord r)
            r,
    ];
  }

  @override
  Future<CertifiedCopyRequest?> request({
    required String appointmentId,
    required String documentFileId,
    required String requesterAddress,
    required String signatureImageData,
    required CtcComplianceForm compliance,
  }) async {
    // **Refused here, in terms the form can explain.** A server validation error naming
    // `lawEnforcementNotes` is not something a person reading a form can act on, and the
    // signature bound is the contract's own.
    if (!compliance.isComplete) {
      throw FailureMapper.of(FailureKind.validation);
    }
    if (!isAcceptableSignature(signatureImageData)) {
      throw FailureMapper.of(FailureKind.validation);
    }
    final String address = requesterAddress.trim();
    if (address.isEmpty || address.length > 1000) {
      throw FailureMapper.of(FailureKind.validation);
    }

    final Response<Object?> response = await _dio.post<Object?>(
      requestEndpoint,
      data: <String, Object?>{
        'appointmentId': appointmentId,
        'documentFileId': documentFileId,
        'requesterAddress': address,
        'signatureImageData': signatureImageData,
        'enbCompliance': compliance.toJson(),
      },
    );
    return _requestFrom(response.data);
  }

  @override
  Future<CertifiedCopyRequest?> paymentStatus(String requestId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      paymentEndpoint(requestId),
    );
    return _paymentFrom(response.data, requestId: requestId);
  }

  @override
  Future<CertifiedCopyRequest?> startPayment(
    String requestId, {
    String? optionCode,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      paymentEndpoint(requestId),
      data: <String, Object?>{'paymentOptionCode': ?optionCode},
    );
    return _paymentFrom(response.data, requestId: requestId);
  }

  @override
  Future<void> requestVoid({
    required String appointmentId,
    required String documentFileId,
    required String reason,
  }) async {
    if (!VoidRequest.isAcceptableReason(reason)) {
      throw FailureMapper.of(FailureKind.validation);
    }
    await _dio.post<Object?>(
      voidEndpoint,
      data: <String, Object?>{
        'appointmentId': appointmentId,
        'documentFileId': documentFileId,
        'reason': reason.trim(),
      },
    );
  }

  /// The contract's bound on the signature: a data URL, 32..600,000 characters.
  ///
  /// Checked before the upload rather than after: a signature that is too large is a
  /// refusal the client can explain, and sending it spends the user's data to be told so.
  @visibleForTesting
  static bool isAcceptableSignature(String value) =>
      value.startsWith('data:image/') &&
      value.length >= 32 &&
      value.length <= 600000;

  static CertifiedCopyRequest? _requestFrom(Object? body) {
    if (body is! Map<String, Object?>) return null;
    final Object? nested = body['ctcRequest'];
    return CertifiedCopyRequest.fromJson(
      nested is Map<String, Object?> ? nested : body,
    );
  }

  /// Reads the payment route's shape onto the same value.
  ///
  /// **`CtcPaymentStatusSchema` names its fields differently from the signed-document
  /// row** — `paid` rather than `paymentPaid`, `required` rather than `paymentRequired` —
  /// and it carries no outcome at all. Mapping it here keeps one value object for the
  /// client instead of two that would have to be reconciled at every call site.
  @visibleForTesting
  static CertifiedCopyRequest? paymentForTest(
    Object? body, {
    required String requestId,
  }) => _paymentFrom(body, requestId: requestId);

  static CertifiedCopyRequest? _paymentFrom(
    Object? body, {
    required String requestId,
  }) {
    if (body is! Map<String, Object?>) return null;
    final Object? fee = body['quotedFeePhp'];
    final Object? sentAt = body['quoteSentAt'];
    final Object? invoice = body['einvoice'];
    return CertifiedCopyRequest(
      id: (body['requestId'] as String?) ?? requestId,
      // The payment route reports money, not the ENP's decision. `pending` is the only
      // outcome consistent with being asked to pay — a granted request is not billed.
      outcome: CtcOutcome.fromWire(body['outcome']) ?? CtcOutcome.pending,
      quotedFeePhp: fee is num ? fee.toInt() : null,
      quoteSentAt: sentAt is String ? DateTime.tryParse(sentAt) : null,
      // `quotePending` true means the ENP has not priced it, whatever else is set.
      paymentRequired: body['required'] == true && body['quotePending'] != true,
      paymentPaid: body['paid'] == true,
      checkoutUrl: body['checkoutUrl'] as String?,
      einvoiceEnabled: body['einvoiceEnabled'] == true,
      einvoiceReferenceNo: invoice is Map<String, Object?>
          ? invoice['referenceNo'] as String?
          : null,
      einvoiceIssuing:
          invoice is Map<String, Object?> && invoice['issuing'] == true,
    );
  }
}

/// Used where the lifecycle must not be offered.
class UnavailableCertifiedCopyClient implements CertifiedCopyClient {
  const UnavailableCertifiedCopyClient();

  /// **Empty, not a throw.** The list is what decides whether the surface appears at all,
  /// and "no rows" is the honest reading of a lifecycle that is not wired — an error
  /// would put a failure panel on a document the user opened to read.
  @override
  Future<List<SignedDocumentRecord>> documents() async =>
      const <SignedDocumentRecord>[];

  @override
  Future<CertifiedCopyRequest?> request({
    required String appointmentId,
    required String documentFileId,
    required String requesterAddress,
    required String signatureImageData,
    required CtcComplianceForm compliance,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<CertifiedCopyRequest?> paymentStatus(String requestId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<CertifiedCopyRequest?> startPayment(
    String requestId, {
    String? optionCode,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> requestVoid({
    required String appointmentId,
    required String documentFileId,
    required String reason,
  }) async => throw FailureMapper.of(FailureKind.unknown);
}
