import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_screen.dart';
import 'package:mobile/features/documents/presentation/widgets/upload_progress_card.dart';

class _Online implements ConnectivityProbe {
  @override
  Future<bool> isReachable() async => true;

  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

/// Sends every byte, then has assembly refused as too large: exactly what staging did to a
/// 30 MB PDF on 2026-10-06 (`upload_sessions` held 31,458,164 of 31,458,164 bytes, no file).
class _RefusedAtAssembly implements DocumentUploader {
  _RefusedAtAssembly({this.status = 413});

  final int status;
  int sends = 0;

  @override
  bool get supportsResume => true;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async {
    sends++;
    onProgress(31458164, 31458164);
    final RequestOptions request = RequestOptions(
      path: '/files/uploads/u-1/complete',
    );
    // The shell's shape: the typed failure inside the DioException, the response kept.
    throw DioException(
      requestOptions: request,
      response: Response<Object?>(requestOptions: request, statusCode: status),
      type: DioExceptionType.badResponse,
      error: FailureMapper.fromStatus(status),
    );
  }
}

class _NoPicker implements DocumentPicker {
  @override
  Future<DocumentChoice> choose(DocumentSource source) =>
      throw UnimplementedError();
}

/// CON-21 device pass, step 1 — a document over the server's per-file limit.
///
/// A booking attachment is a signable document, capped at 25 MB per file after the server
/// has tried compressing it (`SIGNABLE_DOCUMENT_MAX_BYTES`, `apps/backend/src/modules/v1/
/// files/file-buckets.ts`), and the cap is enforced when the upload is assembled, after
/// every byte has arrived. The phone read that `413` as an unknown failure: "That didn't
/// send" with a Try again that could never succeed. It is now a refusal, said as one.
///
/// **No size check on the phone** (Miguel's call): the server compresses a large scan
/// before measuring it, so a 40 MB photographed PDF can still be accepted, and refusing it
/// early would refuse a document the server would have taken.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  UploadManager manager(DocumentUploader uploader) {
    final UploadManager m = UploadManager(
      uploader: uploader,
      connectivity: ConnectivityMonitor(probe: _Online()),
    );
    addTearDown(m.dispose);
    return m;
  }

  const UploadTask task = UploadTask(
    id: '/tmp/consultation-30mb.pdf#31458164',
    displayName: 'consultation-30mb.pdf',
    totalBytes: 31458164,
  );

  test(
    'a 413 at assembly is a refusal: failed once, no retry offered',
    () async {
      final _RefusedAtAssembly uploader = _RefusedAtAssembly();
      final UploadManager m = manager(uploader);
      await m.enqueue(
        task,
        path: '/tmp/consultation-30mb.pdf',
        mimeType: 'application/pdf',
      );
      final UploadTask after = m.taskOf(task.id)!;
      expect(after.state, UploadState.failed);
      expect(after.refusal, UploadRejection.tooLarge);
      expect(after.offersRetry, isFalse);
      expect(uploader.sends, 1, reason: 'the same 30 MB is never sent again');
    },
  );

  test('a server error is still retried as before', () async {
    final _RefusedAtAssembly uploader = _RefusedAtAssembly(status: 503);
    final UploadManager m = manager(uploader);
    await m.enqueue(
      task,
      path: '/tmp/consultation-30mb.pdf',
      mimeType: 'application/pdf',
    );
    expect(m.taskOf(task.id)!.refusal, isNull);
    expect(uploader.sends, m.maxAttempts);
    expect(m.taskOf(task.id)!.offersRetry, isTrue);
  });

  test(
    'the add-document intake reports it as too large, not as a failed send',
    () async {
      final DocumentIntake intake = DocumentIntake(
        picker: _NoPicker(),
        uploads: manager(_RefusedAtAssembly()),
        constraints: const UploadConstraints.undecided(),
      );
      final IntakeOutcome outcome = await intake.take(const <ChosenDocument>[
        ChosenDocument(
          path: '/tmp/consultation-30mb.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 31458164,
          displayName: 'consultation-30mb.pdf',
        ),
      ]);
      expect(outcome, isA<IntakeRejected>());
      expect((outcome as IntakeRejected).reason, UploadRejection.tooLarge);
    },
  );

  testWidgets('the words: a remedy, never "unsupported", never "try again"', (
    WidgetTester tester,
  ) async {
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
    final String? banner = AddDocumentScreen.rejectionMessage(
      l10n,
      UploadRejection.tooLarge,
      const UploadConstraints.undecided(),
    );
    expect(banner, l10n.docRejectTooLargeServer);
    expect(banner, isNot(l10n.docRejectUnsupported));
    expect(
      UploadProgressCard.labelFor(
        l10n,
        task.copyWith(
          state: UploadState.failed,
          refusal: UploadRejection.tooLarge,
        ),
      ),
      l10n.docUploadRefusedTooLarge,
    );
  });
}
