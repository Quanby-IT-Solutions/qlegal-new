import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';

/// What the server says about signing this document (`WN-209`).
class SigningStep {
  const SigningStep({
    required this.signUrl,
    required this.attestationRequired,
    required this.attestationComplete,
  });

  const SigningStep.unavailable()
    : signUrl = null,
      attestationRequired = true,
      attestationComplete = false;

  /// DocOnChain's signing page. **Null until the acknowledgement is recorded** — the
  /// server's own summary says the URL is resolved *after the signer has acknowledged*.
  final String? signUrl;

  /// Whether this act requires the signer to acknowledge a statement first.
  final bool attestationRequired;
  final bool attestationComplete;

  /// Whether the acknowledgement still stands between the user and signing.
  bool get needsAcknowledgement => attestationRequired && !attestationComplete;

  bool get canOpen => (signUrl ?? '').isNotEmpty;

  static SigningStep fromJson(Map<String, Object?> json) => SigningStep(
    signUrl: json['signDocumentUrl'] as String?,
    // Unreadable reads as "required and not done": the failure that matters is letting
    // someone sign a notarial instrument without the statement they must acknowledge.
    attestationRequired: json['attestationRequired'] != false,
    attestationComplete: json['attestationComplete'] == true,
  );
}

/// The words the signer is asked to acknowledge.
///
/// **Fetched, never written here.** The acknowledgement is the record of intent in a
/// notarial act; its wording belongs to whoever is accountable for the act, and the server
/// holds it per notarisation type, session mode, signing mode and role. Composing a
/// sentence in the client would put words in a signer's mouth that nobody approved.
class AttestationText {
  const AttestationText({required this.content, required this.role});

  final String content;
  final String role;
}

/// Signing a notarised document, end to end (IEN).
abstract interface class IenSigningClient {
  /// The acknowledgement wording for this appointment's act, or null if none matches.
  Future<AttestationText?> attestationFor({
    required String notarisationType,
    required String sessionMode,
    String role = 'principal',
  });

  /// Records the acknowledgement. The server refuses anything but a true.
  Future<void> acknowledge({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  });

  /// Asks where to sign. Returns a null [SigningStep.signUrl] while the acknowledgement
  /// is outstanding.
  Future<SigningStep> resolve({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  });
}

/// The shipped client.
class HttpIenSigningClient implements IenSigningClient {
  const HttpIenSigningClient(this._dio);

  final Dio _dio;

  static String get templatesEndpoint =>
      '${ApiConstants.versionedUrl}/ien-attestations/templates';
  static String attestationEndpoint(String appointmentId) =>
      '${ApiConstants.versionedUrl}/appointments/$appointmentId/ien-attestation';
  static String signUrlEndpoint(String appointmentId) =>
      '${ApiConstants.versionedUrl}/appointments/$appointmentId/ien-sign-url';

  @override
  Future<AttestationText?> attestationFor({
    required String notarisationType,
    required String sessionMode,
    String role = 'principal',
  }) async {
    final Response<Object?> response = await _dio.get<Object?>(
      templatesEndpoint,
    );
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?>
        ? body['items'] ?? body['data'] ?? body['templates']
        : body;
    if (rows is! List) return null;

    for (final Object? row in rows) {
      if (row is! Map<String, Object?>) continue;
      // Matched on the act, the setting and who is signing. `signingMode` is deliberately
      // not part of the match: the server may hold more than one, and showing the right
      // act's words matters more than picking between two spellings of the same act.
      if (row['role'] != role) continue;
      if (row['notarizationType'] != notarisationType) continue;
      if (row['sessionMode'] != sessionMode) continue;
      final Object? content = row['content'];
      if (content is String && content.trim().isNotEmpty) {
        return AttestationText(content: content.trim(), role: role);
      }
    }
    return null;
  }

  @override
  Future<void> acknowledge({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  }) async {
    await _dio.post<Object?>(
      attestationEndpoint(appointmentId),
      data: <String, Object?>{
        'documentFileId': documentFileId,
        'role': role,
        // The contract is `z.literal(true)`. Nothing else is an acknowledgement.
        'acknowledged': true,
      },
    );
  }

  @override
  Future<SigningStep> resolve({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  }) async {
    final Response<Object?> response = await _dio.get<Object?>(
      signUrlEndpoint(appointmentId),
      queryParameters: <String, Object?>{
        'documentFileId': documentFileId,
        'role': role,
      },
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) return const SigningStep.unavailable();
    return SigningStep.fromJson(body);
  }
}

/// Used where signing must not be offered.
class UnavailableIenSigningClient implements IenSigningClient {
  const UnavailableIenSigningClient();

  @override
  Future<AttestationText?> attestationFor({
    required String notarisationType,
    required String sessionMode,
    String role = 'principal',
  }) async => null;

  @override
  Future<void> acknowledge({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  }) async {}

  @override
  Future<SigningStep> resolve({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  }) async => const SigningStep.unavailable();
}

/// What the appointment says about signing (`WN-209`).
class AppointmentSigning {
  const AppointmentSigning({
    required this.isActive,
    required this.notarisationType,
    required this.sessionMode,
    this.documentFileId,
  });

  /// `enb_signing_status == 'active'` — the notary has started, and is waiting.
  final bool isActive;

  /// The two keys the acknowledgement wording is filed under, server-side.
  final String notarisationType;
  final String sessionMode;

  /// The first booked document. Null when the appointment carries none, which is a
  /// session with nothing to sign rather than an error.
  final String? documentFileId;
}

/// Reads one appointment, for the two things signing needs from it.
abstract interface class IenSigningReader {
  Future<AppointmentSigning> read(String appointmentId);
}

/// The shipped reader.
class HttpIenSigningReader implements IenSigningReader {
  const HttpIenSigningReader(this._dio);

  final Dio _dio;

  static String endpoint(String id) =>
      '${ApiConstants.versionedUrl}/appointments/$id';

  @override
  Future<AppointmentSigning> read(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      endpoint(appointmentId),
    );
    final Object? body = response.data;
    final Map<String, Object?> row = body is Map<String, Object?>
        ? (body['data'] as Map<String, Object?>? ?? body)
        : const <String, Object?>{};

    String? documentFileId;
    final Object? documents = row['bookingDocuments'];
    if (documents is List) {
      for (final Object? d in documents) {
        if (d is Map<String, Object?> && d['fileObjectId'] is String) {
          documentFileId = d['fileObjectId'] as String;
          break;
        }
      }
    }

    return AppointmentSigning(
      // Anything other than an explicit `active` is not started. The failure worth
      // avoiding is offering to sign a document the notary has not opened.
      isActive: row['enbSigningStatus'] == 'active',
      notarisationType: row['notarizationType'] as String? ?? '',
      sessionMode: row['sessionMode'] as String? ?? '',
      documentFileId: documentFileId,
    );
  }
}

/// Used where signing must not be offered.
class UnavailableIenSigningReader implements IenSigningReader {
  const UnavailableIenSigningReader();

  @override
  Future<AppointmentSigning> read(String appointmentId) async =>
      const AppointmentSigning(
        isActive: false,
        notarisationType: '',
        sessionMode: '',
      );
}
