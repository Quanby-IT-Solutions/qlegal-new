import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/features/documents/presentation/screens/capture_pages_screen.dart';

/// Naming a photographed document, and showing that sending it is happening.
///
/// Both reported from a device on the same screen, and they are the two halves of the same
/// gap: the capture screen knew nothing about the document except its pages.
///
/// **The name.** A picked file arrives with one the user chose somewhere else. A capture
/// arrives as whatever `image_picker` wrote to the cache, so `IntakeCompleted.title` — the
/// request's document step, the review screen, the name in front of the notary — was a
/// plugin's temporary filename.
///
/// **The wait.** `onDone` starts one upload per page and the route's `_busy` flag reached
/// `onAddPage` and nothing else: the finishing action stayed lit, the page rows stayed
/// tappable and no progress was drawn, so the longest wait in the flow was indistinguishable
/// from a tap that had been ignored.
void main() {
  late AnalyticsService analytics;

  setUp(() {
    analytics = AnalyticsService(
      sink: RecordingAnalyticsSink(),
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

  CaptureSession twoPages() => const CaptureSession.empty()
      .add(const CapturedPage(id: 'a', path: '/tmp/a.jpg'))
      .add(const CapturedPage(id: 'b', path: '/tmp/b.jpg'));

  Widget screen({
    String? documentName,
    ValueChanged<String>? onNameChanged,
    bool isSending = false,
    UploadTask? upload,
    VoidCallback? onDone,
  }) => CapturePagesScreen(
    session: twoPages(),
    onAddPage: () {},
    onRetake: (String _) {},
    onRemove: (String _) {},
    onMoveUp: (String _) {},
    onMoveDown: (String _) {},
    onDone: onDone ?? () {},
    onBack: () {},
    documentName: documentName,
    onDocumentNameChanged: onNameChanged ?? (String _) {},
    isSending: isSending,
    upload: upload,
  );

  group('the user names the document they photographed', () {
    testWidgets('the field is offered, prefilled rather than empty', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(screen()));
      await tester.pump();

      expect(find.text('Document name'), findsOneWidget);
      expect(
        find.text('Scanned document'),
        findsOneWidget,
        reason:
            'a blank field gating the one action on the screen is worse than a plain '
            'name the user can edit — and the default is still true of the document',
      );
      expect(
        find.text(
          "This is what the notary sees. Change it to something you'll recognise.",
        ),
        findsOneWidget,
        reason:
            'SF-30 — why the name is asked for, before there is anything to correct',
      );
    });

    testWidgets('what the user types is reported back', (
      WidgetTester tester,
    ) async {
      final List<String> typed = <String>[];
      await tester.pumpWidget(
        wrap(
          screen(documentName: 'Scanned document', onNameChanged: typed.add),
        ),
      );
      await tester.pump();

      await tester.enterText(
        find.byKey(const Key('capture-pages-name')),
        'Deed of Sale',
      );
      await tester.pump();

      expect(typed.last, 'Deed of Sale');
    });

    testWidgets('the name the route holds is the one shown', (
      WidgetTester tester,
    ) async {
      // Not "Deed of Sale": that is the field's own hint, so it is in the tree twice by
      // design and the finder could not tell which one it had found.
      await tester.pumpWidget(wrap(screen(documentName: 'Affidavit of Loss')));
      await tester.pump();

      expect(find.text('Affidavit of Loss'), findsOneWidget);
      expect(find.text('Scanned document'), findsNothing);
    });
  });

  group('sending the pages is visible while it happens', () {
    testWidgets('the action says what it is doing and cannot be tapped again', (
      WidgetTester tester,
    ) async {
      int done = 0;
      await tester.pumpWidget(
        wrap(screen(isSending: true, onDone: () => done++)),
      );
      await tester.pump();

      expect(find.text('Sending your pages…'), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsOneWidget);

      await tester.tap(
        find.byKey(const Key('capture-pages-primary-action')),
        warnIfMissed: false,
      );
      await tester.pump();
      expect(
        done,
        0,
        reason:
            'a second tap would queue the same pages a second time — QButton treats a '
            'loading control as disabled, and this is the test that it is passed through',
      );
    });

    testWidgets('progress is drawn from the queue, not a timer', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          screen(
            isSending: true,
            upload: const UploadTask(
              id: 'doc-1',
              displayName: 'Deed of Sale',
              totalBytes: 1000,
              sentBytes: 400,
              state: UploadState.uploading,
              capturePageCount: 2,
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.byKey(const Key('capture-pages-upload')), findsOneWidget);
      expect(find.text('Sending — 40%'), findsOneWidget);
      expect(
        find.byKey(const Key('capture-pages-confirm')),
        findsNothing,
        reason:
            'the confirmation qualifies an action the user has already taken; while the '
            'pages are going, progress is the thing to show in its place',
      );
    });

    testWidgets('an idle screen shows the confirmation and no spinner', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(screen()));
      await tester.pump();

      expect(find.byKey(const Key('capture-pages-confirm')), findsOneWidget);
      expect(find.text('Sending your pages…'), findsNothing);
      expect(find.byKey(const Key('capture-pages-upload')), findsNothing);
    });

    testWidgets('the name cannot be edited mid-send, and says why', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(screen(isSending: true)));
      await tester.pump();

      final TextField field = tester.widget<TextField>(
        find.descendant(
          of: find.byKey(const Key('capture-pages-name')),
          matching: find.byType(TextField),
        ),
      );
      expect(
        field.enabled,
        isFalse,
        reason: 'the title is already on its way up with the first page',
      );
      // SF-08 — the explanation travels with the control it disables, and it is the
      // field's own sentence: the action's line said the same thing, and two identical
      // sentences on one screen read as one sentence drawn twice.
      expect(
        find.text(
          "The name is on its way up with the first page, so it can't be changed now.",
        ),
        findsOneWidget,
      );
    });
  });

  group('the typed name becomes the document title', () {
    Future<IntakeCompleted> takeWith({String? title}) async {
      final DocumentIntake intake = DocumentIntake(
        picker: const _Picker(),
        uploads: UploadManager(
          uploader: _Uploader(),
          connectivity: ConnectivityMonitor(probe: const _Online()),
        ),
        constraints: const UploadConstraints.undecided(),
      );
      final IntakeOutcome outcome = await intake.take(<ChosenDocument>[
        const ChosenDocument(
          path: '/tmp/image_picker7351953293.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 1024,
          displayName: 'image_picker7351953293.jpg',
        ),
      ], title: title);
      return outcome as IntakeCompleted;
    }

    test('the name the user gave wins over the camera\'s filename', () async {
      expect((await takeWith(title: 'Deed of Sale')).title, 'Deed of Sale');
    });

    test(
      'it is trimmed, because a leading space is not part of a name',
      () async {
        expect(
          (await takeWith(title: '  Deed of Sale  ')).title,
          'Deed of Sale',
        );
      },
    );

    test('a cleared field falls back to the file, never to nothing', () async {
      expect(
        (await takeWith(title: '   ')).title,
        'image_picker7351953293',
        reason:
            'an untitled document in front of a notary is worse than an ugly one, so a '
            'blank name is not a name this accepts',
      );
    });

    test(
      'the file routes are untouched: no title, same behaviour as before',
      () async {
        expect((await takeWith()).title, 'image_picker7351953293');
      },
    );
  });
}

class _Online implements ConnectivityProbe {
  const _Online();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

class _Uploader implements DocumentUploader {
  @override
  bool get supportsResume => false;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async =>
      const UploadReceipt(fileObjectId: 'file_1', mimeType: 'application/pdf');
}

class _Picker implements DocumentPicker {
  const _Picker();
  @override
  Future<DocumentChoice> choose(DocumentSource source) async =>
      const DocumentChoiceCancelled();
}
