import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/features/documents/data/resumable_uploader.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';

/// QA-DOC-1 AC3 — does an interrupted upload **continue**, across a real retry?
///
/// `BEN5-T03` already claims this and cannot see it. Its fake server is built with
/// `startAt:` — it answers `GET /files/uploads/up-1` with a non-zero `receivedBytes` for a
/// session the client created one line earlier, in the same call. That proves the client
/// *honours* an offset it is handed. It never proves the client can ever *obtain* one,
/// because the shipped server cannot hand one over:
///
/// ```ts
/// // resumable-uploads.service.ts:58 — begin() always INSERTS
/// const [row] = await db.insert(uploadSessions).values({
///   userId, filename, mime, totalBytes, receivedBytes: 0, tempPath,
/// }).returning({ id: uploadSessions.id })
/// ```
///
/// and `ResumableDocumentUploader.send` calls `_begin` at the top of **every** attempt. So
/// each retry mints a brand-new session, asks it how much arrived, is told zero, and sends
/// the document from the start.
///
/// This server behaves the way the deployed one does: a new id per `begin`, and a byte
/// count that belongs to the session being asked about.
class _ServerLikeTheRealOne implements HttpClientAdapter {
  _ServerLikeTheRealOne({this.dropOnAppend});

  /// Drops the connection on this append (1-based, counted across every session), once.
  final int? dropOnAppend;

  final Map<String, BytesBuilder> fragments = <String, BytesBuilder>{};
  final List<String> begun = <String>[];
  int appends = 0;
  int bytesAccepted = 0;
  bool _dropped = false;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final String path = options.path;

    if (options.method == 'POST' && path.endsWith('/files/uploads')) {
      // A fresh row, every time. No lookup by filename, mime or size.
      final String id = 'up-${begun.length + 1}';
      begun.add(id);
      fragments[id] = BytesBuilder();
      return _json('{"uploadId":"$id","receivedBytes":0}');
    }

    final String id = path.split('/').lastWhere((String s) => s.startsWith('up-'),
        orElse: () => '');

    if (options.method == 'GET') {
      return _json('{"uploadId":"$id","receivedBytes":'
          '${fragments[id]?.length ?? 0},"totalBytes":0}');
    }

    if (options.method == 'PATCH') {
      appends++;
      if (dropOnAppend == appends && !_dropped) {
        _dropped = true;
        throw DioException.connectionError(
          requestOptions: options,
          reason: 'the network went away',
        );
      }
      final List<int> chunk = await _collect(requestStream);
      fragments[id]!.add(chunk);
      bytesAccepted += chunk.length;
      return _json('{"receivedBytes":${fragments[id]!.length}}');
    }

    if (path.endsWith('/complete')) {
      return _json('{"fileObjectId":"file-9","mimeType":"application/pdf"}');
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
      ResponseBody.fromString(body, status, headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      });
}

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

void main() {
  late Directory root;
  late File document;
  late List<int> source;

  setUp(() {
    root = Directory.systemTemp.createTempSync('doc1-resume');
    source = List<int>.generate(
      (ResumableDocumentUploader.chunkBytes * 2.5).round(),
      (int i) => i % 251,
    );
    document = File('${root.path}/deed.pdf')..writeAsBytesSync(source);
  });

  tearDown(() {
    if (root.existsSync()) root.deleteSync(recursive: true);
  });

  group('DOC1-T08 — an interrupted upload continues across the retry (AC3)', () {
    test('the second attempt sends only the bytes the first did not', () async {
      // Drops after the first chunk has landed, exactly as a network blip does.
      final _ServerLikeTheRealOne server =
          _ServerLikeTheRealOne(dropOnAppend: 2);
      final UploadManager manager = UploadManager(
        uploader: ResumableDocumentUploader(
          Dio()..httpClientAdapter = server,
        ),
        connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      );
      addTearDown(manager.dispose);

      await manager.enqueue(
        UploadTask(
          id: '1',
          displayName: 'deed.pdf',
          totalBytes: source.length,
        ),
        path: document.path,
        mimeType: 'application/pdf',
      );

      expect(
        manager.taskOf('1')!.state,
        UploadState.completed,
        reason: 'the document did arrive; the question is how much was sent',
      );

      expect(
        server.bytesAccepted,
        source.length,
        reason:
            'AC3: the upload "resumes (chunked) rather than restarting". The server '
            'accepted ${server.bytesAccepted} bytes for a ${source.length}-byte '
            'document, so ${server.bytesAccepted - source.length} bytes were sent a '
            'second time — the whole file again, on the user\'s mobile data',
      );

      expect(
        server.begun,
        hasLength(1),
        reason:
            'a retry that begins a new upload session can never continue the old one: '
            '`begin` inserts a row with receivedBytes 0, so the offset the client then '
            'asks for is always zero. Sessions begun: ${server.begun}',
      );
    });
  });
}
