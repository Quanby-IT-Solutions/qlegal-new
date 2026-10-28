// MQA-6 (PAL-181), offline row: a saved notarized copy must open with no connection.
//
// On a cold start offline the list is read back from the cache, and the cache dropped
// `kind`. Every row came back `DocumentRowKind.unknown`, so the preview offered no file
// controls and said "We can't show this document yet" over a copy already on the phone
// (device, 2026-10-28 20:10).
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';

void main() {
  group('a cached row keeps what it identifies', () {
    for (final DocumentRowKind kind in DocumentRowKind.values) {
      test('$kind survives the cache', () {
        final DocumentSummary row = DocumentSummary(
          id: 'row-1',
          title: 'Affidavit of Loss',
          status: PlainStatus.notarized,
          kind: kind,
        );

        final DocumentSummary back = DocumentSummary.fromJson(row.toJson())!;

        expect(back.kind, kind);
      });
    }

    test('a row cached before kind was stored reads as unknown', () {
      final DocumentSummary back = DocumentSummary.fromJson(<String, Object?>{
        'id': 'row-1',
        'title': 'Affidavit of Loss',
        'status': 'notarized',
      })!;

      expect(back.kind, DocumentRowKind.unknown);
    });

    test('a kind this build does not know reads as unknown', () {
      final DocumentSummary back = DocumentSummary.fromJson(<String, Object?>{
        'id': 'row-1',
        'title': 'Affidavit of Loss',
        'status': 'notarized',
        'kind': 'somethingNewer',
      })!;

      expect(back.kind, DocumentRowKind.unknown);
    });
  });
}
