import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_screen.dart';
import 'package:mobile/features/documents/presentation/widgets/upload_progress_card.dart';

/// `WN-220` — an upload the user can see, and one that cannot wait for ever.
void main() {
  Widget screen({UploadTask? upload, VoidCallback? onRetry}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: AddDocumentScreen(
        onChoose: (DocumentSource _) {},
        onBack: () {},
        upload: upload,
        onRetryUpload: onRetry,
      ),
    ),
  );

  UploadTask task({
    UploadState state = UploadState.uploading,
    int sent = 512,
    int total = 1024,
    int? pages,
  }) => UploadTask(
    id: 'doc-1',
    displayName: 'Deed of Sale.pdf',
    totalBytes: total,
    sentBytes: sent,
    state: state,
    capturePageCount: pages,
  );

  group('the screen says what the upload is doing', () {
    testWidgets('an idle screen shows no upload card at all', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();
      expect(find.byType(UploadProgressCard), findsNothing);
    });

    testWidgets('a running upload is visible, named, and shows its progress', (
      WidgetTester tester,
    ) async {
      // The whole defect: this screen took no busy state and drew nothing while a chunked
      // upload ran behind it, so picking a file returned the user to an identical screen.
      await tester.pumpWidget(screen(upload: task()));
      await tester.pump();

      expect(find.byType(UploadProgressCard), findsOneWidget);
      expect(find.text('Deed of Sale.pdf'), findsOneWidget);
      expect(find.textContaining('50%'), findsOneWidget);
      expect(find.byType(LinearProgressIndicator), findsOneWidget);
    });

    testWidgets('waiting for a connection is a pause, never an error', (
      WidgetTester tester,
    ) async {
      // Nothing is wrong and nothing needs the user — the queue resumes on its own. A red
      // message with a retry button here teaches them the app needs poking when it does
      // not, so the paused wording carries no retry.
      await tester.pumpWidget(
        screen(upload: task(state: UploadState.waitingForConnection)),
      );
      await tester.pump();

      expect(find.textContaining("back online"), findsOneWidget);
      expect(find.text('Try again'), findsNothing);
      // No determinate bar: one frozen at a fixed fraction reads as a stall.
      expect(find.byType(LinearProgressIndicator), findsNothing);
    });

    testWidgets('a failure offers the one tap that fixes it', (
      WidgetTester tester,
    ) async {
      bool retried = false;
      await tester.pumpWidget(
        screen(
          upload: task(state: UploadState.failed),
          onRetry: () => retried = true,
        ),
      );
      await tester.pump();

      expect(find.textContaining("didn't send"), findsOneWidget);
      await tester.tap(find.text('Try again'));
      await tester.pump();
      expect(retried, isTrue);
    });

    testWidgets('a queued upload says it is waiting for its turn', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(upload: task(state: UploadState.queued)));
      await tester.pump();
      expect(find.textContaining('Waiting to send'), findsOneWidget);
    });

    testWidgets('a multi-page capture is told its pages are kept', (
      WidgetTester tester,
    ) async {
      // AC 4 — saying so is what stops a user retaking photographs they need not retake.
      await tester.pumpWidget(screen(upload: task(pages: 12)));
      await tester.pump();
      expect(find.textContaining('12 pages are saved'), findsOneWidget);
    });

    testWidgets('the choices stay reachable while an upload runs', (
      WidgetTester tester,
    ) async {
      // The card must not replace the screen. A user who changed their mind mid-upload
      // still needs the way back and the other routes.
      await tester.pumpWidget(screen(upload: task()));
      await tester.pump();
      expect(find.text('Upload your document'), findsOneWidget);
      expect(find.byType(UploadProgressCard), findsOneWidget);
    });
  });

  group('an offline pause cannot become a permanent one', () {
    test('parking a task asks the monitor to start watching', () async {
      // `waitingForConnection` is resumed by a connectivity *change*, and the monitor only
      // rechecks while a recheck timer runs. Parked on a monitor that is not watching, the
      // task waits for an event that never comes — and since that state is neither
      // terminal nor retryable, `DocumentIntake` waits with it and the wizard hangs.
      final _CountingProbe probe = _CountingProbe();
      final ConnectivityMonitor monitor = ConnectivityMonitor(probe: probe);
      // Put the monitor offline the way the network layer does, then clear the count so
      // the assertion is about what parking did.
      await monitor.reportPossibleLoss();
      expect(monitor.isOffline, isTrue, reason: 'probe reports unreachable');
      probe.calls = 0;

      final UploadManager manager = UploadManager(
        uploader: const _AlwaysFailingUploader(),
        connectivity: monitor,
      );
      addTearDown(manager.dispose);
      addTearDown(monitor.dispose);

      await manager.enqueue(
        const UploadTask(
          id: 'doc-1',
          displayName: 'Deed of Sale.pdf',
          totalBytes: 1024,
        ),
        path: '/nowhere/deed.pdf',
        mimeType: 'application/pdf',
      );

      expect(
        manager.taskOf('doc-1')?.state,
        UploadState.waitingForConnection,
        reason: 'offline is a pause, not a failure',
      );
      expect(
        probe.calls,
        greaterThan(0),
        reason: 'parking must leave something that will wake the task',
      );
    });

    test('a task waiting on the connection is not offered a retry', () {
      // Offering one during an outage is a button that fails when tapped.
      const UploadTask waiting = UploadTask(
        id: 'doc-1',
        displayName: 'Deed of Sale.pdf',
        totalBytes: 1024,
        state: UploadState.waitingForConnection,
      );
      expect(waiting.offersRetry, isFalse);
      expect(waiting.isTerminal, isFalse);
    });
  });
}

/// Reports unreachable and counts how often it was asked.
class _CountingProbe implements ConnectivityProbe {
  int calls = 0;

  @override
  Future<Reachability> probe() async {
    calls++;
    return Reachability.deviceOffline;
  }

  @override
  Future<bool> isReachable() async => false;
}

/// Fails every send, so the manager takes its failure path.
class _AlwaysFailingUploader implements DocumentUploader {
  const _AlwaysFailingUploader();

  @override
  bool get supportsResume => true;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async => throw StateError('no connection');
}
