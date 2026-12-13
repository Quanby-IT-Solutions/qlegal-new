import 'dart:async';

import 'package:dio/dio.dart';

import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';

/// Runs the upload queue (FR-DOC-04, NFR-OFF-02).
///
/// **The connection is watched, not polled.** FND-6's monitor already reports status
/// reactively and PERF-08 bounds battery; a timer asking "are we online yet?" every few
/// seconds is how that budget is spent. When the monitor says the connection is back, the
/// queue picks itself up.
///
/// **An offline pause is not a failure.** `waitingForConnection` is its own state and is
/// never rendered as an error: nothing is wrong, nothing needs the user, and showing a red
/// message with a retry button teaches them the app needs poking when it does not.
class UploadManager {
  UploadManager({
    required DocumentUploader uploader,
    required ConnectivityMonitor connectivity,
    this.maxAttempts = 3,
  }) : _uploader = uploader,
       _connectivity = connectivity {
    // FND-6's monitor is a `ChangeNotifier`, so this listens rather than polls — the
    // reactive-first rule PERF-08 is written against.
    _connectivity.addListener(_onConnectivityChanged);
  }

  final DocumentUploader _uploader;
  final ConnectivityMonitor _connectivity;

  /// After this many tries the task stops retrying itself and waits for the user.
  ///
  /// **Bounded on purpose.** An unbounded retry against a file the server will never
  /// accept is a background loop burning the user's data for nothing, and SF-29 says the
  /// third failure is when help should be offered rather than another attempt.
  final int maxAttempts;

  final Map<String, UploadTask> _tasks = <String, UploadTask>{};
  final StreamController<List<UploadTask>> _changes =
      StreamController<List<UploadTask>>.broadcast();
  bool _draining = false;

  /// The queue, in the order it was added.
  List<UploadTask> get tasks => List<UploadTask>.unmodifiable(_tasks.values);

  Stream<List<UploadTask>> get changes => _changes.stream;

  UploadTask? taskOf(String id) => _tasks[id];

  Future<void> dispose() async {
    _connectivity.removeListener(_onConnectivityChanged);
    await _changes.close();
  }

  /// Adds a document and starts working through the queue.
  Future<void> enqueue(
    UploadTask task, {
    required String path,
    required String mimeType,
  }) async {
    // The sent type is recorded on the task the moment it is queued, so the queue can name
    // the document without waiting for — or depending on — the server saying what it stored.
    _tasks[task.id] = task.copyWith(sentMimeType: mimeType);
    _paths[task.id] = (path, mimeType);
    _emit();
    await _drain();
  }

  final Map<String, (String path, String mimeType)> _paths =
      <String, (String, String)>{};

  /// The user's one tap after a failure (AC 4).
  Future<void> retry(String id) async {
    final UploadTask? task = _tasks[id];
    if (task == null || !task.offersRetry) return;
    // Attempts reset, because this is the user's decision rather than the queue's own
    // persistence: someone who has fixed their wifi and tapped Try again should get three
    // more goes, not be told they have run out.
    _tasks[id] = task.copyWith(
      state: UploadState.queued,
      attempts: 0,
      sentBytes: _uploader.supportsResume ? task.sentBytes : 0,
    );
    _emit();
    await _drain();
  }

  void _onConnectivityChanged() {
    if (_connectivity.isOffline) return;
    bool woke = false;
    for (final UploadTask task in _tasks.values.toList()) {
      if (task.state == UploadState.waitingForConnection) {
        _tasks[task.id] = task.copyWith(state: UploadState.queued);
        woke = true;
      }
    }
    if (woke) {
      _emit();
      _unawaited(_drain());
    }
  }

  Future<void> _drain() async {
    // One at a time. Parallel uploads on a weak connection make every one of them slower
    // and all of them likelier to time out — and the user watching three bars crawl cannot
    // tell whether anything is working.
    if (_draining) return;
    _draining = true;
    try {
      while (true) {
        final UploadTask? next = _nextQueued();
        if (next == null) return;
        await _send(next);
      }
    } finally {
      _draining = false;
    }
  }

  UploadTask? _nextQueued() {
    for (final UploadTask task in _tasks.values) {
      if (task.state == UploadState.queued) return task;
    }
    return null;
  }

  Future<void> _send(UploadTask task) async {
    final (String path, String mimeType)? source = _paths[task.id];
    if (source == null) return;

    _tasks[task.id] = task.copyWith(
      state: UploadState.uploading,
      attempts: task.attempts + 1,
      // Without a resumable endpoint the byte count restarts, and the UI must show that
      // rather than a bar that appears to continue from where it stopped. A progress bar
      // that lies about restarting is how a user concludes the upload is stuck.
      sentBytes: _uploader.supportsResume ? task.sentBytes : 0,
    );
    _emit();

    try {
      final UploadReceipt receipt = await _uploader.send(
        source.$1,
        mimeType: source.$2,
        offsetBytes: _uploader.supportsResume ? task.sentBytes : 0,
        onProgress: (int sent, int total) {
          final UploadTask? current = _tasks[task.id];
          if (current == null) return;
          _tasks[task.id] = current.copyWith(sentBytes: sent);
          _emit();
        },
      );
      _tasks[task.id] = _tasks[task.id]!.copyWith(
        state: UploadState.completed,
        remoteId: receipt.fileObjectId,
        sentBytes: task.totalBytes,
        // The type the server stored, which is what the card shows (`WN-222`). Null on a
        // server that does not report one — `UploadTask.documentType` then falls back to
        // the type that was sent, which is exact for a PDF or a photo and only approximate
        // for a Word document the server may have converted without saying so.
        storedMimeType: receipt.mimeType,
        hasPriorSignatures: receipt.hasPriorSignatures,
      );
    } on Object catch (error) {
      final UploadTask current = _tasks[task.id]!;

      // **Says why** (`WN-221`). This catch recorded nothing, and neither does the network
      // layer, so a failed upload produced "That didn't send" and not one line anywhere
      // explaining it — the same silence `WN-212` cost two rounds on. The kind and support
      // code are what separate a refused file from a dropped connection from a server
      // fault, and none of that reached a log.
      //
      // **Read through the wrapper, not past it** (`WN-223`). `error is QFailure` is the
      // exact test `failureOf` exists to replace: the shell puts the typed failure inside a
      // `DioException`, so this printed `DioException [bad response]: null` — the one line
      // meant to name the reason naming nothing.
      final QFailure? failure = failureOf(error);

      // **The request that just failed knows before the monitor does** (QA-DOC-1 AC3).
      //
      // `isOffline` reads a cached status, and the thing that updates it is
      // `reportPossibleLoss()`, which `ShellInterceptor` fires **unawaited** on this very
      // error. So the monitor is still mid-probe when this catch runs and answers
      // "online", while the failure in hand is `FailureKind.offline`.
      //
      // The consequence was the exact state the class comment above forbids: `offline` is
      // not `isAutomaticallyRetryable`, so a pure connectivity drop went straight to
      // `failed` on attempt one and drew a red "That didn't send" with a Try again button
      // — beside a banner already reading "No connection right now". Worse, a `failed`
      // task is not one `_onConnectivityChanged` wakes, so the upload never resumed by
      // itself: the user had to poke it, which is what `waitingForConnection` exists to
      // make unnecessary. Watched on a real phone, 2 MB into a 19 MB document.
      final bool offline =
          _connectivity.isOffline || failure?.kind == FailureKind.offline;

      QDiagnostics.debugPrint(
        '[upload] attempt ${current.attempts}/$maxAttempts failed for '
        '${current.displayName} (${current.sentBytes}/${current.totalBytes} bytes, '
        'offline=$offline): ${failure == null ? error : '${failure.kind.name} '
                  '[${failure.supportCode}]'}',
      );

      if (offline) {
        // **Parking a task needs something that will wake it** (`WN-220`).
        //
        // `waitingForConnection` is resumed by `_onConnectivityChanged`, which fires on a
        // *change* — and the monitor only rechecks while a recheck timer is running, which
        // only `reportPossibleLoss` and `check` start. A task parked on a monitor that is
        // not watching waits for an event that will never arrive, and because that state
        // is neither terminal nor retryable, `DocumentIntake` waits with it: the wizard's
        // future never completes and the screen sits there for good.
        //
        // Asking the monitor to check guarantees the recheck loop exists. Not awaited: the
        // task is already parked, and the answer arrives as a notification either way.
        _connectivity.check().ignore();
      }
      // **A refusal is not worth repeating** (`WN-223`). `isAutomaticallyRetryable` is
      // `timeout` and `server` only, and nothing asked it: a 400 the server will give again
      // for the same reason was answered by sending the whole file twice more, which on a
      // metered connection costs the user three copies to reach the same answer. An
      // untyped throw is still retried — not recognising an error is no evidence that
      // trying again is pointless.
      final bool worthRetrying = failure?.isAutomaticallyRetryable ?? true;
      // **A document the server refused as too large is a refusal, not a failed send**
      // (CON-21). Assembly is where the per-file limit is applied (`413`), after every byte
      // has arrived; it is not the user's connection and not worth another 30 MB.
      final UploadRejection? refusal = _refusalOf(error);
      _tasks[task.id] = current.copyWith(
        refusal: refusal,
        // Offline is a pause. Anything else, once the attempts are used up — or once the
        // server has refused the file itself — is a failure the user is asked about, and
        // until then the queue tries again itself.
        state: offline
            ? UploadState.waitingForConnection
            : refusal != null ||
                  !worthRetrying ||
                  current.attempts >= maxAttempts
            ? UploadState.failed
            : UploadState.queued,
      );
    }
    _emit();
  }

  /// The server's refusal of the document itself, read from the response status.
  ///
  /// Read off the `DioException` rather than the mapped failure, because `FailureMapper`
  /// folds `413` into `unknown` along with every other status it does not name.
  static UploadRejection? _refusalOf(Object error) {
    if (failureOf(error)?.serverCode == 'PDF_ENCRYPTED' ||
        (error is DioException &&
            FailureMapper.readServerCode(error.response?.data) ==
                'PDF_ENCRYPTED')) {
      return UploadRejection.encryptedPdf;
    }
    return error is DioException && error.response?.statusCode == 413
        ? UploadRejection.tooLarge
        : null;
  }

  void _emit() {
    if (!_changes.isClosed) _changes.add(tasks);
  }
}

/// Private so it cannot shadow `dart:async`'s through a barrel export — the same trap
/// OBS-1 hit.
void _unawaited(Future<void> future) {}
