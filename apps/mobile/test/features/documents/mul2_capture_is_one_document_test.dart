import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/page_combiner.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_review_step.dart';

import '../request/wir14_test.dart' show shellLike;

/// MUL-2 (PAL-94): a photographed document is one document, however many pages it has.
///
/// Decision (Miguel, 2026-10-09): one document, combined on the server. Each captured page
/// used to become its own `documents[]` row: its own project, plot, signature round and fee.
void main() {
  late _RecordingUploader uploader;
  late _Combiner combiner;

  DocumentIntake intake({PageCombiner? using}) => DocumentIntake(
    picker: const _NeverPicker(),
    uploads: UploadManager(
      uploader: uploader,
      connectivity: ConnectivityMonitor(probe: const _Online()),
    ),
    constraints: const UploadConstraints(),
    combiner: using,
  );

  final List<ChosenDocument> threePages = <ChosenDocument>[
    for (int i = 1; i <= 3; i++) _page('page_$i.jpg'),
  ];

  setUp(() {
    uploader = _RecordingUploader();
    combiner = _Combiner();
  });

  test('MUL2-T01 — a three-page capture becomes one document, its pages joined '
      'in the order taken', () async {
    final IntakeOutcome outcome = await intake(
      using: combiner,
    ).take(threePages, title: 'Deed of Sale');

    expect(outcome, isA<IntakeCompleted>());
    final IntakeCompleted done = outcome as IntakeCompleted;
    expect(done.fileObjectIds, <String>['combined']);
    expect(done.title, 'Deed of Sale');
    expect(done.storedMimeType, 'application/pdf');
    expect(combiner.asked, <List<String>>[
      <String>['file_1', 'file_2', 'file_3'],
    ]);
  });

  test('MUL2-T02 — what leaves the phone for that capture is one document '
      'row, not three', () async {
    final IntakeCompleted done =
        await intake(using: combiner).take(threePages, title: 'Deed of Sale')
            as IntakeCompleted;
    final RequestDraft draft =
        const RequestDraft(
          purpose: AppointmentPurpose.notarization,
          mode: SessionMode.remote,
          clientRecordingRequested: false,
        ).withDocument(
          RequestDocument(fileObjectIds: done.fileObjectIds, title: done.title),
        );

    final _Captured captured = _Captured();
    await HttpRequestClient(shellLike(captured)).submit(draft);
    final Map<String, Object?> body =
        captured.options.single.data! as Map<String, Object?>;
    expect(body['documents'], <Map<String, Object?>>[
      <String, Object?>{
        'fileObjectId': 'combined',
        'displayName': 'Deed of Sale',
      },
    ]);
    // And the review the client confirmed on counts it as one.
    expect(draft.documents, hasLength(1));
  });

  test(
    'MUL2-T03 — one page is sent as it is, with nothing to combine',
    () async {
      final IntakeCompleted done =
          await intake(using: combiner).take(<ChosenDocument>[_page('one.jpg')])
              as IntakeCompleted;
      expect(done.fileObjectIds, <String>['file_1']);
      expect(combiner.asked, isEmpty);
    },
  );

  test('MUL2-T04 — a server without the combine route keeps the pages, as '
      'every build before this did', () async {
    combiner.answer = null;
    final IntakeCompleted done =
        await intake(using: combiner).take(threePages) as IntakeCompleted;
    expect(done.fileObjectIds, <String>['file_1', 'file_2', 'file_3']);
  });

  test('MUL2-T05 — a combine that fails is a failed upload, never pages booked '
      'as separate documents', () async {
    combiner.fails = true;
    final IntakeOutcome outcome = await intake(
      using: combiner,
    ).take(threePages);
    expect(outcome, isA<IntakeFailed>());
  });

  group('AC3: the review counts what will be booked', () {
    late AppL10n l10n;
    setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

    RequestDraft draftWith(List<RequestDocument> documents) => RequestDraft(
      purpose: AppointmentPurpose.notarization,
      documents: documents,
      mode: SessionMode.remote,
      clientRecordingRequested: false,
    );

    const RequestDocument combined = RequestDocument(
      fileObjectIds: <String>['combined'],
      title: 'Deed of Sale',
    );
    const RequestDocument keptPages = RequestDocument(
      fileObjectIds: <String>['file_1', 'file_2', 'file_3'],
      title: 'Deed of Sale',
    );
    const RequestDocument affidavit = RequestDocument(
      fileObjectIds: <String>['file_aff'],
      title: 'Affidavit of Loss',
    );

    Future<void> pumpReview(WidgetTester tester, RequestDraft draft) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: SizedBox(
              height: 2000,
              child: RequestReviewStep(
                draft: draft,
                fee: null,
                onConfirm: () {},
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    test('MUL2-T08 — the count the review shows is the number of documents '
        'the submit books', () async {
      for (final RequestDraft draft in <RequestDraft>[
        draftWith(<RequestDocument>[combined]),
        draftWith(<RequestDocument>[keptPages]),
        draftWith(<RequestDocument>[keptPages, affidavit]),
      ]) {
        final _Captured captured = _Captured();
        await HttpRequestClient(shellLike(captured)).submit(draft);
        final Map<String, Object?> body =
            captured.options.single.data! as Map<String, Object?>;
        expect(
          (body['documents']! as List<Object?>).length,
          draft.bookedDocumentCount,
        );
      }
      expect(draftWith(<RequestDocument>[combined]).bookedDocumentCount, 1);
      expect(draftWith(<RequestDocument>[keptPages]).bookedDocumentCount, 3);
      expect(
        draftWith(<RequestDocument>[keptPages, affidavit]).bookedDocumentCount,
        4,
      );
    });

    testWidgets('MUL2-T09 — pages the server could not join are said, with '
        'their fee count, before Send', (WidgetTester tester) async {
      await pumpReview(tester, draftWith(<RequestDocument>[keptPages]));
      expect(find.text(l10n.reqReviewFeeBooks(3)), findsOneWidget);
      expect(
        find.textContaining(l10n.reqReviewDocumentFiles(3)),
        findsOneWidget,
      );
      expect(find.text(l10n.reqReviewFeeUnavailable), findsNothing);
    });

    testWidgets('MUL2-T10 — a joined capture reads as one document with one '
        'fee', (WidgetTester tester) async {
      await pumpReview(tester, draftWith(<RequestDocument>[combined]));
      expect(find.text(l10n.reqReviewFeeUnavailable), findsOneWidget);
      expect(find.textContaining('each booked separately'), findsNothing);
      expect(find.textContaining('This books'), findsNothing);
    });
  });

  group('HttpPageCombiner', () {
    test(
      'MUL2-T06 — posts the pages in order and reads the one id back',
      () async {
        final _Adapter adapter = _Adapter(
          200,
          '{"fileObjectId":"combined","mimeType":"application/pdf"}',
        );
        final CombinedPages? combined = await HttpPageCombiner(
          Dio()..httpClientAdapter = adapter,
        ).combine(<String>['a', 'b'], title: ' Deed ');
        expect(combined?.fileObjectId, 'combined');
        expect(adapter.sent!.path, HttpPageCombiner.endpoint);
        expect(adapter.sent!.data, <String, Object?>{
          'fileObjectIds': <String>['a', 'b'],
          'title': 'Deed',
        });
      },
    );

    test(
      'MUL2-T07 — a 404 means this server has no route yet, not a failure',
      () async {
        expect(
          await HttpPageCombiner(
            Dio()..httpClientAdapter = _Adapter(404, '{}'),
          ).combine(<String>['a', 'b']),
          isNull,
        );
        await expectLater(
          HttpPageCombiner(
            Dio()..httpClientAdapter = _Adapter(400, '{}'),
          ).combine(<String>['a', 'b']),
          throwsA(isA<DioException>()),
        );
      },
    );
  });
}

ChosenDocument _page(String name) => ChosenDocument(
  path: '/tmp/$name',
  displayName: name,
  mimeType: 'application/pdf',
  sizeBytes: 1000,
);

class _Combiner implements PageCombiner {
  final List<List<String>> asked = <List<String>>[];
  CombinedPages? answer = const CombinedPages(
    fileObjectId: 'combined',
    mimeType: 'application/pdf',
  );
  bool fails = false;

  @override
  Future<CombinedPages?> combine(
    List<String> fileObjectIds, {
    String? title,
  }) async {
    asked.add(fileObjectIds);
    if (fails) throw StateError('combine refused');
    return answer;
  }
}

class _Online implements ConnectivityProbe {
  const _Online();

  @override
  Future<bool> isReachable() async => true;

  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

class _RecordingUploader implements DocumentUploader {
  final List<String> sent = <String>[];

  @override
  bool get supportsResume => false;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async {
    sent.add(path);
    return UploadReceipt(
      fileObjectId: 'file_${sent.length}',
      mimeType: mimeType,
    );
  }
}

class _NeverPicker implements DocumentPicker {
  const _NeverPicker();

  @override
  Future<DocumentChoice> choose(DocumentSource source) async =>
      const DocumentChoiceCancelled();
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

class _Adapter implements HttpClientAdapter {
  _Adapter(this.status, this.body);
  final int status;
  final String body;
  RequestOptions? sent;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent = options;
    return ResponseBody.fromString(
      body,
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
