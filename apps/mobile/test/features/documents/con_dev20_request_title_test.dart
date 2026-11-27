import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';

import '../request/wir14_test.dart' show shellLike;

/// CON-DEV-20 (PAL-109): a request was listed under a raw id instead of a name.
///
/// Two paths could produce it: the phone sent a nameless document's file id as the
/// request's title, and the list fell back to the row's id when the title was blank.
/// Neither now uses an id: a nameless document is filed as "Document upload" (web's word),
/// and a blank title reads as its purpose's filing name.
void main() {
  test('CONDEV20-T01 — a nameless document is filed as "Document upload", '
      'never under its file id', () async {
    final _Captured captured = _Captured();
    await HttpRequestClient(shellLike(captured)).submit(
      const RequestDraft(
        purpose: AppointmentPurpose.notarization,
        documents: <RequestDocument>[
          RequestDocument(fileObjectIds: <String>['2727e59c-file'], title: ' '),
        ],
        mode: SessionMode.remote,
        clientRecordingRequested: false,
      ),
    );
    final Map<String, Object?> body =
        captured.options.single.data! as Map<String, Object?>;
    expect(body['title'], unnamedDocumentRequestTitle);
    expect(body['title'], isNot(contains('2727e59c')));
  });

  test(
    'CONDEV20-T02 — a blank title never lists a row under its own id',
    () async {
      final DocumentList list = await HttpDocumentSource(
        Dio()
          ..httpClientAdapter = _Rows(
            reviews: <Map<String, Object?>>[
              _review('2727e59c-r1', 'notarization'),
              _review('2727e59c-r2', 'consultation'),
            ],
            appointments: <Map<String, Object?>>[
              <String, Object?>{
                'id': '2727e59c-a1',
                'title': '',
                'status': 'pending',
                'appointmentPurpose': 'notarization',
              },
            ],
          ),
      ).fetch();
      final Map<String, String> titles = <String, String>{
        for (final DocumentSummary d in list.documents) d.id: d.title,
      };
      expect(titles['2727e59c-r1'], unnamedDocumentRequestTitle);
      expect(titles['2727e59c-r2'], consultationRequestTitle);
      expect(titles['2727e59c-a1'], unnamedDocumentRequestTitle);
      for (final DocumentSummary d in list.documents) {
        expect(d.title, isNot(d.id));
      }
    },
  );
}

Map<String, Object?> _review(String id, String purpose) => <String, Object?>{
  'id': id,
  'title': '   ',
  'status': 'open',
  'appointmentPurpose': purpose,
  'createdAt': '2026-10-09T02:00:00Z',
};

class _Rows implements HttpClientAdapter {
  _Rows({required this.reviews, required this.appointments});
  final List<Map<String, Object?>> reviews;
  final List<Map<String, Object?>> appointments;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final Object body = options.path.contains('document-review-requests')
        ? reviews
        : options.path.contains('quicksign')
        ? <Object>[]
        : <String, Object?>{
            'items': appointments,
            'meta': <String, Object?>{
              'page': 1,
              'limit': 100,
              'total': appointments.length,
              'totalPages': 1,
            },
            'statusCounts': <String, Object?>{'all': appointments.length},
          };
    return ResponseBody.fromString(
      jsonEncode(body),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _Captured implements HttpClientAdapter {
  final List<RequestOptions> options = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    this.options.add(options);
    return ResponseBody.fromString(
      '{"id":"a9","referenceNumber":"APT-9"}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
