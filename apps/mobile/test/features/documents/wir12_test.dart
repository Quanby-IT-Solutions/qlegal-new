import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/http_document_uploader.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({this.body = '{"fileObjectId":"file-1"}'});
  final String body;
  static const int status = 200;
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    return ResponseBody.fromString(
      body,
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

Dio shellLike(HttpClientAdapter a) {
  final Dio dio = Dio()..httpClientAdapter = a;
  dio.interceptors.add(
    ShellInterceptor(
      policy: const NetworkPolicy(),
      connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      client: dio,
      sleep: (Duration _) async {},
    ),
  );
  return dio;
}

/// WIR-12 — FR-DOC-01..04, SEC-05, NFR-OFF-02.
void main() {
  late Directory dir;
  late File document;

  setUp(() async {
    dir = await Directory.systemTemp.createTemp('wir12');
    document = File('${dir.path}/deed.pdf')..writeAsStringSync('%PDF-1.7 body');
  });

  tearDown(() => dir.delete(recursive: true));

  void noProgress(int sent, int total) {}

  group('WIR12-T01 — FR-DOC-01: the document reaches the server', () {
    test('the route is the published one', () {
      expect(HttpDocumentUploader.endpoint, endsWith('/files/for-open-upload'));
    });

    test('a successful upload returns the server\'s fileObjectId', () async {
      final _Adapter a = _Adapter();
      final UploadReceipt receipt = await HttpDocumentUploader(shellLike(a))
          .send(
            document.path,
            mimeType: 'application/pdf',
            onProgress: noProgress,
          );
      expect(receipt.fileObjectId, 'file-1');
      expect(a.sent.single.method, 'POST');
      expect(a.sent.single.data, isA<FormData>());
    });

    test('the multipart field is named the way the server requires', () async {
      // `Multipart field \`file\` is required` is a BadRequestException, so a wrong key
      // here is a 400 that looks like a rejected document rather than a client bug.
      final _Adapter a = _Adapter();
      await HttpDocumentUploader(shellLike(a)).send(
        document.path,
        mimeType: 'application/pdf',
        onProgress: noProgress,
      );
      final FormData form = a.sent.single.data! as FormData;
      expect(form.files.single.key, 'file');
      expect(form.files.single.value.filename, 'deed.pdf');
      expect(form.files.single.value.contentType.toString(), 'application/pdf');
    });

    test('a 2xx with no id is a failure, not a silent success', () async {
      // It would mean the document is somewhere the app can never refer to again, while
      // the user believes it arrived.
      await expectLater(
        HttpDocumentUploader(shellLike(_Adapter(body: '{}'))).send(
          document.path,
          mimeType: 'application/pdf',
          onProgress: noProgress,
        ),
        throwsA(isA<Object>()),
      );
    });

    test('a file that has vanished is an ordinary state, not a crash', () async {
      // Android reclaims camera temp files, so the file a queued upload names may be gone
      // by the time it runs.
      await expectLater(
        HttpDocumentUploader(shellLike(_Adapter())).send(
          '${dir.path}/never-existed.pdf',
          mimeType: 'application/pdf',
          onProgress: noProgress,
        ),
        throwsA(isA<Object>()),
      );
    });
  });

  group('WIR12-T02 — NFR-OFF-02: resume is honestly unsupported', () {
    test('supportsResume is false, because the route has no ranged variant', () {
      // DOC-1's manager reads this and says "starting again" rather than implying progress
      // was kept. Ignoring an offset silently would be the trap (`WN-042`).
      expect(HttpDocumentUploader(Dio()).supportsResume, isFalse);
    });

    test('an offset is ignored rather than half-honoured', () async {
      // The whole file is sent regardless — which is what `supportsResume: false` promises,
      // and the manager's copy already says so.
      final _Adapter a = _Adapter();
      await HttpDocumentUploader(shellLike(a)).send(
        document.path,
        mimeType: 'application/pdf',
        onProgress: noProgress,
        offsetBytes: 5,
      );
      final FormData form = a.sent.single.data! as FormData;
      expect(form.files.single.value.length, document.lengthSync());
    });

    test(
      'the shipped fallback still refuses, for surfaces that must not upload',
      () async {
        const DocumentUploader stub = UnavailableDocumentUploader();
        expect(stub.supportsResume, isFalse);
        await expectLater(
          stub.send('x', mimeType: 'application/pdf', onProgress: noProgress),
          throwsA(isA<Object>()),
        );
      },
    );
  });

  group('WIR12-T03 — progress comes from the transport', () {
    test('progress is reported, not estimated', () async {
      // A progress bar that advances on a timer is one that sits at 99% while nothing is
      // happening. Dio reports real send progress; this asserts the callback is wired to
      // it rather than to a simulation.
      final _Adapter a = _Adapter();
      await HttpDocumentUploader(shellLike(a)).send(
        document.path,
        mimeType: 'application/pdf',
        onProgress: noProgress,
      );
      expect(a.sent.single.onSendProgress, isNotNull);
    });
  });
}
