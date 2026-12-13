import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/http_document_uploader.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_signing_options.dart';

class _Online implements ConnectivityProbe {
  const _Online();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

class _Encrypted implements DocumentUploader {
  int sends = 0;
  @override
  bool get supportsResume => false;
  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async {
    sends++;
    final options = RequestOptions(path: '/files/for-open-upload');
    throw DioException(
      requestOptions: options,
      response: Response<Object?>(
        requestOptions: options,
        statusCode: 400,
        data: <String, Object?>{'code': 'PDF_ENCRYPTED'},
      ),
    );
  }
}

/// Signer answers and session length on the upload flow (audit 2, "Signers on create").
void main() {
  Dio fake(List<RequestOptions> seen, Object? Function(RequestOptions) reply) =>
      Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (options, handler) {
              seen.add(options);
              handler.resolve(
                Response<Object?>(
                  requestOptions: options,
                  statusCode: 200,
                  data: reply(options),
                ),
              );
            },
          ),
        );

  test('a count and "not a signer" travel as signingDetails', () async {
    final seen = <RequestOptions>[];
    final dio = fake(
      seen,
      (o) => o.method == 'GET'
          ? <String, Object?>{'firstName': 'Maria', 'lastName': 'Santos'}
          : <String, Object?>{'id': 'review-1'},
    );
    await HttpRequestClient(dio).submit(
      const RequestDraft(
        purpose: AppointmentPurpose.notarization,
        documents: <RequestDocument>[
          RequestDocument(fileObjectIds: <String>['file-1'], title: 'Deed'),
        ],
        mode: SessionMode.remote,
        clientRecordingRequested: false,
        signerCount: 2,
        requesterNotSigner: true,
        sessionMinutes: 60,
      ),
    );
    final body = seen.last.data as Map<String, Object?>;
    expect(body['durationMinutes'], 60);
    final details = (body['documents'] as List).single['signingDetails'] as Map;
    expect(details['clientPartyCount'], 2);
    expect(details['signersPendingNotary'], isTrue);
    expect(details['partyStructure'], 'multiple');
    final party = (details['parties'] as List).single as Map;
    expect(party['name'], 'Maria Santos');
    expect(party['requesterOnly'], isTrue);
    expect(party['signingStatus'], isNull);
  });

  test('an upload reply carrying priorSignatures says so', () async {
    final dir = Directory.systemTemp.createTempSync('ren_upload');
    addTearDown(() => dir.deleteSync(recursive: true));
    final file = File('${dir.path}/a.pdf')..writeAsBytesSync(<int>[1, 2, 3]);
    final dio = fake(
      <RequestOptions>[],
      (_) => <String, Object?>{
        'fileObjectId': 'file-1',
        'priorSignatures': <String, Object?>{'signatureCount': 1},
      },
    );
    final UploadReceipt receipt = await HttpDocumentUploader(
      dio,
    ).send(file.path, mimeType: 'application/pdf', onProgress: (_, _) {});
    expect(receipt.hasPriorSignatures, isTrue);
  });

  test('an encrypted PDF is refused once and named', () async {
    final uploader = _Encrypted();
    final manager = UploadManager(
      uploader: uploader,
      connectivity: ConnectivityMonitor(probe: const _Online()),
    );
    await manager.enqueue(
      const UploadTask(id: 'a', displayName: 'a.pdf', totalBytes: 3),
      path: 'a.pdf',
      mimeType: 'application/pdf',
    );
    await pumpEventQueue();
    expect(manager.taskOf('a')!.refusal, UploadRejection.encryptedPdf);
    expect(uploader.sends, 1);
  });

  testWidgets('the card changes the draft', (tester) async {
    var draft = const RequestDraft();
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: AppTheme.light(),
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, setState) => SingleChildScrollView(
              child: RequestSigningOptions(
                draft: draft,
                asksSessionLength: true,
                onChanged: (next) => setState(() => draft = next),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.byKey(const Key('request-signers-more')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('request-signers-not-me')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('request-session-120')));
    await tester.pumpAndSettle();
    expect(draft.signerCount, 2);
    expect(draft.requesterNotSigner, isTrue);
    expect(draft.sessionMinutes, 120);
  });
}
