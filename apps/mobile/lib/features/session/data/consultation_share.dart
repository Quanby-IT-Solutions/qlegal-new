import 'package:dio/dio.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/documents/data/document_picker.dart';

/// Why a shared document did not reach the session (CON-10).
///
/// One value per sentence the client is shown. **The server's own message is never shown**:
/// Drizzle replaces an error's message with the whole SQL statement and its bound
/// parameters, so a raw message can begin `Failed query:` and carry the caller's own data.
/// Every failure therefore resolves to one of these and the copy lives in the catalogue.
enum ConsultationShareFailure {
  /// The appointment is not `in_session` (`principalUpload` and
  /// `linkPrincipalMeetingDocument` both refuse it).
  notInSession,

  /// Over `SIGNABLE_DOCUMENT_MAX_BYTES` (25 MB): checked on the phone, and again when the
  /// server answers 413.
  tooLarge,

  /// The same file (sha256) is already attached to the session.
  duplicate,

  /// `FILE_UPLOAD_RATE_LIMIT_*`, HTTP 429.
  rateLimit,

  /// A type the server can neither store nor convert to PDF.
  unsupported,

  /// A `.doc`, which the converter route does not take.
  legacyWord,

  /// A zero-byte file.
  empty,

  /// The picker could not run (a denied permission, no camera).
  pickerUnavailable,

  /// Anything else.
  generic,
}

class ConsultationShareException implements Exception {
  const ConsultationShareException(this.failure);

  final ConsultationShareFailure failure;

  @override
  String toString() => 'ConsultationShareException($failure)';
}

/// One document type the consultation was booked with
/// (`GET /appointments/{id}/booked-document-types`).
class BookedDocumentType {
  const BookedDocumentType({required this.id, required this.name});

  final String id;
  final String name;
}

/// The booking client's in-session upload, over the route web uses.
///
/// **`principal-upload`, not the ENP's `linkMeetingDocument`** (CON-10, PAL-60): the server
/// stores the file and links it to the appointment in one call, for the booking client of
/// an `in_session` appointment. The earlier plan to wait for a client permission on the
/// ENP route was based on web failing with a 403; web never calls that route for a client.
class ConsultationShareClient {
  const ConsultationShareClient(this._dio);

  final Dio _dio;

  /// `SIGNABLE_DOCUMENT_MAX_BYTES` (`file-buckets.ts`), the cap for an
  /// `appointment_attachment`.
  static const int maxBytes = 25 * 1024 * 1024;

  /// What the server stores or converts to PDF for this purpose: the documents bucket
  /// allows PDF, Word and any `image/*`, and `CONVERTIBLE_MIMES` converts only JPEG and PNG
  /// among images (`files.service.ts`; `assertConvertibleImage` refuses the rest).
  static const Set<String> acceptedTypes = <String>{
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png',
  };

  static String _base(String appointmentId) =>
      '${ApiConstants.versionedUrl}/appointments/${Uri.encodeComponent(appointmentId)}';

  /// The types the consultation was booked with. Empty when none were.
  Future<List<BookedDocumentType>> bookedTypes(String appointmentId) async {
    try {
      final Response<Object?> response = await _dio.get<Object?>(
        '${_base(appointmentId)}/booked-document-types',
      );
      final Object? body = response.data;
      if (body is! List<Object?>) {
        throw const ConsultationShareException(
          ConsultationShareFailure.generic,
        );
      }
      return <BookedDocumentType>[
        for (final Object? row in body)
          if (row is Map<String, Object?>)
            if (row['id'] case final String id when id.isNotEmpty)
              BookedDocumentType(
                id: id,
                name: ((row['name'] as String?) ?? '').trim(),
              ),
      ];
    } on ConsultationShareException {
      rethrow;
    } on Object catch (error) {
      throw ConsultationShareException(_failureOf(error));
    }
  }

  /// Sends [file] into the session. [enpDocumentTypeId] is required exactly when the
  /// booking carries document types.
  Future<void> share(
    String appointmentId,
    ChosenDocument file, {
    String? enpDocumentTypeId,
    void Function(int sent, int total)? onProgress,
  }) async {
    final String name = nameOf(file);
    final FormData form = FormData.fromMap(<String, Object?>{
      'file': await MultipartFile.fromFile(
        file.path,
        filename: file.displayName,
        contentType: DioMediaType.parse(file.mimeType),
      ),
      'document_name': name,
      // Web sends the name here too (`uploadPrincipalMeetingDocumentFile` callers pass the
      // same string for both); the server resolves the real type from the booking.
      'document_type': name,
      'enp_document_type_id': ?enpDocumentTypeId,
    });
    try {
      await _dio.post<Object?>(
        '${_base(appointmentId)}/meeting-documents/principal-upload',
        data: form,
        onSendProgress: onProgress,
      );
    } on Object catch (error) {
      throw ConsultationShareException(_failureOf(error));
    }
  }

  /// The name the server records: the file's, trimmed, at most 255 characters, never blank
  /// (`document_name` is required by the route).
  static String nameOf(ChosenDocument file) {
    final String trimmed = file.displayName.trim();
    final String base = trimmed.isEmpty ? 'Document' : trimmed;
    return base.length > 255 ? base.substring(0, 255) : base;
  }

  /// Reads the failure from the status and the server's sentence, and **only** to choose a
  /// catalogue line: the sentence itself is dropped.
  static ConsultationShareFailure _failureOf(Object error) {
    if (error is! DioException) return ConsultationShareFailure.generic;
    final int? status = error.response?.statusCode;
    if (status == 429) return ConsultationShareFailure.rateLimit;
    if (status == 413) return ConsultationShareFailure.tooLarge;
    final String said = _messageOf(error.response?.data).toLowerCase();
    if (said.contains('already attached')) {
      return ConsultationShareFailure.duplicate;
    }
    if (said.contains('in session')) {
      return ConsultationShareFailure.notInSession;
    }
    if (said.contains('rate limit')) return ConsultationShareFailure.rateLimit;
    if (said.contains('limit for documents') ||
        said.contains('exceeds maximum size')) {
      return ConsultationShareFailure.tooLarge;
    }
    if (said.contains('is not allowed') ||
        said.contains("can't be turned into a document")) {
      return ConsultationShareFailure.unsupported;
    }
    return ConsultationShareFailure.generic;
  }

  /// The error body's sentence, from Nest (`message`, possibly a list), the oRPC envelope
  /// or the exception filter's `error.message`.
  static String _messageOf(Object? body) {
    if (body is! Map) return '';
    Object? message = body['message'];
    if (message == null && body['error'] is Map) {
      message = (body['error'] as Map)['message'];
    }
    if (message is List) return message.join(' ');
    return message is String ? message : '';
  }
}
