import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/services/api/api_client.dart';

/// The notarial acknowledgment the lobby asks for before entry (web's lobby panel).
class LobbyAcknowledgment {
  const LobbyAcknowledgment({
    required this.role,
    required this.text,
    this.isRecorded = false,
  });

  /// `enp` or `principal`.
  final String role;

  /// The statement the server would file, or the one already filed.
  final String text;

  /// Already filed on every document it applies to.
  final bool isRecorded;
}

/// Reads and records the lobby's acknowledgment, passing the document's signer count so
/// a statement for several principals is not filed in the singular (web
/// `attestation-signer-count.ts`).
class LobbyAttestationClient {
  const LobbyAttestationClient(this._readDio);

  final Dio Function() _readDio;

  static String _appointment(String id) =>
      '${ApiConstants.versionedUrl}/appointments/${Uri.encodeComponent(id)}';

  /// Null when there is no document yet to take the words from: entry is not held up,
  /// and the meeting asks once one is attached.
  Future<LobbyAcknowledgment?> load(
    String appointmentId, {
    required String role,
    required String viewerId,
  }) async {
    final _Documents documents = await _documents(appointmentId);
    final String? first = documents.first;
    if (first == null) return null;

    if (documents.toRecord.isNotEmpty) {
      final List<String?> filed = <String?>[
        for (final String id in documents.toRecord)
          await _filed(appointmentId, id, role: role, viewerId: viewerId),
      ];
      if (filed.every((String? text) => text != null)) {
        return LobbyAcknowledgment(
          role: role,
          text: filed.first!,
          isRecorded: true,
        );
      }
    }

    final Object? content = (await _get(
      '${_appointment(appointmentId)}/ien-attestation-preview',
      <String, Object?>{
        'id': appointmentId,
        'documentFileId': first,
        'role': role,
        'signingMode': documents.signingMode,
        'signerCount': await _signerCount(appointmentId, first),
      },
    ))['content'];
    return content is String && content.trim().isNotEmpty
        ? LobbyAcknowledgment(role: role, text: content.trim())
        : null;
  }

  /// Files the acknowledgment on each signable document that does not carry it yet.
  /// [editedText] is the notary's own wording.
  Future<void> record(
    String appointmentId, {
    required String role,
    required String viewerId,
    String? editedText,
  }) async {
    final _Documents documents = await _documents(appointmentId);
    final String? first = documents.first;
    if (first == null) return;
    // Web reads the count from the first document and uses it for all of them.
    final String signerCount = await _signerCount(appointmentId, first);
    for (final String id in documents.toRecord) {
      if (await _filed(appointmentId, id, role: role, viewerId: viewerId) !=
          null) {
        continue;
      }
      await _readDio().post<Object?>(
        '${_appointment(appointmentId)}/ien-attestation',
        data: <String, Object?>{
          'id': appointmentId,
          'documentFileId': id,
          'role': role,
          'acknowledged': true,
          'signerCount': signerCount,
          if (editedText != null && editedText.trim().isNotEmpty)
            'acknowledgmentText': editedText.trim(),
        },
      );
    }
  }

  Future<Object?> _data(String url, [Map<String, Object?>? query]) async {
    final Object? body = (await _readDio().get<Object?>(
      url,
      queryParameters: query,
    )).data;
    return body is Map && body['data'] != null ? body['data'] : body;
  }

  Future<Map<Object?, Object?>> _get(
    String url,
    Map<String, Object?> query,
  ) async {
    final Object? body = await _data(url, query);
    return body is Map ? body : const <Object?, Object?>{};
  }

  Future<_Documents> _documents(String appointmentId) async {
    final Object? rows = await _data(
      '${_appointment(appointmentId)}/attachments',
    );
    String? first;
    bool preSigned = false;
    final List<String> toRecord = <String>[];
    if (rows is List) {
      for (final Object? row in rows) {
        if (row is! Map) continue;
        final Object? id = row['fileObjectId'];
        if (id is! String || id.isEmpty) continue;
        first ??= id;
        final Object? project = row['quicksignProjectId'];
        final bool signed = row['signingMode'] == 'pre_signed';
        preSigned = preSigned || signed;
        if (signed || (project is String && project.isNotEmpty)) {
          toRecord.add(id);
        }
      }
    }
    return _Documents(first, toRecord, preSigned ? 'pre_signed' : 'live');
  }

  /// "multiple" for more than one principal. Unreadable reads as "individual", the
  /// server's own default; the server re-resolves it for the notary.
  Future<String> _signerCount(String appointmentId, String documentId) async {
    try {
      final Object? signers = (await _get(
        HttpIenSigningClient.signersEndpoint(appointmentId, documentId),
        <String, Object?>{'meetingId': appointmentId, 'documentId': documentId},
      ))['signers'];
      final Set<String> principals = <String>{
        if (signers is List)
          for (final Object? signer in signers)
            if (signer is Map && signer['role'] == 'principal')
              if (_identity(signer) case final String who) who,
      };
      return principals.length > 1 ? 'multiple' : 'individual';
    } on DioException {
      return 'individual';
    }
  }

  static String? _identity(Map<Object?, Object?> signer) {
    final Object? id = signer['userId'];
    if (id is String && id.trim().isNotEmpty) return id.trim();
    final Object? email = signer['email'];
    return email is String && email.trim().isNotEmpty
        ? email.trim().toLowerCase()
        : null;
  }

  /// The viewer's filed statement on [documentId], or null.
  Future<String?> _filed(
    String appointmentId,
    String documentId, {
    required String role,
    required String viewerId,
  }) async {
    final Object? rows = (await _get(
      '${_appointment(appointmentId)}/ien-attestations',
      <String, Object?>{'id': appointmentId, 'documentFileId': documentId},
    ))['attestations'];
    if (rows is! List) return null;
    for (final Object? row in rows) {
      if (row is Map && row['userId'] == viewerId && row['role'] == role) {
        final Object? text = row['acknowledgmentText'];
        return text is String ? text : '';
      }
    }
    return null;
  }
}

class _Documents {
  const _Documents(this.first, this.toRecord, this.signingMode);

  /// The document the preview is worded from.
  final String? first;

  /// Those with a signing project, or uploaded already signed.
  final List<String> toRecord;

  final String signingMode;
}

final Provider<LobbyAttestationClient> lobbyAttestationClientProvider =
    Provider<LobbyAttestationClient>(
      (Ref ref) => LobbyAttestationClient(() => ref.read(dioProvider)),
    );
