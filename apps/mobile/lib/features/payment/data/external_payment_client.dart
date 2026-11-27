import 'dart:io';

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/request/data/request_client.dart';

/// The two writes behind "Submit proof of payment" for a quote the notary asked to be paid
/// directly (GCash, Maya, bank transfer).
///
/// Reading the status is not here: it is the same `GET .../booking-quote/payment` that
/// [RequestClient.quotePaymentStatus] already makes, and a second copy of that read would be
/// a second place for the parsing to drift.
///
/// **Both are POSTs and so are never auto-retried** by the transport. A repeat is the
/// user's decision, and the server refuses a second proof while the first is waiting.
abstract interface class ExternalPaymentClient {
  /// Uploads the receipt and returns its `fileObjectId`.
  Future<String> uploadProof(String appointmentId, ChosenDocument file);

  /// Attaches an uploaded receipt and the payment's reference number to the quote, and
  /// returns the status as the server now sees it.
  Future<QuotePayment> submitProof(
    String appointmentId, {
    required String proofFileObjectId,
    required String referenceNo,
  });

  /// What the quote says beyond the charge, from `GET /appointments/{id}` (the payment
  /// payload carries neither):
  ///
  /// * `expiresAt` — when the server cancels it if still unpaid (FLOW-3), or null once it
  ///   no longer waits for payment;
  /// * `secretaryContact` — who to contact after paying (FLOW-6), or null.
  Future<({DateTime? expiresAt, String? secretaryContact})> quoteTerms(
    String appointmentId,
  );
}

/// The shipped transport.
///
/// Both routes sit under the same versioned prefix as every other call: the upload is
/// `POST /files/quote-payment-proof-upload` beside `files/for-open-upload`, and the
/// submission is `POST /appointments/{id}/booking-quote/external-payment/proof` beside
/// `booking-quote/payment`.
class HttpExternalPaymentClient implements ExternalPaymentClient {
  const HttpExternalPaymentClient(this._dio);

  final Dio _dio;

  static String get uploadEndpoint =>
      '${ApiConstants.versionedUrl}/files/quote-payment-proof-upload';

  static String proofEndpoint(String appointmentId) =>
      '${ApiConstants.versionedUrl}/appointments/$appointmentId'
      '/booking-quote/external-payment/proof';

  @override
  Future<String> uploadProof(String appointmentId, ChosenDocument file) async {
    if (!File(file.path).existsSync()) {
      // Android reclaims camera temp files; a missing file is an ordinary state.
      throw FailureMapper.of(FailureKind.notFound);
    }
    final FormData form = FormData.fromMap(<String, Object?>{
      'file': await MultipartFile.fromFile(
        file.path,
        filename: file.displayName,
        contentType: DioMediaType.parse(file.mimeType),
      ),
      'appointment_id': appointmentId,
    });
    final Response<Object?> response = await _dio.post<Object?>(
      uploadEndpoint,
      data: form,
    );
    final Object? body = response.data;
    final Object? id = body is Map<String, Object?>
        ? body['fileObjectId']
        : null;
    if (id is! String || id.isEmpty) {
      // A 2xx with no id leaves the receipt somewhere the app can never refer to.
      throw FailureMapper.of(FailureKind.server);
    }
    return id;
  }

  @override
  Future<QuotePayment> submitProof(
    String appointmentId, {
    required String proofFileObjectId,
    required String referenceNo,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      proofEndpoint(appointmentId),
      data: <String, Object?>{
        'proofFileObjectId': proofFileObjectId,
        'referenceNo': referenceNo,
      },
    );
    return HttpRequestClient.parsePayment(
      response.data,
      fallbackId: appointmentId,
    );
  }

  @override
  Future<({DateTime? expiresAt, String? secretaryContact})> quoteTerms(
    String appointmentId,
  ) async {
    final Response<Object?> response = await _dio.get<Object?>(
      '${ApiConstants.versionedUrl}/appointments/$appointmentId',
    );
    final Object? body = response.data;
    if (body is! Map) return (expiresAt: null, secretaryContact: null);
    return (
      expiresAt: _expiresAt(body),
      secretaryContact: secretaryContactOf(
        body['quoteSecretaryName'],
        body['quoteSecretaryPhone'],
      ),
    );
  }

  static DateTime? _expiresAt(Map<Object?, Object?> body) {
    if (body['status'] != 'quote_sent') return null;
    // `quoteExpiresAt` where the server sends it; the deployed staging read does not
    // (measured 10/27), so the same sum it makes: `quoteSentAt` plus the window.
    if (body['quoteExpiresAt'] case final String at) {
      return DateTime.tryParse(at);
    }
    if (body['quoteSentAt'] case final String sent) {
      return DateTime.tryParse(sent)?.add(quotePaymentWindow);
    }
    return null;
  }
}
