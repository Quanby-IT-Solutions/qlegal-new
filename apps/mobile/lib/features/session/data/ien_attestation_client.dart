/// The acknowledgement a signer makes before signing (`WN-219`).
///
/// **This is the gate that stopped mobile completing a notarisation.**
/// `initiateMeetingSigning` calls `assertUserAttestationBeforeMeetingSign`, which refuses
/// with "Acknowledge the notarial certification before signing this document" unless the
/// signer has recorded their own attestation first. `requiresNotarialAttestation()` makes
/// that mandatory for every `kind: "standard"` appointment — which is every ordinary
/// notarial session, not an edge case — so the whole mainstream flow ended at a refusal
/// the app could show but never clear.
///
/// The outline of this step was already here and wired to nothing: `SigningStep` and
/// `AttestationText` in `ien_signing_client.dart`, and four approved catalogue strings
/// (`vidSignAcknowledgeConfirm`, `vidSignAcknowledgeMissing`, `vidSignAcknowledging`,
/// `vidSignNotReady`) that no screen read. The design existed; the screen did not.
library;

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

/// What the calling signer owes on one document, in their own capacity.
class SignerAttestation {
  const SignerAttestation({
    required this.required_,
    required this.role,
    required this.text,
    required this.acknowledged,
    this.signingMode = 'live',
  });

  const SignerAttestation.notRequired()
    : required_ = false,
      role = null,
      text = null,
      acknowledged = false,
      signingMode = 'live';

  /// Whether this session's act needs a pre-sign acknowledgement at all.
  ///
  /// Named with a trailing underscore because `required` is a Dart keyword. The awkward
  /// name is better than a synonym that means something slightly different.
  final bool required_;

  /// The capacity this user acknowledges in — `principal`, `witness` or `enp`.
  ///
  /// **Read from the server, never guessed.** `recordAppointmentAttestation` validates the
  /// role it is sent against the one it resolves and answers FORBIDDEN on a mismatch, so a
  /// client that assumed `principal` would send every witness into a refusal with no way
  /// through it.
  final String? role;

  /// The exact sentence that will be filed under this user's name.
  ///
  /// **Server-resolved, and that is the point.** The wording is chosen at the moment of
  /// recording — an ENP's own template beats the system default — so a client that
  /// rendered its own copy of the default would show a signer one statement and file
  /// another. Null when the notary has configured no text for this role, which is a real
  /// state the session cannot proceed through and `vidSignAcknowledgeMissing` names.
  final String? text;

  /// Whether it has already been recorded. Acknowledging twice is not an error server-side,
  /// but asking twice is a screen that does not know what it has been told.
  final bool acknowledged;

  /// `live` or `pre_signed`, as `ListIenAttestationsResponseSchema.signingMode` states it.
  ///
  /// **`pre_signed` means the document was signed before the session.** A principal or
  /// witness then only attests; there is no provider page for them (web's
  /// `isPreSignedParty`, `ien-sign-route-entry.tsx:141`). Unreadable reads as `live`, the
  /// schema's own default, so a missing field never hides the signing page.
  final String signingMode;

  bool get isPreSigned => signingMode == 'pre_signed';

  /// Whether the acknowledgement still stands between this user and signing.
  bool get isOutstanding => required_ && role != null && !acknowledged;

  /// Whether it is owed but cannot be given, because there is nothing to read.
  bool get isBlockedByMissingText => isOutstanding && (text ?? '').isEmpty;

  static SignerAttestation fromJson(
    Map<String, Object?> json,
  ) => SignerAttestation(
    // Unreadable reads as "required": the failure that matters is letting someone sign a
    // notarial instrument without the statement they are supposed to have read.
    required_: json['attestationRequired'] != false,
    role: json['viewerRole'] as String?,
    text: json['viewerAcknowledgmentText'] as String?,
    acknowledged: json['viewerAcknowledged'] == true,
    signingMode: json['signingMode'] == 'pre_signed' ? 'pre_signed' : 'live',
  );
}

/// Reading and recording the pre-sign acknowledgement.
abstract interface class IenAttestationClient {
  /// What this signer owes on this document.
  Future<SignerAttestation> read({
    required String appointmentId,
    required String documentFileId,
  });

  /// Records it, and answers with the state that leaves.
  ///
  /// Throws whatever the shell made of a refusal, and catches nothing itself (FND-6).
  Future<SignerAttestation> record({
    required String appointmentId,
    required String documentFileId,
    required String role,
  });
}

/// The shipped client.
class HttpIenAttestationClient implements IenAttestationClient {
  const HttpIenAttestationClient(this._dio);

  final Dio _dio;

  /// `GET /appointments/{id}/ien-attestations`.
  static String listEndpoint(String appointmentId) =>
      '${ApiConstants.versionedUrl}/appointments/$appointmentId/ien-attestations';

  /// `POST /appointments/{id}/ien-attestation` — singular, and deliberately not a typo.
  /// The two routes differ by one character and do different things.
  static String recordEndpoint(String appointmentId) =>
      '${ApiConstants.versionedUrl}/appointments/$appointmentId/ien-attestation';

  /// `GET /appointments/{id}/ien-attestation-preview` — the statement the server would
  /// file for one role. Read only on a backend without the viewer fields (MQA-5 F2).
  static String previewEndpoint(String appointmentId) =>
      '${ApiConstants.versionedUrl}/appointments/$appointmentId/ien-attestation-preview';

  @override
  Future<SignerAttestation> read({
    required String appointmentId,
    required String documentFileId,
  }) async {
    final Response<Object?> response = await _dio.get<Object?>(
      listEndpoint(appointmentId),
      queryParameters: <String, Object?>{
        'id': appointmentId,
        'documentFileId': documentFileId,
      },
    );
    final Map<String, Object?> body = _body(response.data);
    // **A backend without the viewer fields** (MQA-5 F2). `viewerRole` and its two
    // siblings come from `resolveViewerAttestation`, which only the mobile branch's
    // backend has; `dev`, `staging` and production answer the list alone. Read as it
    // stood, that meant no role, nothing outstanding, a Sign now the server refused, and
    // no way for the client to give the acknowledgement it was refused for.
    if (!body.containsKey('viewerRole')) {
      return _resolveViewer(appointmentId, documentFileId, body);
    }
    return SignerAttestation.fromJson(body);
  }

  /// The viewer's share of [body], worked out the way the deployed web does: the caller's
  /// capacity on this document from the signer list, acknowledged if a recorded row
  /// carries their id in that capacity, and the words from the server's own preview, so
  /// the phone shows what the server will file.
  Future<SignerAttestation> _resolveViewer(
    String appointmentId,
    String documentFileId,
    Map<String, Object?> body,
  ) async {
    if (body['attestationRequired'] == false) {
      return const SignerAttestation.notRequired();
    }
    final String signingMode = body['signingMode'] == 'pre_signed'
        ? 'pre_signed'
        : 'live';
    final Object? me = _body(
      (await _dio.get<Object?>(HttpProfileClient.endpoint)).data,
    )['id'];
    final Object? signers = _body(
      (await _dio.get<Object?>(
        HttpIenSigningClient.signersEndpoint(appointmentId, documentFileId),
      )).data,
    )['signers'];
    String? role;
    bool assigned = false;
    if (signers is List) {
      for (final Object? signer in signers) {
        if (signer is Map && signer['userId'] == me) {
          assigned = true;
          role = switch (signer['role']) {
            'notary' => 'enp',
            'principal' => 'principal',
            'witness' => 'witness',
            _ => null,
          };
        }
      }
    }
    // **The booking client who uploaded a pre-signed document and is not on the roster
    // yet** attests as the principal, as on web and as the server resolves them. Left as
    // no role, nothing was recorded and the notary waited for an attestation forever.
    if (!assigned && me != null && signingMode == 'pre_signed') {
      final Object? clientId = _body(
        (await _dio.get<Object?>(
          HttpIenSigningReader.endpoint(appointmentId),
        )).data,
      )['clientId'];
      if (clientId == me) role = 'principal';
    }
    final Object? requiredRoles = body['requiredRoles'];
    if (me == null ||
        role == null ||
        requiredRoles is! List ||
        !requiredRoles.contains(role)) {
      // Not a signer in a capacity that owes a statement here.
      return SignerAttestation(
        required_: true,
        role: null,
        text: null,
        acknowledged: false,
        signingMode: signingMode,
      );
    }
    final Object? rows = body['attestations'];
    final bool acknowledged =
        rows is List &&
        rows.any(
          (Object? row) =>
              row is Map && row['userId'] == me && row['role'] == role,
        );
    String? text;
    if (!acknowledged) {
      final Object? content = _body(
        (await _dio.get<Object?>(
          previewEndpoint(appointmentId),
          queryParameters: <String, Object?>{
            'id': appointmentId,
            'documentFileId': documentFileId,
            'role': role,
          },
        )).data,
      )['content'];
      text = content is String ? content : null;
    }
    return SignerAttestation(
      required_: true,
      role: role,
      text: text,
      acknowledged: acknowledged,
      signingMode: signingMode,
    );
  }

  @override
  Future<SignerAttestation> record({
    required String appointmentId,
    required String documentFileId,
    required String role,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      recordEndpoint(appointmentId),
      data: <String, Object?>{
        'id': appointmentId,
        'documentFileId': documentFileId,
        'role': role,
        // The schema types this as `z.literal(true)`. It is not a toggle: there is no
        // request that means "un-acknowledge", and sending false would be rejected rather
        // than withdrawing anything.
        'acknowledged': true,
      },
    );
    final Map<String, Object?> body = _body(response.data);
    // Without the viewer fields (MQA-5 F2) the answer cannot say whose row it recorded;
    // a `200` means this caller's, in the capacity it asked for.
    if (!body.containsKey('viewerRole')) {
      return SignerAttestation(
        required_: true,
        role: role,
        text: null,
        acknowledged: true,
        signingMode: body['signingMode'] == 'pre_signed'
            ? 'pre_signed'
            : 'live',
      );
    }
    return SignerAttestation.fromJson(body);
  }

  static Map<String, Object?> _body(Object? body) {
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    final Object? inner = body['data'];
    return inner is Map<String, Object?> ? inner : body;
  }
}

/// Used where the acknowledgement must not be offered.
class UnavailableIenAttestationClient implements IenAttestationClient {
  const UnavailableIenAttestationClient();

  @override
  Future<SignerAttestation> read({
    required String appointmentId,
    required String documentFileId,
  }) async => const SignerAttestation.notRequired();

  @override
  Future<SignerAttestation> record({
    required String appointmentId,
    required String documentFileId,
    required String role,
  }) async => throw FailureMapper.of(FailureKind.unknown);
}
