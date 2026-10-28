// MQA-6 (PAL-181): an ended session is "Notarized" only once the notarial book is signed.
//
// Every `ended` appointment read "Notarized". On staging (2026-10-28) 9 of the 13 such
// rows had no sealed copy: sessions ended by the time limit, or left before the book. The
// appointment row's `enbSigningStatus` separated them exactly (`completed` on all 4 that
// had a sealed PDF, `not_started` or `active` on the other 9). "Notarized" asserts a
// notarial act happened, so it now waits for the book.
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';

/// Answers `/appointments` with fixed rows and the other two lists with none.
class _EndedRows implements HttpClientAdapter {
  _EndedRows(this.appointments);
  final List<Map<String, Object?>> appointments;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final Object body =
        options.path.contains('document-review-requests') ||
            options.path.contains('quicksign')
        ? <Object>[]
        : <String, Object?>{'items': appointments};
    return ResponseBody.fromString(
      jsonEncode(body),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Map<String, Object?> ended(
    String id, {
    Object? book = _absent,
    String purpose = 'notarization',
  }) => <String, Object?>{
    'id': id,
    'title': 'Affidavit of Loss',
    'status': 'ended',
    'appointmentPurpose': purpose,
    if (book != _absent) 'enbSigningStatus': book,
  };

  Future<PlainStatus> statusOf(Map<String, Object?> row) async {
    final DocumentList list = await HttpDocumentSource(
      Dio()..httpClientAdapter = _EndedRows(<Map<String, Object?>>[row]),
    ).fetch();
    return list.documents.single.status;
  }

  group('an ended session is notarized only once the book is signed', () {
    test(
      'book never started: the session ended, nothing was notarized',
      () async {
        expect(
          await statusOf(ended('a1', book: 'not_started')),
          PlainStatus.sessionEndedUnnotarized,
        );
      },
    );

    test('book still being signed: not notarized yet', () async {
      expect(
        await statusOf(ended('a2', book: 'active')),
        PlainStatus.sessionEndedUnnotarized,
      );
    });

    test('book signed: notarized', () async {
      expect(
        await statusOf(ended('a3', book: 'completed')),
        PlainStatus.notarized,
      );
    });

    test('a server that sends no book status keeps the old word', () async {
      expect(await statusOf(ended('a4')), PlainStatus.notarized);
    });

    test('a consultation is complete whatever the book says', () async {
      expect(
        await statusOf(
          ended('a5', book: 'not_started', purpose: 'consultation'),
        ),
        PlainStatus.consultationComplete,
      );
    });
  });

  group('how it reads', () {
    testWidgets('badge and chip say "Session ended"', (
      WidgetTester tester,
    ) async {
      late AppL10n l10n;
      await tester.pumpWidget(
        Localizations(
          locale: const Locale('en'),
          delegates: AppL10n.localizationsDelegates,
          child: Builder(
            builder: (BuildContext context) {
              l10n = AppL10n.of(context);
              return const SizedBox.shrink();
            },
          ),
        ),
      );
      expect(
        PlainStatus.sessionEndedUnnotarized.labelOf(l10n),
        'Session ended',
      );
      expect(
        PlainStatus.sessionEndedUnnotarized.chipLabelOf(l10n),
        'Session ended',
      );
    });

    test('finished, in a pile of its own, never the success tone', () {
      const PlainStatus s = PlainStatus.sessionEndedUnnotarized;
      expect(s.isFinished, isTrue);
      expect(s.filterGroup, isNot(PlainStatus.notarized));
      expect(s.tone, isNot(PlainStatus.notarized.tone));
    });

    test('survives the cache', () {
      const DocumentSummary row = DocumentSummary(
        id: 'a1',
        title: 'Affidavit of Loss',
        status: PlainStatus.sessionEndedUnnotarized,
      );
      expect(
        DocumentSummary.fromJson(row.toJson())!.status,
        PlainStatus.sessionEndedUnnotarized,
      );
    });
  });
}

const Object _absent = Object();
