import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/services/api/api_client.dart';

/// A client the notary may upload documents for (web `EnpClient`:
/// `GET /document-review-requests/enp/clients`).
class EnpClientOption {
  const EnpClientOption({
    required this.id,
    required this.name,
    required this.email,
  });

  final String id;
  final String name;
  final String email;

  static EnpClientOption? fromJson(Object? json) {
    if (json is! Map) return null;
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    final Object? name = json['name'];
    final Object? email = json['email'];
    return EnpClientOption(
      id: id,
      name: name is String && name.trim().isNotEmpty
          ? name.trim()
          : (email is String ? email : id),
      email: email is String ? email : '',
    );
  }
}

/// One file the notary attached for the client, after the server stored it.
class UploadedClientFile {
  const UploadedClientFile({
    required this.fileObjectId,
    required this.displayName,
    required this.mimeType,
    required this.sizeBytes,
  });

  final String fileObjectId;
  final String displayName;
  final String mimeType;
  final int sizeBytes;
}

/// The three calls the Upload for client flow makes, all existing endpoints (web
/// `enp-upload-for-client-dialog.tsx`):
///
/// - `GET  /document-review-requests/enp/clients?q=` the client picker,
/// - `POST /files/for-client` (multipart `file`, `client_user_id`, `client_email`),
/// - `POST /document-review-requests/enp/upload-with-quote` upload + quote in one step.
class EnpUploadForClientApi {
  EnpUploadForClientApi(this._dio);

  final Dio _dio;

  String get _base => ApiConstants.versionedUrl;

  Future<List<EnpClientOption>> clients(String query) async {
    final String q = query.trim();
    final Response<Object?> response = await _dio.get<Object?>(
      '$_base/document-review-requests/enp/clients',
      queryParameters: <String, Object?>{if (q.isNotEmpty) 'q': q, 'limit': 50},
    );
    final Object? body = response.data;
    final Object? rows = body is Map ? body['data'] ?? body['items'] : body;
    if (rows is! List) return const <EnpClientOption>[];
    return <EnpClientOption>[
      for (final Object? row in rows)
        if (EnpClientOption.fromJson(row) case final EnpClientOption c) c,
    ];
  }

  /// Uploads [path] for [clientUserId]. The server stores it under the client's account,
  /// with the notary as the ENP, and answers `{ fileObjectId }`.
  Future<UploadedClientFile> uploadFile({
    required String path,
    required String name,
    required String mimeType,
    required String clientUserId,
    String? clientEmail,
    void Function(int sent, int total)? onProgress,
  }) async {
    final FormData form = FormData.fromMap(<String, Object?>{
      'file': await MultipartFile.fromFile(
        path,
        filename: name,
        contentType: DioMediaType.parse(mimeType),
      ),
      'client_user_id': clientUserId,
      if (clientEmail != null && clientEmail.isNotEmpty)
        'client_email': clientEmail,
    });
    final Response<Object?> response = await _dio.post<Object?>(
      '$_base/files/for-client',
      data: form,
      onSendProgress: onProgress,
    );
    final Object? body = response.data;
    final Object? id = body is Map ? body['fileObjectId'] : null;
    if (id is! String || id.isEmpty) {
      throw const FormatException('The server did not return a file id');
    }
    final Object? stored = body is Map ? body['mimeType'] : null;
    return UploadedClientFile(
      fileObjectId: id,
      displayName: name,
      mimeType: stored is String && stored.isNotEmpty ? stored : mimeType,
      sizeBytes: File(path).existsSync() ? File(path).lengthSync() : 0,
    );
  }

  /// Creates the review for the client and sends the quote in the same step; the client
  /// lands on pay. Returns the created review.
  Future<Map<String, dynamic>> createWithQuote(
    Map<String, dynamic> body,
  ) async {
    final Response<Object?> response = await _dio.post<Object?>(
      '$_base/document-review-requests/enp/upload-with-quote',
      data: body,
    );
    final Object? data = response.data;
    return data is Map ? Map<String, dynamic>.from(data) : <String, dynamic>{};
  }
}

final Provider<EnpUploadForClientApi> enpUploadForClientApiProvider =
    Provider<EnpUploadForClientApi>(
      (Ref ref) => EnpUploadForClientApi(ref.watch(dioProvider)),
    );
