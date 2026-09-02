import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// What the server says about signing this document.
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

/// Opening the signer's own DocOnChain link for a meeting document (`WN-211`).
abstract interface class IenSigningClient {
  /// Asks for this signer's link.
  ///
  /// **Throws whatever the shell made of the refusal**, and catches nothing itself. FND-6
  /// keeps protocol-level errors inside `ShellInterceptor`, which maps them to a `QFailure`
  /// with copy somebody approved — a feature printing a server's raw sentence is how
  /// internals reach a user, however useful the sentence looked.
  Future<String> openSigningLink({
    required String meetingId,
    required String documentId,
    required String email,
  });
}

/// The shipped client.
class HttpIenSigningClient implements IenSigningClient {
  const HttpIenSigningClient(this._dio);

  final Dio _dio;

  /// `POST /sessions/meetings/{id}/documents/{doc}/initiate-signing`.
  ///
  /// **This is the endpoint the ENP's own screen uses**, which is the check `WN-210` says I
  /// failed to make: `resolveIenSignUrl` is a real route on a different flow, and reading
  /// its schema told me what it does but not whether it was the one.
  static String endpoint(String meetingId, String documentId) =>
      '${ApiConstants.versionedUrl}/sessions/meetings/$meetingId'
      '/documents/$documentId/initiate-signing';

  @override
  Future<String> openSigningLink({
    required String meetingId,
    required String documentId,
    required String email,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      endpoint(meetingId, documentId),
      data: <String, Object?>{
        'meetingId': meetingId,
        'documentId': documentId,
        // Validated against the account server-side — "Signing email must match your
        // account" — so this is a check, not a choice.
        'email': email,
      },
    );
    final Object? body = response.data;
    final Object? link = body is Map<String, Object?> ? body['link'] : null;
    if (link is! String || link.isEmpty) {
      // A 200 with no link is not a signing session. Refusing here beats handing the web
      // view an empty string and letting it show a blank page mid-act.
      throw FailureMapper.of(FailureKind.server);
    }
    return link;
  }
}

/// Used where signing must not be offered.
class UnavailableIenSigningClient implements IenSigningClient {
  const UnavailableIenSigningClient();

  @override
  Future<String> openSigningLink({
    required String meetingId,
    required String documentId,
    required String email,
  }) async => throw FailureMapper.of(FailureKind.unknown);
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

  /// The appointment, for the act it is and the setting it happens in.
  static String endpoint(String id) =>
      '${ApiConstants.versionedUrl}/appointments/$id';

  /// **Where the document actually is** (`WN-212`).
  ///
  /// `GET /appointments/{id}` answers `documentsCount` and no list; the files are on
  /// `/attachments`, which is what the ENP's own panel reads. I looked for a
  /// `bookingDocuments` array because the *list* schema names one, found nothing, and a
  /// silent catch turned that into "this session has no document" — so the button never
  /// appeared. The same mistake as `WN-210`, one field along: the contract told me what
  /// exists somewhere, not what this route returns.
  static String attachmentsEndpoint(String id) =>
      '${ApiConstants.versionedUrl}/appointments/$id/attachments';

  /// The first attachment's file id, from whatever shape `/attachments` answered in.
  ///
  /// **Extracted so a test can exercise it with real values** (`WN-212`). The version
  /// before this was checked by grepping the source for `fileObjectId`; changing the field
  /// the loop actually read left the string elsewhere in the file and the test passed with
  /// the app broken. Ninth check of this session that could not fail, and the same cure as
  /// `WN-204`'s: a decision worth guarding is a function, not a phrase.
  @visibleForTesting
  static String? firstFileObjectId(Object? rows) {
    if (rows is! List) return null;
    for (final Object? row in rows) {
      if (row is! Map<String, Object?>) continue;
      final Object? id = row['fileObjectId'];
      if (id is String && id.isNotEmpty) return id;
    }
    return null;
  }

  @override
  Future<AppointmentSigning> read(String appointmentId) async {
    final Response<Object?> appointment = await _dio.get<Object?>(
      endpoint(appointmentId),
    );
    final Object? body = appointment.data;
    final Map<String, Object?> row = body is Map<String, Object?>
        ? (body['data'] as Map<String, Object?>? ?? body)
        : const <String, Object?>{};

    final Response<Object?> attachments = await _dio.get<Object?>(
      attachmentsEndpoint(appointmentId),
    );
    final Object? files = attachments.data;
    final Object? rows = files is Map<String, Object?>
        ? files['items'] ?? files['data']
        : files;

    return AppointmentSigning(
      isActive: row['enbSigningStatus'] == 'active',
      notarisationType: row['notarizationType'] as String? ?? '',
      sessionMode: row['sessionMode'] as String? ?? '',
      documentFileId: firstFileObjectId(rows),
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
