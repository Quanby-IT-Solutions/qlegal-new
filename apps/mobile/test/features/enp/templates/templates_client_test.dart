import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/presentation/templates/templates_client.dart';

class _Adapter implements HttpClientAdapter {
  final List<RequestOptions> seen = <RequestOptions>[];
  final Map<String, Object?> replies = <String, Object?>{};

  @override
  Future<ResponseBody> fetch(
    RequestOptions o,
    Stream<Uint8List>? body,
    Future<void>? cancel,
  ) async {
    seen.add(o);
    final Object r =
        replies['${o.method} ${o.uri.path}'] ?? <String, dynamic>{};
    return ResponseBody.fromString(
      jsonEncode(r),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

/// The same REST paths the web client calls (`legal-templates/...`).
void main() {
  late _Adapter a;
  late TemplatesClient c;
  setUp(() {
    a = _Adapter();
    c = TemplatesClient(Dio()..httpClientAdapter = a);
  });

  String last() => '${a.seen.last.method} ${a.seen.last.uri.path}';

  test('saved documents: list, create, rename, update data, delete', () async {
    a.replies['GET /api/v1/legal-templates/saved-documents'] = <Object>[
      <String, dynamic>{
        'id': 's1',
        'templateId': 'affidavit-of-loss',
        'title': 'T',
        'data': <String, dynamic>{'a': 'b'},
        'updatedAt': '2026-12-01T00:00:00Z',
      },
    ];
    final List<SavedDocument> l = await c.listSaved();
    expect(l.single.title, 'T');
    expect(l.single.data['a'], 'b');

    a.replies['POST /api/v1/legal-templates/saved-documents'] =
        <String, dynamic>{
          'id': 's2',
          'templateId': 'x',
          'title': 'N',
          'data': <String, dynamic>{},
        };
    await c.createSaved(
      templateId: 'x',
      title: 'N',
      data: <String, dynamic>{'k': 'v'},
    );
    expect(last(), 'POST /api/v1/legal-templates/saved-documents');
    expect(a.seen.last.data, <String, dynamic>{
      'templateId': 'x',
      'title': 'N',
      'data': <String, dynamic>{'k': 'v'},
    });

    a.replies['PATCH /api/v1/legal-templates/saved-documents/s2'] =
        <String, dynamic>{
          'id': 's2',
          'templateId': 'x',
          'title': 'R',
          'data': <String, dynamic>{},
        };
    await c.updateSaved('s2', title: 'R');
    expect(a.seen.last.data, <String, dynamic>{'title': 'R'});

    await c.deleteSaved('s2');
    expect(last(), 'DELETE /api/v1/legal-templates/saved-documents/s2');
  });

  test(
    'personal templates: blank, delete, and upload then create with the file id',
    () async {
      a.replies['POST /api/v1/legal-templates/personal/blank'] =
          <String, dynamic>{'id': 'p1', 'title': 'B'};
      await c.createBlank('B');
      expect(a.seen.last.data, <String, dynamic>{'title': 'B'});

      a.replies['POST /api/v1/files/legal-template-upload'] = <String, dynamic>{
        'fileObjectId': 'f-9',
      };
      a.replies['POST /api/v1/legal-templates/personal'] = <String, dynamic>{
        'id': 'p2',
        'title': 'U',
      };
      await c.createFromDocx(
        title: 'U',
        description: ' ',
        fileName: 'u.docx',
        bytes: Uint8List.fromList(<int>[1, 2]),
      );
      expect(
        a.seen[a.seen.length - 2].uri.path,
        '/api/v1/files/legal-template-upload',
      );
      expect(a.seen[a.seen.length - 2].data, isA<FormData>());
      expect(a.seen.last.data, <String, dynamic>{
        'title': 'U',
        'description': null,
        'fileObjectId': 'f-9',
        'fileName': 'u.docx',
      });

      await c.deletePersonal('p2');
      expect(last(), 'DELETE /api/v1/legal-templates/personal/p2');
    },
  );

  test(
    'an upload with no file id back fails before creating anything',
    () async {
      a.replies['POST /api/v1/files/legal-template-upload'] =
          <String, dynamic>{};
      await expectLater(
        c.createFromDocx(title: 'U', fileName: 'u.docx', bytes: Uint8List(1)),
        throwsStateError,
      );
      expect(a.seen, hasLength(1));
    },
  );
}
