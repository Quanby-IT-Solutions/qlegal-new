import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/services/api/api_client.dart';

/// How many filled-in templates one user can keep (web `LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT`).
const int savedDocumentLimit = 5;

/// How many personal templates one ENP can keep (web `PERSONAL_TEMPLATE_LIMIT`).
const int personalTemplateLimit = 5;
const int savedTitleMax = 160;
const int personalDescriptionMax = 500;
const int personalUploadMaxBytes = 15 * 1024 * 1024;

/// A filled-in built-in template saved under a title (web `LegalTemplateSavedDocument`).
class SavedDocument {
  const SavedDocument({
    required this.id,
    required this.templateId,
    required this.title,
    required this.data,
    required this.updatedAt,
  });

  factory SavedDocument.fromJson(Map<String, dynamic> j) => SavedDocument(
    id: '${j['id']}',
    templateId: '${j['templateId']}',
    title: '${j['title']}',
    data: Map<String, dynamic>.from(
      (j['data'] as Map?) ?? const <String, dynamic>{},
    ),
    updatedAt: DateTime.tryParse('${j['updatedAt']}'),
  );

  final String id;
  final String templateId;
  final String title;
  final Map<String, dynamic> data;
  final DateTime? updatedAt;
}

/// A card of "My templates" (web `PersonalTemplateSummary`).
class PersonalTemplate {
  const PersonalTemplate({
    required this.id,
    required this.title,
    this.description,
    this.sourceFileName,
    this.updatedAt,
    this.contentHtml,
  });

  factory PersonalTemplate.fromJson(Map<String, dynamic> j) => PersonalTemplate(
    id: '${j['id']}',
    title: '${j['title']}',
    description: j['description'] as String?,
    sourceFileName: j['sourceFileName'] as String?,
    updatedAt: DateTime.tryParse('${j['updatedAt']}'),
    contentHtml: j['contentHtml'] as String?,
  );

  final String id;
  final String title;
  final String? description;
  final String? sourceFileName;
  final DateTime? updatedAt;

  /// Only on a single template fetched with its document.
  final String? contentHtml;
}

/// The legal-templates REST API the web uses (`/legal-templates/...`, `/files/legal-template-upload`).
/// Saved documents and personal templates are ENP-only on the server.
class TemplatesClient {
  TemplatesClient(this._dio);
  final Dio _dio;

  String get _base => '${ApiConstants.versionedUrl}/legal-templates';

  Future<List<SavedDocument>> listSaved() async {
    final Object? data = (await _dio.get<Object?>(
      '$_base/saved-documents',
    )).data;
    return <SavedDocument>[
      for (final Object? e in (data as List? ?? const <Object?>[]))
        if (e is Map) SavedDocument.fromJson(Map<String, dynamic>.from(e)),
    ];
  }

  Future<SavedDocument> createSaved({
    required String templateId,
    required String title,
    required Map<String, dynamic> data,
  }) async => SavedDocument.fromJson(
    Map<String, dynamic>.from(
      (await _dio.post<Object?>(
            '$_base/saved-documents',
            data: <String, dynamic>{
              'templateId': templateId,
              'title': title,
              'data': data,
            },
          )).data!
          as Map,
    ),
  );

  Future<SavedDocument> updateSaved(
    String id, {
    String? title,
    Map<String, dynamic>? data,
  }) async => SavedDocument.fromJson(
    Map<String, dynamic>.from(
      (await _dio.patch<Object?>(
            '$_base/saved-documents/$id',
            data: <String, dynamic>{'title': ?title, 'data': ?data},
          )).data!
          as Map,
    ),
  );

  Future<void> deleteSaved(String id) async {
    await _dio.delete<Object?>('$_base/saved-documents/$id');
  }

  Future<List<PersonalTemplate>> listPersonal() async {
    final Object? data = (await _dio.get<Object?>('$_base/personal')).data;
    return <PersonalTemplate>[
      for (final Object? e in (data as List? ?? const <Object?>[]))
        if (e is Map) PersonalTemplate.fromJson(Map<String, dynamic>.from(e)),
    ];
  }

  Future<PersonalTemplate> getPersonal(String id) async =>
      PersonalTemplate.fromJson(
        Map<String, dynamic>.from(
          (await _dio.get<Object?>('$_base/personal/$id')).data! as Map,
        ),
      );

  Future<PersonalTemplate> createBlank(String title) async =>
      PersonalTemplate.fromJson(
        Map<String, dynamic>.from(
          (await _dio.post<Object?>(
                '$_base/personal/blank',
                data: <String, dynamic>{'title': title},
              )).data!
              as Map,
        ),
      );

  /// Uploads the DOCX, then has the backend convert it into a personal template (the web's
  /// two-step `useCreatePersonalTemplateMutation`).
  Future<PersonalTemplate> createFromDocx({
    required String title,
    String? description,
    required String fileName,
    required Uint8List bytes,
  }) async {
    final Response<Object?> up = await _dio.post<Object?>(
      '${ApiConstants.versionedUrl}/files/legal-template-upload',
      data: FormData.fromMap(<String, dynamic>{
        'file': MultipartFile.fromBytes(bytes, filename: fileName),
      }),
    );
    final Object? body = up.data;
    final Object? fileObjectId = body is Map ? body['fileObjectId'] : null;
    if (fileObjectId is! String || fileObjectId.isEmpty) {
      throw StateError('Upload succeeded but no file id was returned');
    }
    return PersonalTemplate.fromJson(
      Map<String, dynamic>.from(
        (await _dio.post<Object?>(
              '$_base/personal',
              data: <String, dynamic>{
                'title': title,
                'description': (description ?? '').trim().isEmpty
                    ? null
                    : description!.trim(),
                'fileObjectId': fileObjectId,
                'fileName': fileName,
              },
            )).data!
            as Map,
      ),
    );
  }

  Future<PersonalTemplate> updatePersonal(
    String id, {
    String? title,
    String? description,
    String? contentHtml,
  }) async => PersonalTemplate.fromJson(
    Map<String, dynamic>.from(
      (await _dio.patch<Object?>(
            '$_base/personal/$id',
            data: <String, dynamic>{
              'title': ?title,
              'description': ?description,
              'contentHtml': ?contentHtml,
            },
          )).data!
          as Map,
    ),
  );

  Future<void> deletePersonal(String id) async {
    await _dio.delete<Object?>('$_base/personal/$id');
  }
}

final Provider<TemplatesClient> templatesClientProvider =
    Provider<TemplatesClient>(
      (Ref ref) => TemplatesClient(ref.watch(dioProvider)),
    );

final FutureProvider<List<SavedDocument>> savedDocumentsProvider =
    FutureProvider.autoDispose<List<SavedDocument>>(
      (Ref ref) => ref.watch(templatesClientProvider).listSaved(),
    );

final FutureProvider<List<PersonalTemplate>> personalTemplatesProvider =
    FutureProvider.autoDispose<List<PersonalTemplate>>(
      (Ref ref) => ref.watch(templatesClientProvider).listPersonal(),
    );
