import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/resumable_uploader.dart';

/// `WN-292` — a server without resumable uploads still takes the document.
///
/// **Reported from a device:** "i choosed another file but it didnt changed the one i
/// uploaded first", with the log underneath it:
///
/// ```
/// POST .../api/v1/files/uploads -> 404 notFound :: Cannot POST /api/v1/files/uploads
/// [upload] attempt 1/3 failed for Screenshot_….jpg (0/891223 bytes, offline=false): notFound
/// ```
///
/// BEN-5's `POST /files/uploads` is on this branch and not on `dev`, and the deployment the
/// app was pointed at was built without it — `POST /files/for-open-upload` answers there,
/// the resumable route 404s. So every document the user chose failed three times against a
/// route that was never going to appear, while the one that works sat beside it.
///
/// A 404 on *beginning* an upload is a fact about the server, not a failure to retry.
void main() {
  late Directory temp;
  late File document;

  setUp(() {
    temp = Directory.systemTemp.createTempSync('wn292');
    document = File('${temp.path}/deed.pdf')..writeAsBytesSync(<int>[1, 2, 3]);
  });

  tearDown(() => temp.deleteSync(recursive: true));

  test(
    'a missing resumable route sends the file in one piece instead',
    () async {
      final _CountingUploader plain = _CountingUploader();
      final ResumableDocumentUploader uploader = ResumableDocumentUploader(
        Dio()..httpClientAdapter = _NoResumableRoute(),
        whenUnsupported: plain,
      );

      final UploadReceipt receipt = await uploader.send(
        document.path,
        mimeType: 'application/pdf',
        onProgress: (int _, int _) {},
      );

      expect(receipt.fileObjectId, 'file-1');
      expect(plain.sends, 1);
    },
  );

  test('and says so, rather than claiming a resume it cannot do', () async {
    final ResumableDocumentUploader uploader = ResumableDocumentUploader(
      Dio()..httpClientAdapter = _NoResumableRoute(),
      whenUnsupported: _CountingUploader(),
    );
    expect(uploader.supportsResume, isTrue);

    await uploader.send(
      document.path,
      mimeType: 'application/pdf',
      onProgress: (int _, int _) {},
    );

    // `UploadManager` reads this to decide whether a retry carries on from an offset. A
    // single multipart POST cannot, and saying otherwise would skip the bytes it never
    // sent.
    expect(uploader.supportsResume, isFalse);
  });

  test('the second file is asked for once, not three times', () async {
    final _CountingUploader plain = _CountingUploader();
    final _NoResumableRoute server = _NoResumableRoute();
    final ResumableDocumentUploader uploader = ResumableDocumentUploader(
      Dio()..httpClientAdapter = server,
      whenUnsupported: plain,
    );

    await uploader.send(
      document.path,
      mimeType: 'application/pdf',
      onProgress: (int _, int _) {},
    );
    await uploader.send(
      document.path,
      mimeType: 'application/pdf',
      onProgress: (int _, int _) {},
    );

    expect(plain.sends, 2);
    expect(
      server.begins,
      1,
      reason:
          'the answer cannot change under a running app, so asking again spends a round '
          'trip on every upload to learn the same thing',
    );
  });
}

/// A server that has `files/for-open-upload` and not `files/uploads`.
class _NoResumableRoute implements HttpClientAdapter {
  int begins = 0;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (options.path.endsWith('/files/uploads')) {
      begins++;
      return ResponseBody.fromString(
        '{"code":"NotFoundException","message":"Cannot POST /api/v1/files/uploads"}',
        404,
        headers: <String, List<String>>{
          Headers.contentTypeHeader: <String>[Headers.jsonContentType],
        },
      );
    }
    return ResponseBody.fromString('{}', 200);
  }
}

class _CountingUploader implements DocumentUploader {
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
    onProgress(3, 3);
    return const UploadReceipt(
      fileObjectId: 'file-1',
      mimeType: 'application/pdf',
    );
  }
}
