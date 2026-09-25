import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';

/// QA-DOC-1 AC3 — a network drop is a pause, not a failure.
///
/// **Watched on a real phone, 2 MB into a 19 MB document.** Airplane Mode produced a red
/// "That didn't send" with a Try again button, beside a banner already reading "No
/// connection right now" — the exact state `UploadManager`'s own class comment forbids. The
/// upload then never resumed on its own; it took a tap.
///
/// The queue asked the **monitor** whether it was offline, and the monitor's status is
/// updated by `reportPossibleLoss()`, which `ShellInterceptor` fires *unawaited* on the very
/// error being handled. So the probe is still in flight when the catch runs and answers
/// "online", while the failure in hand says `offline`. `offline` is not
/// `isAutomaticallyRetryable`, so the task went straight to `failed` on attempt one — and a
/// `failed` task is not one `_onConnectivityChanged` ever wakes.
class _Probe implements ConnectivityProbe {
  bool dropped = false;

  @override
  Future<bool> isReachable() async => !dropped;

  @override
  Future<Reachability> probe() async =>
      dropped ? Reachability.deviceOffline : Reachability.reachable;
}

/// Fails with a typed offline failure, exactly as the shell delivers one, then succeeds.
class _DropsThenRecovers implements DocumentUploader {
  _DropsThenRecovers(this._probe);

  /// The network really goes away, so a probe asked afterwards would say so — the monitor
  /// simply has not been asked yet when the catch runs.
  final _Probe _probe;

  int attempts = 0;

  @override
  bool get supportsResume => true;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async {
    attempts++;
    if (attempts == 1) {
      onProgress(2097152, 19441385);
      _probe.dropped = true;
      throw FailureMapper.of(FailureKind.offline);
    }
    onProgress(19441385, 19441385);
    return const UploadReceipt(fileObjectId: 'file-9');
  }
}

void main() {
  group('DOC1-T10 — a dropped connection pauses the queue (AC3)', () {
    test(
      'the task waits rather than failing, even before the monitor notices',
      () async {
        final _Probe probe = _Probe();
        final ConnectivityMonitor monitor = ConnectivityMonitor(probe: probe);
        final UploadManager manager = UploadManager(
          uploader: _DropsThenRecovers(probe),
          connectivity: monitor,
        );
        addTearDown(manager.dispose);

        await manager.enqueue(
          const UploadTask(
            id: '1',
            displayName: 'qa-doc-1-scan-20mb.pdf',
            totalBytes: 19441385,
          ),
          path: '/tmp/scan.pdf',
          mimeType: 'application/pdf',
        );

        expect(
          manager.taskOf('1')!.state,
          UploadState.waitingForConnection,
          reason:
              'the monitor still reports online because its probe is unawaited, but the '
              'failure in hand is FailureKind.offline. Reading the monitor instead of the '
              'failure drew a red "That didn\'t send" beside a "No connection" banner, and '
              'left a task no reconnect could wake',
        );

        // Nothing is asked of the user while a connection is merely absent.
        expect(manager.taskOf('1')!.offersRetry, isFalse);
      },
    );

    /// The half that matters to AC3's wording: "when the network drops **and returns**".
    test('and it resumes by itself when the connection comes back', () async {
      final _Probe probe = _Probe();
      final ConnectivityMonitor monitor = ConnectivityMonitor(probe: probe);
      final _DropsThenRecovers uploader = _DropsThenRecovers(probe);
      final UploadManager manager = UploadManager(
        uploader: uploader,
        connectivity: monitor,
      );
      addTearDown(manager.dispose);

      await manager.enqueue(
        const UploadTask(
          id: '1',
          displayName: 'qa-doc-1-scan-20mb.pdf',
          totalBytes: 19441385,
        ),
        path: '/tmp/scan.pdf',
        mimeType: 'application/pdf',
      );
      expect(manager.taskOf('1')!.state, UploadState.waitingForConnection);

      // The connection comes back, and the monitor notices.
      probe.dropped = false;
      await monitor.check();
      await Future<void>.delayed(Duration.zero);

      expect(
        manager.taskOf('1')!.state,
        UploadState.completed,
        reason:
            'no tap: the queue picks itself up, which is what the paused state is for',
      );
      expect(uploader.attempts, 2);
    });
  });
}
