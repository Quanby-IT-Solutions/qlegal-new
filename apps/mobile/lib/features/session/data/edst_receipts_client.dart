import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/services/api/api_client.dart';

/// One stamped document and its BIR eDST receipt (`AppointmentEdstDocumentSchema`).
class EdstDocument {
  const EdstDocument({
    required this.fileObjectId,
    required this.name,
    this.amountPhp,
    this.atcCode,
    this.transactionNo,
    this.paidAt,
  });

  final String fileObjectId;
  final String name;

  /// Whole pesos from the quote, null when none was entered.
  final int? amountPhp;
  final String? atcCode;
  final String? transactionNo;
  final DateTime? paidAt;

  /// Web's `edstReceiptIsSaved`, which is also what the server's start gate needs.
  bool get isSaved =>
      (transactionNo?.trim().isNotEmpty ?? false) &&
      paidAt != null &&
      (atcCode?.trim().isNotEmpty ?? false) &&
      (amountPhp ?? 0) > 0;

  static EdstDocument? fromJson(Object? json) {
    if (json is! Map) return null;
    final Object? id = json['fileObjectId'];
    if (id is! String || id.isEmpty) return null;
    String? text(Object? value) =>
        value is String && value.trim().isNotEmpty ? value.trim() : null;
    final Object? amount = json['amountPhp'];
    return EdstDocument(
      fileObjectId: id,
      name:
          text(json['displayName']) ?? text(json['documentType']) ?? 'Document',
      amountPhp: amount is num && amount > 0 ? amount.toInt() : null,
      atcCode: text(json['atcCode']),
      transactionNo: text(json['transactionNo']),
      paidAt: DateTime.tryParse(json['paidAt'] as String? ?? ''),
    );
  }
}

class EdstDocuments {
  const EdstDocuments({required this.editable, required this.documents});
  final bool editable;
  final List<EdstDocument> documents;
}

/// `/appointments/{id}/edst-documents`. The appointment routes also answer for receipts
/// held on the upload an IEN quote came from, so the lobby needs no second route.
class EdstReceiptsClient {
  const EdstReceiptsClient(this._dio, {this.resource = 'appointments'});

  final Dio _dio;

  /// `appointments`, or `document-review-requests` for an IEN upload, whose receipts
  /// are saved against the review before there is a session.
  final String resource;

  static String endpoint(String id, [String resource = 'appointments']) =>
      '${ApiConstants.versionedUrl}/$resource/${Uri.encodeComponent(id)}/edst-documents';

  Future<EdstDocuments> list(String appointmentId) async {
    final Object? body = (await _dio.get<Object?>(
      endpoint(appointmentId, resource),
    )).data;
    final Object? rows = body is Map ? body['documents'] : null;
    if (body is! Map || rows is! List) {
      throw FailureMapper.of(FailureKind.server);
    }
    return EdstDocuments(
      editable: body['editable'] == true,
      documents: rows.map(EdstDocument.fromJson).nonNulls.toList(),
    );
  }

  /// [paidDate] and [paidHour]/[paidMinute] are Philippine wall-clock time, as the BIR
  /// portal prints it.
  Future<void> save(
    String appointmentId, {
    required String fileObjectId,
    required String transactionNo,
    required DateTime paidDate,
    required int paidHour,
    required int paidMinute,
    required String atcCode,
    required int amountPhp,
  }) async {
    String two(int v) => v.toString().padLeft(2, '0');
    final String atc = atcCode.trim().toUpperCase();
    await _dio.put<Object?>(
      '${endpoint(appointmentId, resource)}/${Uri.encodeComponent(fileObjectId)}',
      data: <String, Object?>{
        'transactionNo': transactionNo.trim(),
        'paidAt':
            '${paidDate.year}-${two(paidDate.month)}-${two(paidDate.day)}'
            'T${two(paidHour)}:${two(paidMinute)}:00+08:00',
        'stamps': <Map<String, Object?>>[
          <String, Object?>{'amountPhp': amountPhp, 'atcCode': atc},
        ],
        'amountPhp': amountPhp,
        'atcCode': atc,
      },
    );
  }
}

final Provider<EdstReceiptsClient> edstReceiptsClientProvider =
    Provider<EdstReceiptsClient>(
      (Ref ref) => EdstReceiptsClient(ref.watch(dioProvider)),
    );

/// The same receipts on an IEN upload, keyed by the review request id.
final Provider<EdstReceiptsClient> reviewEdstReceiptsClientProvider =
    Provider<EdstReceiptsClient>(
      (Ref ref) => EdstReceiptsClient(
        ref.watch(dioProvider),
        resource: 'document-review-requests',
      ),
    );
