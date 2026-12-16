import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/enp/presentation/templates/template_draft_store.dart';
import 'package:mobile/features/enp/presentation/templates/templates_client.dart';

class MemoryVault implements SecureKeyValueStore {
  final Map<String, String> data = <String, String>{};
  @override
  Future<String?> read(String key) async => data[key];
  @override
  Future<void> write(String key, String value) async => data[key] = value;
  @override
  Future<void> delete(String key) async => data.remove(key);
  @override
  Future<Map<String, String>> readAll() async => Map<String, String>.of(data);
}

TemplateDraftStore memoryDraftStore([MemoryVault? vault]) =>
    TemplateDraftStore(DraftStore(vault ?? MemoryVault()));

/// Records every call; no network.
class FakeTemplatesClient extends TemplatesClient {
  FakeTemplatesClient() : super(Dio());

  List<SavedDocument> saved = <SavedDocument>[];
  List<PersonalTemplate> personal = <PersonalTemplate>[];
  final List<String> calls = <String>[];
  Object? failWith;
  Map<String, dynamic>? lastCreateData;
  Uint8List? lastUpload;
  String? personalHtml = '<p>Hello <b>world</b></p>';

  void _maybeFail() {
    if (failWith != null) throw failWith!;
  }

  @override
  Future<List<SavedDocument>> listSaved() async {
    calls.add('listSaved');
    _maybeFail();
    return saved;
  }

  @override
  Future<SavedDocument> createSaved({
    required String templateId,
    required String title,
    required Map<String, dynamic> data,
  }) async {
    calls.add('createSaved:$templateId:$title');
    _maybeFail();
    lastCreateData = data;
    final SavedDocument d = SavedDocument(
      id: 'sd-${saved.length + 1}',
      templateId: templateId,
      title: title,
      data: data,
      updatedAt: DateTime(2026, 12, 16),
    );
    saved = <SavedDocument>[d, ...saved];
    return d;
  }

  @override
  Future<SavedDocument> updateSaved(
    String id, {
    String? title,
    Map<String, dynamic>? data,
  }) async {
    calls.add('updateSaved:$id:${title ?? ''}${data != null ? ':data' : ''}');
    _maybeFail();
    saved = <SavedDocument>[
      for (final SavedDocument d in saved)
        if (d.id == id)
          SavedDocument(
            id: d.id,
            templateId: d.templateId,
            title: title ?? d.title,
            data: data ?? d.data,
            updatedAt: DateTime(2026, 12, 17),
          )
        else
          d,
    ];
    return saved.firstWhere((SavedDocument d) => d.id == id);
  }

  @override
  Future<void> deleteSaved(String id) async {
    calls.add('deleteSaved:$id');
    _maybeFail();
    saved = saved.where((SavedDocument d) => d.id != id).toList();
  }

  @override
  Future<List<PersonalTemplate>> listPersonal() async {
    calls.add('listPersonal');
    _maybeFail();
    return personal;
  }

  @override
  Future<PersonalTemplate> getPersonal(String id) async {
    calls.add('getPersonal:$id');
    _maybeFail();
    final PersonalTemplate p = personal.firstWhere(
      (PersonalTemplate p) => p.id == id,
    );
    return PersonalTemplate(
      id: p.id,
      title: p.title,
      contentHtml: personalHtml,
    );
  }

  @override
  Future<PersonalTemplate> createBlank(String title) async {
    calls.add('createBlank:$title');
    _maybeFail();
    final PersonalTemplate p = PersonalTemplate(
      id: 'p-${personal.length + 1}',
      title: title,
    );
    personal = <PersonalTemplate>[p, ...personal];
    return p;
  }

  @override
  Future<PersonalTemplate> createFromDocx({
    required String title,
    String? description,
    required String fileName,
    required Uint8List bytes,
  }) async {
    calls.add('createFromDocx:$title:$fileName:${description ?? ''}');
    _maybeFail();
    lastUpload = bytes;
    final PersonalTemplate p = PersonalTemplate(
      id: 'p-${personal.length + 1}',
      title: title,
      description: description,
      sourceFileName: fileName,
    );
    personal = <PersonalTemplate>[p, ...personal];
    return p;
  }

  @override
  Future<PersonalTemplate> updatePersonal(
    String id, {
    String? title,
    String? description,
    String? contentHtml,
  }) async {
    calls.add('updatePersonal:$id:${title ?? ''}');
    _maybeFail();
    personal = <PersonalTemplate>[
      for (final PersonalTemplate p in personal)
        if (p.id == id)
          PersonalTemplate(
            id: p.id,
            title: title ?? p.title,
            description: description ?? p.description,
            contentHtml: contentHtml ?? p.contentHtml,
          )
        else
          p,
    ];
    return personal.firstWhere((PersonalTemplate p) => p.id == id);
  }

  @override
  Future<void> deletePersonal(String id) async {
    calls.add('deletePersonal:$id');
    _maybeFail();
    personal = personal.where((PersonalTemplate p) => p.id != id).toList();
  }
}
