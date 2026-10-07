import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dio/dio.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/domain/session_entry.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/domain/recent_home_documents.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Answers `/appointments` and `/document-review-requests` with fixed rows.
class _Con15Rows implements HttpClientAdapter {
  _Con15Rows({this.appointments = const [], this.reviews = const []});
  final List<Map<String, Object?>> appointments;
  final List<Map<String, Object?>> reviews;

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
            'meta': {
              'page': 1,
              'limit': 100,
              'total': appointments.length,
              'totalPages': 1,
            },
            'statusCounts': {'all': appointments.length},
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

/// The client's documents list and upload cap for a consultation (CON-20, PAL-71).
///
/// One file per area of the consultation flow, as CON-20 lays it out. Each group below is
/// one ticket's tests, opened by that ticket's own note: what was wrong, the server rule it
/// follows, and the file that rule or arithmetic was transcribed from. The `CONn-Tnn` ids
/// are the audit's, unchanged.
void main() {
  // CON-15 (PAL-66) — a consultation row never says "Notarized".
  //
  // Every appointment mapped its status to a notarisation word (ended became "Notarized",
  // pending and confirmed "Waiting for notary") and dropped who, when and how long. A
  // consultation now has its own booked and complete statuses, the shared states use
  // consultation words, and the row states the lawyer, the time and the length.
  group('CON-15 (PAL-66) — a consultation row never says "Notarized".', () {
    TestWidgetsFlutterBinding.ensureInitialized();

    Map<String, Object?> appointment(
      String status, {
      String purpose = 'consultation',
    }) => <String, Object?>{
      'id': 'a-$status',
      'title': 'Consultation',
      'status': status,
      'appointmentPurpose': purpose,
      'enpName': 'Atty. Maria Reyes',
      'scheduledAt': '2026-10-08T02:00:00Z',
      'durationMinutes': 90,
      'sessionMode': 'remote',
    };

    Future<DocumentList> fetch({
      List<Map<String, Object?>> appointments = const [],
      List<Map<String, Object?>> reviews = const [],
    }) => HttpDocumentSource(
      Dio()
        ..httpClientAdapter = _Con15Rows(
          appointments: appointments,
          reviews: reviews,
        ),
    ).fetch();

    test(
      'CON15-T01: an ended consultation is complete, never notarized',
      () async {
        final DocumentList list = await fetch(
          appointments: [appointment('ended')],
        );
        expect(list.documents.single.status, PlainStatus.consultationComplete);
        expect(list.documents.single.isConsultation, isTrue);
      },
    );

    test('CON15-T02: a confirmed or pending consultation is booked, not '
        'waiting for a notary', () async {
      final DocumentList list = await fetch(
        appointments: [appointment('confirmed'), appointment('pending')],
      );
      expect(
        list.documents.map((DocumentSummary d) => d.status),
        everyElement(PlainStatus.consultationBooked),
      );
    });

    test(
      'a consultation still waiting in the open pool waits for a lawyer',
      () async {
        final DocumentList list = await fetch(
          reviews: [
            <String, Object?>{
              'id': 'r-1',
              'title': 'Consultation',
              'status': 'open',
              'appointmentPurpose': 'consultation',
            },
          ],
        );
        final DocumentSummary row = list.documents.single;
        expect(row.status, PlainStatus.waitingForNotary);
        expect(row.isConsultation, isTrue);
      },
    );

    test('CON15-T03: a notarisation maps every stage exactly as before', () {
      const Map<String, PlainStatus> expected = <String, PlainStatus>{
        'pending': PlainStatus.waitingForNotary,
        'confirmed': PlainStatus.waitingForNotary,
        'quote_sent': PlainStatus.quoteReady,
        'in_session': PlainStatus.sessionLive,
        'ended': PlainStatus.notarized,
        'declined': PlainStatus.cancelled,
        'cancelled': PlainStatus.cancelled,
      };
      for (final MapEntry<String, PlainStatus> e in expected.entries) {
        expect(
          DocumentStatusMapper.map(
            scanStatus: 'clean',
            lifecycle: 'draft',
            notarisationStage: e.key,
          ),
          e.value,
          reason: e.key,
        );
      }
    });

    test('a consultation keeps the shared states (quote, live, cancelled)', () {
      PlainStatus of(String stage) => DocumentStatusMapper.map(
        scanStatus: 'clean',
        lifecycle: 'draft',
        notarisationStage: stage,
        isConsultation: true,
      );
      expect(of('quote_sent'), PlainStatus.quoteReady);
      expect(of('in_session'), PlainStatus.sessionLive);
      expect(of('declined'), PlainStatus.cancelled);
      expect(of('cancelled'), PlainStatus.cancelled);
    });

    test(
      'CON15-T05: a live remote consultation still opens the video lobby',
      () async {
        final DocumentList list = await fetch(
          appointments: [appointment('in_session')],
        );
        final DocumentSummary row = list.documents.single;
        expect(row.status, PlainStatus.sessionLive);
        expect(row.sessionEntry.entry, SessionEntry.videoLobby);
      },
    );

    test('a cached consultation row keeps its purpose and facts', () {
      final DocumentSummary row = DocumentSummary(
        id: 'a-1',
        title: 'Consultation',
        status: PlainStatus.consultationBooked,
        purpose: AppointmentPurpose.consultation,
        enpName: 'Atty. Maria Reyes',
        scheduledAt: DateTime.utc(2026, 10, 8, 2),
        durationMinutes: 90,
      );
      final DocumentSummary back = DocumentSummary.fromJson(row.toJson())!;
      expect(back, row);
      expect(back.isConsultation, isTrue);
      expect(back.enpName, 'Atty. Maria Reyes');
      expect(back.scheduledAt, DateTime.utc(2026, 10, 8, 2));
      expect(back.durationMinutes, 90);
    });

    group('the list says it in consultation words', () {
      Future<void> pumpList(
        WidgetTester tester,
        List<DocumentSummary> rows,
      ) async {
        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light(),
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppL10n.supportedLocales,
            home: Scaffold(
              body: DocumentListScreen(
                list: DocumentList(documents: rows),
                now: DateTime.utc(2026, 10, 6),
                onOpen: (_) {},
                onGetHelp: (_) {},
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
      }

      DocumentSummary row(PlainStatus status, {int offers = 0}) =>
          DocumentSummary(
            id: status.name,
            title: 'Consultation ${status.index}',
            status: status,
            purpose: AppointmentPurpose.consultation,
            enpName: 'Atty. Maria Reyes',
            scheduledAt: DateTime.utc(2026, 10, 8, 2),
            durationMinutes: 90,
            offerCount: offers,
          );

      testWidgets('CON15-T01/T02: no consultation row says notary or notarized, '
          'in any state', (tester) async {
        await pumpList(tester, <DocumentSummary>[
          row(PlainStatus.waitingForNotary),
          row(PlainStatus.offersReady, offers: 2),
          row(PlainStatus.quoteReady),
          row(PlainStatus.consultationBooked),
          row(PlainStatus.sessionLive),
          row(PlainStatus.consultationComplete),
        ]);
        // The rows, not the page: the header and the filter chips speak about the whole
        // pile, and their words are the copy sweep's (PAL-70).
        expect(
          find.descendant(
            of: find.byType(QCard, skipOffstage: false),
            matching: find.textContaining(
              RegExp('notar', caseSensitive: false),
              skipOffstage: false,
            ),
            skipOffstage: false,
          ),
          findsNothing,
        );
        expect(find.byType(QCard, skipOffstage: false), findsNWidgets(6));
        expect(
          find.text('Consultation complete', skipOffstage: false),
          findsWidgets,
        );
        expect(
          find.text('Waiting for a lawyer', skipOffstage: false),
          findsWidgets,
        );
        expect(
          find.text('Lawyers have quoted', skipOffstage: false),
          findsOneWidget,
        );
      });

      testWidgets('CON15-T04: a booked consultation states lawyer, time and '
          'length', (tester) async {
        await pumpList(tester, <DocumentSummary>[
          row(PlainStatus.consultationBooked),
        ]);
        final String when = PhFormats.dateTime(DateTime.utc(2026, 10, 8, 2));
        expect(
          find.text('Atty. Maria Reyes · $when · 1 hour 30 minutes'),
          findsOneWidget,
        );
      });

      // PAL-87 (CON-DEV-8) — the product word is spoken once. A consultation booked
      // without a document is titled with `consultationRequestTitle`, and the row read
      // "Consultation. Consultation." to a screen reader.
      String spokenRow(WidgetTester tester) => tester
          .widget<QCard>(find.byType(QCard, skipOffstage: false).first)
          .semanticLabel!;

      testWidgets('PAL87-T01: a consultation with no document says '
          '"Consultation" once', (tester) async {
        await pumpList(tester, <DocumentSummary>[
          DocumentSummary(
            id: 'c1',
            title: consultationRequestTitle,
            status: PlainStatus.consultationBooked,
            purpose: AppointmentPurpose.consultation,
          ),
        ]);
        // Counted as whole parts: the status that follows, "Consultation booked", starts
        // with the same word and is not the stutter.
        final List<String> parts = spokenRow(tester).split('. ');
        expect(parts.first, 'Consultation');
        expect(parts.where((String p) => p == 'Consultation'), hasLength(1));
      });

      testWidgets('PAL87-T02: a consultation with a document says the product, '
          'then the document', (tester) async {
        await pumpList(tester, <DocumentSummary>[
          DocumentSummary(
            id: 'c2',
            title: 'Affidavit of Loss',
            status: PlainStatus.consultationBooked,
            purpose: AppointmentPurpose.consultation,
          ),
        ]);
        expect(
          spokenRow(tester),
          startsWith('Consultation. Affidavit of Loss. '),
        );
      });

      testWidgets('PAL87-T03: a notarisation row is unchanged', (tester) async {
        await pumpList(tester, <DocumentSummary>[
          DocumentSummary(
            id: 'n1',
            title: 'Affidavit of Loss',
            status: PlainStatus.quoteReady,
          ),
        ]);
        expect(spokenRow(tester), startsWith('Affidavit of Loss. '));
      });
    });

    testWidgets('Home agrees: a finished consultation is completed, and a pool '
        'consultation waits for a lawyer', (tester) async {
      late AppL10n l10n;
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          home: Builder(
            builder: (BuildContext context) {
              l10n = AppL10n.of(context);
              return const SizedBox();
            },
          ),
        ),
      );
      final List<HomeDocument> home = recentHomeDocuments(<DocumentSummary>[
        DocumentSummary(
          id: 'done',
          title: 'Consultation',
          status: PlainStatus.consultationComplete,
          purpose: AppointmentPurpose.consultation,
          updatedAt: DateTime.utc(2026, 10, 5),
        ),
        DocumentSummary(
          id: 'pool',
          title: 'Consultation',
          status: PlainStatus.waitingForNotary,
          purpose: AppointmentPurpose.consultation,
          updatedAt: DateTime.utc(2026, 10, 4),
        ),
      ]);
      expect(home.first.status, HomeDocumentStatus.completed);
      expect(home.first.labelOf(l10n), 'Consultation complete');
      expect(home.last.labelOf(l10n), 'Waiting for a lawyer');
      expect(
        home.last.detailOf(l10n),
        "We'll notify you once a lawyer is ready.",
      );
    });
  });

  // CON-18 (PAL-69) — one function decides the aggregate upload cap.
  //
  // The `documentIntake` provider already skipped the cap for a consultation, while the
  // add-document screen built its own `UploadConstraints` from the chosen cap alone, so a
  // consultation was told about a 25 MB limit nothing enforces. Both now read
  // [RequestDraft.aggregateUploadMaxBytes].
  group('CON-18 (PAL-69) — one function decides the aggregate upload cap.', () {
    test('CON18-T01: a consultation draft has no aggregate cap', () {
      const RequestDraft draft = RequestDraft(
        purpose: AppointmentPurpose.consultation,
      );
      expect(draft.aggregateUploadMaxBytes, isNull);
    });

    test('a consultation stays uncapped even with the larger cap stored', () {
      const RequestDraft draft = RequestDraft(
        purpose: AppointmentPurpose.consultation,
        uploadLimitMb: uploadLimitMaxMb,
      );
      expect(draft.aggregateUploadMaxBytes, isNull);
    });

    test('CON18-T02: a notarisation draft carries its chosen cap', () {
      const RequestDraft base = RequestDraft(
        purpose: AppointmentPurpose.notarization,
      );
      expect(
        base.aggregateUploadMaxBytes,
        uploadLimitMaxBytes(uploadLimitBaseMb),
      );
      expect(uploadLimitBaseMb, 25);

      const RequestDraft raised = RequestDraft(
        purpose: AppointmentPurpose.notarization,
        uploadLimitMb: uploadLimitMaxMb,
      );
      expect(
        raised.aggregateUploadMaxBytes,
        uploadLimitMaxBytes(uploadLimitMaxMb),
      );
      expect(uploadLimitMaxMb, 50);
    });
  });
}
