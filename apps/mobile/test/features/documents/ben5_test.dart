import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/resumable_uploader.dart';

/// A server that actually assembles the bytes, so the assertions are about the file that
/// results rather than about the requests that were made.
class _UploadServer implements HttpClientAdapter {
  _UploadServer({this.startAt = 0, this.failAfterChunks});

  /// Bytes the server already holds — a resume.
  final int startAt;

  /// Drops the connection after this many appends, to model an interruption.
  final int? failAfterChunks;

  final BytesBuilder assembled = BytesBuilder();
  int appends = 0;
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
    final String path = options.path;

    if (options.method == 'POST' && path.endsWith('/files/uploads')) {
      return _json('{"uploadId":"up-1","receivedBytes":0}');
    }
    if (options.method == 'GET' && path.endsWith('/files/uploads/up-1')) {
      // On a resume the server reports what it holds, which may be more than a client
      // that lost its progress believes.
      return _json(
        '{"uploadId":"up-1","receivedBytes":$startAt,"totalBytes":0}',
      );
    }
    if (options.method == 'PATCH') {
      appends++;
      if (failAfterChunks != null && appends > failAfterChunks!) {
        throw DioException.connectionError(
          requestOptions: options,
          reason: 'dropped',
        );
      }
      final List<int> body = await _collect(requestStream);
      assembled.add(body);
      return _json('{"receivedBytes":${startAt + assembled.length}}');
    }
    if (path.endsWith('/complete')) {
      return _json('{"fileObjectId":"file-9"}');
    }
    return _json('{}', status: 404);
  }

  static Future<List<int>> _collect(Stream<Uint8List>? stream) async {
    if (stream == null) return const <int>[];
    final BytesBuilder out = BytesBuilder();
    await for (final Uint8List part in stream) {
      out.add(part);
    }
    return out.takeBytes();
  }

  static ResponseBody _json(String body, {int status = 200}) =>
      ResponseBody.fromString(
        body,
        status,
        headers: <String, List<String>>{
          Headers.contentTypeHeader: <String>[Headers.jsonContentType],
        },
      );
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

/// BEN-5 — FR-DOC-03, NFR-OFF-02.
void main() {
  late Directory root;
  late File document;
  late List<int> source;

  setUp(() {
    root = Directory.systemTemp.createTempSync('ben5');
    // Two and a half chunks, so the last one is a partial and the arithmetic is exercised.
    source = List<int>.generate(
      (ResumableDocumentUploader.chunkBytes * 2.5).round(),
      (int i) => i % 251,
    );
    document = File('${root.path}/deed.pdf')..writeAsBytesSync(source);
  });

  tearDown(() {
    if (root.existsSync()) root.deleteSync(recursive: true);
  });

  group('BEN5-T01 — the routes, and that resume is finally true', () {
    test('the endpoints are the published ones', () {
      expect(
        ResumableDocumentUploader.sessionsEndpoint,
        endsWith('/files/uploads'),
      );
      expect(
        ResumableDocumentUploader.sessionEndpoint('up-1'),
        endsWith('/files/uploads/up-1'),
      );
      expect(
        ResumableDocumentUploader.completeEndpoint('up-1'),
        endsWith('/files/uploads/up-1/complete'),
      );
    });

    test('supportsResume is true — DOC-1 stops saying it restarts', () {
      // The manager has always passed an offset and always had it ignored (`WN-042`).
      expect(ResumableDocumentUploader(Dio()).supportsResume, isTrue);
      expect(
        const UnavailableDocumentUploader().supportsResume,
        isFalse,
        reason: 'the refusing seam is unchanged',
      );
    });

    test('a chunk is well under the server\'s limit', () {
      // Small enough that a failure on a bad connection loses seconds, not minutes.
      expect(ResumableDocumentUploader.chunkBytes, 1024 * 1024);
      expect(ResumableDocumentUploader.chunkBytes, lessThan(16 * 1024 * 1024));
    });
  });

  group('BEN5-T02 — the assembled file is the file', () {
    test('every byte arrives, in order, once', () async {
      final _UploadServer server = _UploadServer();
      final List<int> progress = <int>[];
      final UploadReceipt receipt =
          await ResumableDocumentUploader(shellLike(server)).send(
            document.path,
            mimeType: 'application/pdf',
            onProgress: (int sent, int total) => progress.add(sent),
            offsetBytes: 0,
          );

      expect(receipt.fileObjectId, 'file-9');
      // Byte-identical to a single-shot upload of the same source, which is the criterion.
      expect(server.assembled.toBytes(), source);
      expect(
        server.appends,
        3,
        reason: '2.5 chunks rounds up to three requests',
      );
      // Progress is reported from what the server confirmed, so the bar cannot run ahead
      // of what actually landed.
      expect(progress.first, 0);
      expect(progress.last, source.length);
    });

    test('the session declares the real size and name', () async {
      final _UploadServer server = _UploadServer();
      await ResumableDocumentUploader(shellLike(server)).send(
        document.path,
        mimeType: 'application/pdf',
        onProgress: (int _, int _) {},
      );
      final Map<String, Object?> begin =
          server.sent.first.data! as Map<String, Object?>;
      expect(begin['filename'], 'deed.pdf');
      expect(begin['mimeType'], 'application/pdf');
      expect(begin['totalBytes'], source.length);
    });

    test('each chunk names the offset it belongs at', () async {
      final _UploadServer server = _UploadServer();
      await ResumableDocumentUploader(shellLike(server)).send(
        document.path,
        mimeType: 'application/pdf',
        onProgress: (int _, int _) {},
      );
      final List<Object?> offsets = server.sent
          .where((RequestOptions o) => o.method == 'PATCH')
          .map(
            (RequestOptions o) =>
                o.headers[ResumableDocumentUploader.offsetHeader],
          )
          .toList();
      expect(offsets, <int>[
        0,
        ResumableDocumentUploader.chunkBytes,
        ResumableDocumentUploader.chunkBytes * 2,
      ]);
    });
  });

  group('BEN5-T03 — only the missing bytes are sent', () {
    test('a resume continues from what the server holds', () async {
      // The server's count is authoritative. A client trusting its own tally would
      // continue past a chunk that never landed.
      final int already = ResumableDocumentUploader.chunkBytes * 2;
      final _UploadServer server = _UploadServer(startAt: already);
      final List<int> progress = <int>[];
      await ResumableDocumentUploader(shellLike(server)).send(
        document.path,
        mimeType: 'application/pdf',
        onProgress: (int sent, int total) => progress.add(sent),
        offsetBytes: 0,
      );

      // One chunk, not three: the remaining half.
      expect(server.appends, 1);
      expect(server.assembled.length, source.length - already);
      // And it is the *tail* of the file, not the head sent again.
      expect(server.assembled.toBytes(), source.sublist(already));
      expect(
        progress.first,
        already,
        reason: 'progress starts where the server is',
      );
    });

    test(
      'the offset the caller passed is not trusted over the server',
      () async {
        // DOC-1 passes its own tally; the server may know better after a crash.
        final _UploadServer server = _UploadServer(
          startAt: ResumableDocumentUploader.chunkBytes,
        );
        await ResumableDocumentUploader(shellLike(server)).send(
          document.path,
          mimeType: 'application/pdf',
          onProgress: (int _, int _) {},
          offsetBytes: 0,
        );
        expect(server.appends, 2);
        expect(
          server.assembled.toBytes(),
          source.sublist(ResumableDocumentUploader.chunkBytes),
        );
      },
    );

    test('an interruption stops without claiming success', () async {
      final _UploadServer server = _UploadServer(failAfterChunks: 1);
      await expectLater(
        ResumableDocumentUploader(shellLike(server)).send(
          document.path,
          mimeType: 'application/pdf',
          onProgress: (int _, int _) {},
        ),
        throwsA(isA<Object>()),
      );
      // What did arrive is still there, which is what the next attempt continues from.
      expect(server.assembled.length, ResumableDocumentUploader.chunkBytes);
    });
  });

  group('BEN5-T04 — nothing is assumed on a bad reply', () {
    test('a missing file never reaches the network', () async {
      final _UploadServer server = _UploadServer();
      await expectLater(
        ResumableDocumentUploader(shellLike(server)).send(
          '${root.path}/gone.pdf',
          mimeType: 'application/pdf',
          onProgress: (int _, int _) {},
        ),
        throwsA(isA<Object>()),
      );
      expect(server.sent, isEmpty);
    });

    test('an unreadable offset is not treated as zero', () async {
      // Restarting from zero on a bad reply would send the whole document again, which is
      // the outcome this ticket exists to prevent.
      final _BadOffsetServer server = _BadOffsetServer();
      await expectLater(
        ResumableDocumentUploader(shellLike(server)).send(
          document.path,
          mimeType: 'application/pdf',
          onProgress: (int _, int _) {},
        ),
        throwsA(isA<Object>()),
      );
    });

    test('a session with no id is refused before any bytes are sent', () async {
      final _NoIdServer server = _NoIdServer();
      await expectLater(
        ResumableDocumentUploader(shellLike(server)).send(
          document.path,
          mimeType: 'application/pdf',
          onProgress: (int _, int _) {},
        ),
        throwsA(isA<Object>()),
      );
      expect(server.appends, 0, reason: 'a progress bar over nothing');
    });
  });
}

/// Answers a session, then an offset the client cannot read.
class _BadOffsetServer implements HttpClientAdapter {
  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    options.method == 'POST'
        ? '{"uploadId":"up-1"}'
        : jsonEncode(<String, Object?>{'receivedBytes': 'lots'}),
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}

/// Accepts the session request but names no upload.
class _NoIdServer implements HttpClientAdapter {
  int appends = 0;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (options.method == 'PATCH') appends++;
    return ResponseBody.fromString(
      '{}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
