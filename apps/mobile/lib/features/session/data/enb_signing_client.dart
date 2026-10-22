/// The notarial book entry — the half of notarisation the app never had (`WN-218`).
///
/// **Signing the document is not the end of the act.** Under Rule §4 the parties also sign
/// the Electronic Notarial Book entry, and the server will not let the notary end the
/// session until they have: `canEndSession` is false while any assigned principal still
/// owes a book signature. The mobile app implemented document signing and stopped there,
/// so a signer on a phone could complete the visible step and still leave the notary
/// unable to close the appointment, with nothing on screen explaining why.
///
/// This is the client for `/sessions/meetings/{id}/enb-signing`.
library;

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// The wording a signer acknowledges when they sign the book entry.
///
/// **Transcribed verbatim from `apps/web`'s `EnbSigningModal`, and deliberately not in the
/// LOC-1 catalogue.** Two reasons, and the second is the one that matters:
///
///  1. It is submitted as `signatureAcknowledgment` — it *is* the record, not a label
///     describing the record. Both clients must file the same sentence or the notarial
///     book holds two different acknowledgements for the same act.
///  2. The catalogue is pseudo-localised by `pnpm l10n:pseudo` on every locale sweep. A
///     legal acknowledgement drawn from it would be sent to the server as
///     `«Î áçķñôŵļéðğé ţĥáţ…»` on a pseudo build, and stored as the signer's own words.
///
/// A translated *reading* of this statement is a real requirement and is owed; it needs
/// approved Filipino wording from whoever is accountable for the act, and until that
/// exists the honest thing is to show the sentence that will actually be filed.
abstract final class EnbAcknowledgment {
  /// `ENB_ACK_TEXT` in `apps/web/features/appointments/components/meeting/dialogs/enb-signing-modal.tsx`.
  static const String text =
      'I acknowledge that the foregoing entry in the Electronic Notarial Book '
      'is true and correct, and I electronically sign this entry through the '
      'Electronic Notarization Facility (ENF).';

  /// `IEN_ATTESTATION_CHECKBOX_LABEL` in `@repo/contracts`.
  static const String checkboxLabel =
      'I have read and acknowledge the foregoing statement.';
}

/// Whether the book-signing phase has been opened, and whether it is over.
enum EnbPhase {
  /// The notary has not opened book signing. Nothing is owed yet.
  notStarted,

  /// Open. Entries may be pending for this signer.
  active,

  /// Every entry is signed.
  completed;

  static EnbPhase fromJson(Object? raw) => switch (raw) {
    'active' => EnbPhase.active,
    'completed' => EnbPhase.completed,
    _ => EnbPhase.notStarted,
  };
}

/// One book entry awaiting this signer's signature.
class EnbSignatureRequest {
  const EnbSignatureRequest({
    required this.id,
    required this.signerRole,
    required this.signerName,
    required this.entryNumber,
    required this.documentTitle,
  });

  final String id;

  /// `principal` | `witness`.
  final String signerRole;

  final String signerName;

  /// The book's own entry number for this act.
  final String entryNumber;

  final String documentTitle;

  bool get isWitness => signerRole == 'witness';

  static EnbSignatureRequest fromJson(Map<String, Object?> json) =>
      EnbSignatureRequest(
        id: json['id'] as String? ?? '',
        signerRole: json['signerRole'] as String? ?? '',
        signerName: json['signerName'] as String? ?? '',
        entryNumber: json['entryNumber'] as String? ?? '',
        documentTitle: json['documentTitle'] as String? ?? '',
      );
}

/// The book-signing phase as the server sees it, for this signer.
class EnbSigningStatus {
  const EnbSigningStatus({
    required this.phase,
    required this.myPending,
    required this.usesProviderSignature,
    this.requiresPresence = false,
  });

  const EnbSigningStatus.notStarted()
    : phase = EnbPhase.notStarted,
      myPending = const <EnbSignatureRequest>[],
      usesProviderSignature = false,
      requiresPresence = false;

  final EnbPhase phase;

  /// **Entries owed by the current user, and nobody else.**
  ///
  /// The server empties this until the user has finished every document signature they
  /// owe — see `hasUserCompletedAllDocumentSignatures`. So a non-empty list is itself the
  /// statement "document signing is done, the book is what remains", and the app does not
  /// need to sequence the two phases itself.
  final List<EnbSignatureRequest> myPending;

  /// Whether the server takes the signature image from the signing provider rather than
  /// from a pad.
  ///
  /// True for live IEN/REN, where the party already signed on DocuSign and reusing that
  /// mark is what keeps one signature behind one act. False for pre-signed, where the
  /// parties never touched the provider and the pad is the only signature there is.
  /// **Sending a pad image when this is true is not merely redundant — the server ignores
  /// it and substitutes the provider's**, so drawing one would be theatre.
  final bool usesProviderSignature;

  /// Pre-signed in-person: before signing the pending entries the signer passes today's
  /// liveness and the location check near the notary again (`myPendingRequiresPresence`).
  /// The server refuses the sign call without an open gate, so this decides whether the
  /// page runs the check before it shows the pad.
  final bool requiresPresence;

  bool get hasWork => myPending.isNotEmpty;

  /// Whether [requestId] still waits on this signer.
  ///
  /// False once a sign call for it has landed. That is how a sign that timed out on the
  /// phone but reached the server is told apart from one that genuinely failed: its retry
  /// is refused ("Session is no longer active"), and only the status says why.
  bool owes(String requestId) =>
      myPending.any((EnbSignatureRequest request) => request.id == requestId);

  /// Signing one entry signs every entry this user owes.
  ///
  /// The server loops over the signer's whole pending set, so one acknowledgement covers
  /// all of them. Worth surfacing: a signer with three documents should be told that once,
  /// not asked three times.
  bool get coversMultipleEntries => myPending.length > 1;

  static EnbSigningStatus fromJson(Map<String, Object?> json) {
    final Object? pending = json['myPending'];
    return EnbSigningStatus(
      phase: EnbPhase.fromJson(json['status']),
      myPending: <EnbSignatureRequest>[
        if (pending is List)
          for (final Object? row in pending)
            if (row is Map<String, Object?>) EnbSignatureRequest.fromJson(row),
      ],
      usesProviderSignature:
          json['ienLiveUsesDoconchainPrincipalSignature'] == true,
      requiresPresence: json['myPendingRequiresPresence'] == true,
    );
  }
}

/// Reading and signing the notarial book entry.
abstract interface class EnbSigningClient {
  /// What the book phase owes this signer right now.
  Future<EnbSigningStatus> status(String meetingId);

  /// Signs the entry, and with it every other entry this signer owes.
  ///
  /// [signatureImageData] is a PNG data URL and is **required unless**
  /// [EnbSigningStatus.usesProviderSignature] — the server refuses with "Signature image
  /// is required to sign the notarial book entry" otherwise.
  ///
  /// Throws whatever the shell made of a refusal, and catches nothing itself (FND-6).
  Future<EnbSigningStatus> sign({
    required String meetingId,
    required String requestId,
    required String acknowledgment,
    String? signatureImageData,
  });
}

/// The shipped client.
class HttpEnbSigningClient implements EnbSigningClient {
  const HttpEnbSigningClient(this._dio);

  final Dio _dio;

  /// `GET /sessions/meetings/{id}/enb-signing`.
  static String statusEndpoint(String meetingId) =>
      '${ApiConstants.versionedUrl}/sessions/meetings/$meetingId/enb-signing';

  /// `POST /sessions/meetings/{id}/enb-signing/sign`.
  static String signEndpoint(String meetingId) =>
      '${ApiConstants.versionedUrl}/sessions/meetings/$meetingId'
      '/enb-signing/sign';

  @override
  Future<EnbSigningStatus> status(String meetingId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      statusEndpoint(meetingId),
      queryParameters: <String, Object?>{'meetingId': meetingId},
    );
    return _read(response.data);
  }

  @override
  Future<EnbSigningStatus> sign({
    required String meetingId,
    required String requestId,
    required String acknowledgment,
    String? signatureImageData,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      signEndpoint(meetingId),
      data: <String, Object?>{
        'meetingId': meetingId,
        'requestId': requestId,
        'signatureAcknowledgment': acknowledgment,
        // Omitted rather than sent null. `SignMeetingEnbEntryInputSchema` makes the field
        // optional but validates its shape when present, so a null would be rejected
        // where an absence is accepted.
        if (signatureImageData != null && signatureImageData.isNotEmpty)
          'signatureImageData': signatureImageData,
      },
    );
    final Object? body = response.data;
    final Object? status = body is Map<String, Object?> ? body['status'] : null;
    // The response wraps the fresh status in `status`; falling back to the whole body
    // keeps this working if it is ever answered bare.
    return _read(status ?? body);
  }

  /// Reads a status out of whichever envelope it arrived in.
  static EnbSigningStatus _read(Object? body) {
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    final Object? inner = body['data'];
    return EnbSigningStatus.fromJson(
      inner is Map<String, Object?> ? inner : body,
    );
  }
}

/// Used where the book phase must not be offered.
class UnavailableEnbSigningClient implements EnbSigningClient {
  const UnavailableEnbSigningClient();

  @override
  Future<EnbSigningStatus> status(String meetingId) async =>
      const EnbSigningStatus.notStarted();

  @override
  Future<EnbSigningStatus> sign({
    required String meetingId,
    required String requestId,
    required String acknowledgment,
    String? signatureImageData,
  }) async => throw FailureMapper.of(FailureKind.unknown);
}
