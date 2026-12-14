import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_screen.dart';
import 'package:mobile/features/documents/presentation/screens/capture_pages_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// DOC-1 — FR-DOC-01..04, NFR-OFF-02, SF-10, SF-14.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;

  setUp(() {
    sink = RecordingAnalyticsSink();
    analytics = AnalyticsService(
      sink: sink,
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(body: child),
    ),
  );

  // **Two routes now, not three** — a deliberate departure from AC 1's number.
  //
  // The third tile was "Browse cloud files", and `DocumentSource.cloud` opened the
  // identical `_file()` call as `deviceFile`: both platforms expose Drive, iCloud and
  // OneDrive *through* the system document picker, so the screen offered one platform
  // affordance twice under two names. What AC 1 is protecting against is the binding
  // sheet's single "Tap to choose a file" — one route is not a choice (`WN-042`) — and
  // photograph-or-file is still a choice. The cloud is not lost: it is where it always
  // was, behind the file route, and the subtitle now says so.
  group('DOC1-T01 — the upload routes on one screen (AC 1, FR-DOC-01)', () {
    testWidgets('the upload entry matches reference-board screen 5', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        wrap(AddDocumentScreen(onChoose: (DocumentSource _) {}, onBack: () {})),
      );
      await tester.pump();

      // The reference gives each route a tile of its own rather than promoting one to a
      // filled button, so there is no "primary" picker to find.
      expect(find.byKey(const Key('upload-alternatives')), findsOneWidget);
      expect(find.text('Add document'), findsOneWidget);
      expect(find.text('Take a photo'), findsOneWidget);
      expect(find.text('Choose from files'), findsOneWidget);
      expect(find.text('Browse cloud files'), findsNothing);
      expect(
        tester.getRect(find.byKey(const Key('upload-limits'))).top,
        lessThanOrEqualTo(844),
        reason: 'upload guidance must begin inside the first viewport',
      );
    });

    testWidgets('both, plainly labelled, together', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      await tester.pumpWidget(
        wrap(AddDocumentScreen(onChoose: (DocumentSource _) {}, onBack: () {})),
      );
      await tester.pump();

      expect(find.text('Take a photo'), findsOneWidget);
      expect(find.text('Choose from files'), findsOneWidget);
      expect(
        DocumentSource.values,
        hasLength(2),
        reason:
            'the binding sheet draws one route, "Tap to choose a file"; two routes that '
            'open different platform affordances are a choice, two names for the same '
            'call are not (WN-042)',
      );
      // The capability the removed tile named is still offered, on the route that
      // actually reaches it.
      // Tests run as Android, where the line drops iCloud (CON-DEV-16); iOS keeps it.
      expect(find.text(l10n.docSourceFileSubtitleAndroid), findsOneWidget);
      expect(l10n.docSourceFileSubtitleAndroid, contains('Drive'));
      expect(l10n.docSourceFileSubtitle, contains('Drive'));
    });

    testWidgets('photographing pages is offered first', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(AddDocumentScreen(onChoose: (DocumentSource _) {}, onBack: () {})),
      );
      await tester.pump();

      // **Reading order, not vertical order.** The reference lays the routes out as
      // tiles, so "first" is the top-left one rather than the one highest up — two tiles
      // sharing a row are both at the same y.
      final Offset photos = tester.getTopLeft(find.text('Take a photo'));
      final Offset file = tester.getTopLeft(find.text('Choose from files'));
      expect(
        photos.dy < file.dy || (photos.dy == file.dy && photos.dx < file.dx),
        isTrue,
        reason:
            'the user story is "a user with a paper document", and the order of a list is '
            'a recommendation whether or not it is meant as one',
      );
    });

    testWidgets('each route is choosable', (WidgetTester tester) async {
      final List<DocumentSource> chosen = <DocumentSource>[];
      await tester.pumpWidget(
        wrap(AddDocumentScreen(onChoose: chosen.add, onBack: () {})),
      );
      await tester.pump();

      for (final String label in <String>[
        'Take a photo',
        'Choose from files',
      ]) {
        await tester.tap(find.text(label));
        await tester.pump();
      }
      expect(chosen, DocumentSource.values);
    });
  });

  group('DOC1-T02 — limits are stated before any upload (AC 3, FR-DOC-03)', () {
    testWidgets('the types are named on arrival, with no invented size', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(AddDocumentScreen(onChoose: (DocumentSource _) {}, onBack: () {})),
      );
      await tester.pump();

      // The formats row names what `file-buckets.ts` actually accepts.
      expect(
        find.text(
          'PDF, Office documents (Word, Excel, PowerPoint, OpenDocument, RTF, text), and photos.',
        ),
        findsOneWidget,
        reason: 'stated before the picker opens — the earliest honest moment',
      );
      expect(
        find.textContaining('check every file for safety'),
        findsOneWidget,
      );
      for (final String guess in <String>[
        '25 MB',
        '10 MB',
        'MB',
        'megabytes',
      ]) {
        expect(
          find.textContaining(guess),
          findsNothing,
          reason:
              '$guess: a stated limit is a promise about what will work, and the value is '
              'Annex E open item #8 (WN-042)',
        );
      }
    });

    testWidgets('a configured size is stated', (WidgetTester tester) async {
      await tester.pumpWidget(
        wrap(
          AddDocumentScreen(
            onChoose: (DocumentSource _) {},
            onBack: () {},
            constraints: const UploadConstraints(maxBytes: 25 * 1000 * 1000),
          ),
        ),
      );
      await tester.pump();
      expect(find.textContaining('Up to 25'), findsOneWidget);
    });

    test('VD-28: a legacy .doc is accepted for server conversion', () {
      // Still refused — `assertMimeAllowedForBucket` does not accept it for
      // `qlegal-documents`, and neither does the browser client. What changed is the
      // *reason*: the general refusal advises trying a Word document, which is what a user
      // choosing a `.doc` has just done (`WN-172`).
      expect(
        const UploadConstraints.undecided().reject(
          mimeType: 'application/msword',
          sizeBytes: 1024,
        ),
        isNull,
      );
    });

    test('the accepted types are the server\'s own list', () {
      const UploadConstraints constraints = UploadConstraints.undecided();
      for (final String accepted in <String>[
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'image/jpeg',
        'image/png',
        'image/heic',
      ]) {
        expect(
          constraints.reject(mimeType: accepted, sizeBytes: 1024),
          isNull,
          reason: accepted,
        );
      }
      for (final String refused in <String>['application/zip', 'video/mp4']) {
        expect(
          constraints.reject(mimeType: refused, sizeBytes: 1024),
          UploadRejection.unsupportedType,
          reason:
              '$refused: transcribed from assertMimeAllowedForBucket for qlegal-documents',
        );
      }
    });

    test('an empty file is its own reason, not a size problem', () {
      const UploadConstraints constraints = UploadConstraints(maxBytes: 1024);
      expect(
        constraints.reject(mimeType: 'application/pdf', sizeBytes: 0),
        UploadRejection.empty,
      );
      expect(
        constraints.reject(mimeType: 'application/zip', sizeBytes: 0),
        UploadRejection.empty,
        reason:
            'a 0-byte scan is not helped by being told which types are allowed — the '
            'actionable half is that the file is empty',
      );
      expect(
        constraints.reject(mimeType: 'application/pdf', sizeBytes: 2048),
        UploadRejection.tooLarge,
      );
    });

    test('with no limit set, nothing is ever rejected for size', () {
      const UploadConstraints constraints = UploadConstraints.undecided();
      expect(constraints.statesALimit, isFalse);
      expect(
        constraints.reject(
          mimeType: 'application/pdf',
          sizeBytes: 5 * 1024 * 1024 * 1024,
        ),
        isNull,
        reason:
            'the server still enforces its own ceiling; inventing a client one would be '
            'the Developer setting a product limit',
      );
    });

    testWidgets('a refusal names what will work, and stays on screen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          AddDocumentScreen(
            onChoose: (DocumentSource _) {},
            onBack: () {},
            rejection: UploadRejection.unsupportedType,
          ),
        ),
      );
      await tester.pump();

      expect(
        find.textContaining(
          'Try a PDF, an Office document (Word, Excel, PowerPoint and others), or a photo instead',
        ),
        findsOneWidget,
      );
      expect(
        find.text('Take a photo'),
        findsOneWidget,
        reason: 'the next attempt is made with the reason still visible',
      );
      expect(find.byIcon(Icons.error_outline), findsOneWidget);
    });
  });

  group('DOC1-T03 — multi-page capture (AC 2, FR-DOC-02, SF-14)', () {
    CaptureSession threePages() => CaptureSession(<CapturedPage>[
      const CapturedPage(id: 'a', path: '/tmp/a.jpg'),
      const CapturedPage(id: 'b', path: '/tmp/b.jpg'),
      const CapturedPage(id: 'c', path: '/tmp/c.jpg'),
    ]);

    test('pages count, and the count is what the screen shows', () {
      expect(const CaptureSession.empty().pageCount, 0);
      expect(threePages().pageCount, 3);
      expect(threePages().positionOf('b'), 2);
    });

    test('a retake keeps the page in place', () {
      final CaptureSession after = threePages().retake(
        'b',
        const CapturedPage(id: 'b', path: '/tmp/b2.jpg'),
      );
      expect(after.pages.map((CapturedPage p) => p.id), <String>[
        'a',
        'b',
        'c',
      ]);
      expect(after.pages[1].path, '/tmp/b2.jpg');
      expect(
        after.positionOf('b'),
        2,
        reason:
            'retaking page 2 of a deed and having it reappear at the end reorders a legal '
            'document, and the user has to notice',
      );
    });

    test('reordering is single-step and never wraps', () {
      final CaptureSession moved = threePages().moveDown('a');
      expect(moved.pages.map((CapturedPage p) => p.id), <String>[
        'b',
        'a',
        'c',
      ]);

      expect(
        threePages().moveUp('a').pages.map((CapturedPage p) => p.id),
        <String>['a', 'b', 'c'],
        reason:
            'moving the first page up does nothing, rather than sending it to the back',
      );
      expect(
        threePages().moveDown('c').pages.map((CapturedPage p) => p.id),
        <String>['a', 'b', 'c'],
      );
      expect(threePages().canMoveUp('a'), isFalse);
      expect(threePages().canMoveDown('c'), isFalse);
    });

    test('an unknown page id changes nothing', () {
      final CaptureSession before = threePages();
      expect(before.moveUp('zzz').pages, before.pages);
      expect(before.remove('zzz').pages, before.pages);
    });

    test('the session is immutable, so nothing downstream can empty it', () {
      final CaptureSession before = threePages();
      final CaptureSession after = before.remove('b');
      expect(
        before.pageCount,
        3,
        reason:
            'AC 4: a multi-page capture is never restarted, and the way to guarantee that '
            'is that the upload layer cannot reach in',
      );
      expect(after.pageCount, 2);
      expect(() => before.pages.clear(), throwsUnsupportedError);
    });

    testWidgets('the screen shows the count and per-page controls', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          CapturePagesScreen(
            session: threePages(),
            onAddPage: () {},
            onRetake: (String _) {},
            onRemove: (String _) {},
            onMoveUp: (String _) {},
            onMoveDown: (String _) {},
            onDone: () {},
            onBack: () {},
          ),
        ),
      );
      await tester.pump();

      expect(find.text('3 pages'), findsOneWidget);
      expect(find.text('Page 1 of 3'), findsOneWidget);
      expect(find.text('Retake'), findsNWidgets(3));
      expect(find.text('Move earlier'), findsNWidgets(3));
      expect(find.text('Move later'), findsNWidgets(3));
    });

    testWidgets('reordering has a tap equivalent, never a drag alone (SF-14)', (
      WidgetTester tester,
    ) async {
      final List<String> movedDown = <String>[];
      await tester.pumpWidget(
        wrap(
          CapturePagesScreen(
            session: threePages(),
            onAddPage: () {},
            onRetake: (String _) {},
            onRemove: (String _) {},
            onMoveUp: (String _) {},
            onMoveDown: movedDown.add,
            onDone: () {},
            onBack: () {},
          ),
        ),
      );
      await tester.pump();

      expect(
        find.byType(ReorderableListView),
        findsNothing,
        reason:
            'drag-to-reorder is the one interaction a user with a tremor or a screen '
            'reader cannot complete (SF-14)',
      );

      await tester.tap(find.text('Move later').first);
      await tester.pump();
      expect(movedDown, <String>['a']);
    });

    testWidgets('each control names the page it acts on', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(
        wrap(
          CapturePagesScreen(
            session: threePages(),
            onAddPage: () {},
            onRetake: (String _) {},
            onRemove: (String _) {},
            onMoveUp: (String _) {},
            onMoveDown: (String _) {},
            onDone: () {},
            onBack: () {},
          ),
        ),
      );
      await tester.pump();

      try {
        expect(find.bySemanticsLabel('Retake, Page 2 of 3'), findsOneWidget);
        expect(
          find.bySemanticsLabel('Move earlier, Page 1 of 3'),
          findsOneWidget,
          reason:
              '"Retake" heard three times in a list is one repeated word; named, it is '
              'three distinguishable actions',
        );
      } finally {
        handle.dispose();
      }
    });

    testWidgets('no pages is guided, not blank (FR-GEN-09)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          CapturePagesScreen(
            session: const CaptureSession.empty(),
            onAddPage: () {},
            onRetake: (String _) {},
            onRemove: (String _) {},
            onMoveUp: (String _) {},
            onMoveDown: (String _) {},
            onDone: () {},
            onBack: () {},
          ),
        ),
      );
      await tester.pump();

      expect(find.text('No pages yet'), findsOneWidget);
      expect(
        find.textContaining('Take a photo of the first page'),
        findsOneWidget,
      );
    });

    testWidgets('with no camera provider, no shutter is drawn', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          CapturePagesScreen(
            session: const CaptureSession.empty(),
            isCameraAvailable: false,
            onAddPage: () {},
            onRetake: (String _) {},
            onRemove: (String _) {},
            onMoveUp: (String _) {},
            onMoveDown: (String _) {},
            onDone: () {},
            onBack: () {},
          ),
        ),
      );
      await tester.pump();

      expect(
        find.text("The camera isn't switched on in the app yet"),
        findsWidgets,
      );
      final FilledButton primary = tester.widget<FilledButton>(
        find.byType(FilledButton).first,
      );
      expect(
        primary.onPressed,
        isNull,
        reason:
            'ONB-8: a button that cannot take a photo has the user conclude the app is '
            'broken rather than unfinished',
      );
    });
  });

  group('DOC1-T04 — uploads resume, and a capture is never restarted (AC 4)', () {
    test('progress is real, and never NaN', () {
      const UploadTask task = UploadTask(
        id: '1',
        displayName: 'Deed.pdf',
        totalBytes: 1000,
        sentBytes: 250,
      );
      expect(task.progress, 0.25);
      expect(
        const UploadTask(id: '2', displayName: 'x', totalBytes: 0).progress,
        0,
        reason: 'a zero total must not produce a broken bar',
      );
    });

    test('an offline pause never offers a retry; a real failure does', () {
      const UploadTask waiting = UploadTask(
        id: '1',
        displayName: 'x',
        totalBytes: 10,
        state: UploadState.waitingForConnection,
      );
      expect(
        waiting.offersRetry,
        isFalse,
        reason:
            'a retry button during an outage is a button that fails when tapped, and the '
            'queue resumes on its own',
      );
      expect(
        const UploadTask(
          id: '1',
          displayName: 'x',
          totalBytes: 10,
          state: UploadState.failed,
        ).offersRetry,
        isTrue,
      );
    });

    test('the task holds a page count, never the pages themselves', () {
      const UploadTask task = UploadTask(
        id: '1',
        displayName: 'Deed',
        totalBytes: 10,
        capturePageCount: 12,
      );
      expect(task.capturePageCount, 12);
      // There is no API here that could touch a CaptureSession — asserted by the type,
      // which is the point: AC 4 holds because the upload layer has no reference to clear.
      expect(task.copyWith(state: UploadState.failed).capturePageCount, 12);
    });

    test('the shipped uploader refuses, and admits it cannot resume', () async {
      const DocumentUploader uploader = UnavailableDocumentUploader();
      expect(
        uploader.supportsResume,
        isFalse,
        reason:
            'POST /files/for-open-upload is a single multipart form — there is nowhere to '
            'resume from (WN-042)',
      );
      expect(
        uploader.send(
          '/tmp/a.pdf',
          mimeType: 'application/pdf',
          onProgress: (int _, int _) {},
        ),
        throwsA(anything),
      );
    });

    test('background transfer is absent and says so', () async {
      const BackgroundTransfer transfer = UnavailableBackgroundTransfer();
      expect(transfer.isAvailable, isFalse);
      expect(
        transfer.enqueue('/tmp/a.pdf', mimeType: 'application/pdf'),
        throwsA(anything),
        reason:
            'a Dart-side "background" upload is one iOS stops seconds after the user '
            'switches apps — which is the scenario FR-DOC-04 was written for',
      );
    });
  });

  group('DOC1-T05 — airplane mode: the queue waits, then carries on (DoD)', () {
    late _FakeProbe probe;
    late ConnectivityMonitor monitor;

    setUp(() {
      probe = _FakeProbe();
      monitor = ConnectivityMonitor(probe: probe);
    });

    tearDown(() => monitor.dispose());

    test('losing the connection pauses rather than failing', () async {
      final _ScriptedUploader uploader = _ScriptedUploader(
        outcomes: <_Outcome>[_Outcome.fail],
      );
      final UploadManager manager = UploadManager(
        uploader: uploader,
        connectivity: monitor,
      );
      addTearDown(manager.dispose);

      probe.reachable = false;
      await monitor.check();

      await manager.enqueue(
        const UploadTask(id: '1', displayName: 'Deed.pdf', totalBytes: 100),
        path: '/tmp/deed.pdf',
        mimeType: 'application/pdf',
      );

      final UploadTask task = manager.taskOf('1')!;
      expect(
        task.state,
        UploadState.waitingForConnection,
        reason: 'NFR-OFF-02: nothing is wrong, so nothing is shown as an error',
      );
      expect(task.offersRetry, isFalse);
    });

    test('the connection returning restarts the queue with no tap', () async {
      final _ScriptedUploader uploader = _ScriptedUploader(
        outcomes: <_Outcome>[_Outcome.fail, _Outcome.succeed],
      );
      final UploadManager manager = UploadManager(
        uploader: uploader,
        connectivity: monitor,
      );
      addTearDown(manager.dispose);

      probe.reachable = false;
      await monitor.check();
      await manager.enqueue(
        const UploadTask(id: '1', displayName: 'Deed.pdf', totalBytes: 100),
        path: '/tmp/deed.pdf',
        mimeType: 'application/pdf',
      );
      expect(manager.taskOf('1')!.state, UploadState.waitingForConnection);

      // Airplane mode off.
      probe.reachable = true;
      await monitor.check();
      await Future<void>.delayed(Duration.zero);

      expect(manager.taskOf('1')!.state, UploadState.completed);
      expect(
        uploader.calls,
        2,
        reason: 'it picked itself up — the user did not have to notice',
      );
    });

    test(
      'a real failure stops after the attempt budget and offers one tap',
      () async {
        final _ScriptedUploader uploader = _ScriptedUploader(
          outcomes: List<_Outcome>.filled(5, _Outcome.fail),
        );
        final UploadManager manager = UploadManager(
          uploader: uploader,
          connectivity: monitor,
          maxAttempts: 3,
        );
        addTearDown(manager.dispose);

        await manager.enqueue(
          const UploadTask(id: '1', displayName: 'Deed.pdf', totalBytes: 100),
          path: '/tmp/deed.pdf',
          mimeType: 'application/pdf',
        );

        expect(manager.taskOf('1')!.state, UploadState.failed);
        expect(manager.taskOf('1')!.offersRetry, isTrue);
        expect(
          uploader.calls,
          3,
          reason:
              'an unbounded retry against a file the server will never accept burns the '
              "user's data in the background for nothing",
        );
      },
    );

    test('a refusal is not sent again, and asks the user once', () async {
      // `WN-223`: a 400 was retried to the full budget, sending the whole file three times
      // for an answer that could not change. The upload the server refuses is the one the
      // user most needs told about, not the one they pay to send twice more.
      final _ScriptedUploader uploader = _ScriptedUploader(
        outcomes: List<_Outcome>.filled(5, _Outcome.refused),
      );
      final UploadManager manager = UploadManager(
        uploader: uploader,
        connectivity: monitor,
        maxAttempts: 3,
      );
      addTearDown(manager.dispose);

      await manager.enqueue(
        const UploadTask(id: '1', displayName: 'Deed.pdf', totalBytes: 100),
        path: '/tmp/deed.pdf',
        mimeType: 'application/pdf',
      );

      expect(manager.taskOf('1')!.state, UploadState.failed);
      expect(manager.taskOf('1')!.offersRetry, isTrue);
      expect(
        uploader.calls,
        1,
        reason:
            'the server had already given its answer; the other two sends bought nothing',
      );
    });

    test('the one tap works, and gives the user a fresh budget', () async {
      final _ScriptedUploader uploader = _ScriptedUploader(
        outcomes: <_Outcome>[
          _Outcome.fail,
          _Outcome.fail,
          _Outcome.fail,
          _Outcome.succeed,
        ],
      );
      final UploadManager manager = UploadManager(
        uploader: uploader,
        connectivity: monitor,
        maxAttempts: 3,
      );
      addTearDown(manager.dispose);

      await manager.enqueue(
        const UploadTask(id: '1', displayName: 'Deed.pdf', totalBytes: 100),
        path: '/tmp/deed.pdf',
        mimeType: 'application/pdf',
      );
      expect(manager.taskOf('1')!.state, UploadState.failed);

      await manager.retry('1');
      expect(manager.taskOf('1')!.state, UploadState.completed);
    });

    test('progress restarts visibly when the endpoint cannot resume', () async {
      final _ScriptedUploader uploader = _ScriptedUploader(
        outcomes: <_Outcome>[_Outcome.failMidway, _Outcome.succeed],
      );
      final UploadManager manager = UploadManager(
        uploader: uploader,
        connectivity: monitor,
        maxAttempts: 3,
      );
      addTearDown(manager.dispose);

      final List<int> seen = <int>[];
      manager.changes.listen((List<UploadTask> tasks) {
        final UploadTask? task = tasks.isEmpty ? null : tasks.first;
        if (task != null) seen.add(task.sentBytes);
      });

      await manager.enqueue(
        const UploadTask(id: '1', displayName: 'Deed.pdf', totalBytes: 100),
        path: '/tmp/deed.pdf',
        mimeType: 'application/pdf',
      );
      await Future<void>.delayed(Duration.zero);

      expect(manager.taskOf('1')!.state, UploadState.completed);
      expect(
        seen,
        contains(0),
        reason:
            'a bar that appears to continue from where it stopped, while the bytes start '
            'again, is how a user concludes the upload is stuck (WN-042)',
      );
    });
  });

  group('DOC1-T06 — every scale, and the pseudo-locale', () {
    testWidgets('the add screen at 100 / 150 / 200 %', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'doc-1/add-document',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) =>
            AddDocumentScreen(onChoose: (DocumentSource _) {}, onBack: () {}),
      );
    });

    testWidgets('the capture screen too', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'doc-1/capture-pages',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => CapturePagesScreen(
          session: CaptureSession(<CapturedPage>[
            const CapturedPage(id: 'a', path: '/tmp/a.jpg'),
            const CapturedPage(id: 'b', path: '/tmp/b.jpg'),
          ]),
          onAddPage: () {},
          onRetake: (String _) {},
          onRemove: (String _) {},
          onMoveUp: (String _) {},
          onMoveDown: (String _) {},
          onDone: () {},
          onBack: () {},
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'doc-1/add-document-pseudo',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) =>
            AddDocumentScreen(onChoose: (DocumentSource _) {}, onBack: () {}),
      );
    });
  });
}

enum _Outcome { succeed, fail, failMidway, refused }

class _ScriptedUploader implements DocumentUploader {
  _ScriptedUploader({required this.outcomes});

  final List<_Outcome> outcomes;
  int calls = 0;

  @override
  bool get supportsResume => false;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async {
    final _Outcome outcome = outcomes[calls.clamp(0, outcomes.length - 1)];
    calls++;
    switch (outcome) {
      case _Outcome.succeed:
        onProgress(100, 100);
        return UploadReceipt(
          fileObjectId: 'file-$calls',
          mimeType: 'application/pdf',
        );
      case _Outcome.failMidway:
        onProgress(60, 100);
        throw StateError('connection lost');
      case _Outcome.fail:
        throw StateError('nope');
      case _Outcome.refused:
        // How a refusal actually arrives: the shell maps the 400 to a `QFailure` and hands
        // it to Dio inside a `DioException`, because Dio needs an exception to reject with.
        throw DioException(
          requestOptions: RequestOptions(),
          error: FailureMapper.of(FailureKind.validation),
        );
    }
  }
}

class _FakeProbe implements ConnectivityProbe {
  bool reachable = true;

  @override
  Future<bool> isReachable() async => reachable;

  /// These doubles stand in for a device-level probe, which cannot see service health —
  /// so they answer with the two states such a probe can genuinely distinguish (WIR-2).
  @override
  Future<Reachability> probe() async =>
      await isReachable() ? Reachability.reachable : Reachability.deviceOffline;
}
