import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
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
  _ServerLikeTheRealOne({
    this.dropOnAppend,
    this.failStatusAt,
    this.purgeOnDrop = false,
  });

  /// Drops the connection on this append (1-based, counted across every session), once.
  final int? dropOnAppend;

  /// Which `GET /files/uploads/:id` fails (1-based), if any.
  ///
  /// The case a real phone hit: the chunk timed out because the connection was bad, so the
  /// status request that follows goes over the same bad connection and times out too.
  final int? failStatusAt;

  /// Whether a dropped session is also forgotten — what the abandoned-upload cron does.
  /// This is the only condition that justifies starting again.
  final bool purgeOnDrop;

  final Set<String> purged = <String>{};
  int statusAsked = 0;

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

    final String id = path
        .split('/')
        .lastWhere((String s) => s.startsWith('up-'), orElse: () => '');

    if (options.method == 'GET') {
      statusAsked++;
      if (purged.contains(id)) {
        return _json('{"message":"Upload session was not found"}', status: 404);
      }
      if (statusAsked == failStatusAt) {
        // A **timeout**, which is what the phone actually got: the request went out over
        // a bad connection and no reply came back. It matters which one — `UploadManager`
        // retries a timeout and refuses to auto-retry a connection error it believes it
        // is online for.
        throw DioException.receiveTimeout(
          timeout: const Duration(seconds: 10),
          requestOptions: options,
        );
      }
      return _json(
        '{"uploadId":"$id","receivedBytes":'
        '${fragments[id]?.length ?? 0},"totalBytes":0}',
      );
    }

    if (options.method == 'PATCH') {
      appends++;
      if (dropOnAppend == appends && !_dropped) {
        _dropped = true;
        if (purgeOnDrop) purged.add(id);
        throw DioException.receiveTimeout(
          timeout: const Duration(seconds: 10),
          requestOptions: options,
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
      ResponseBody.fromString(
        body,
        status,
        headers: <String, List<String>>{
          Headers.contentTypeHeader: <String>[Headers.jsonContentType],
        },
      );
}

/// The app's own Dio, so a 404 arrives as `FailureKind.notFound` rather than a bare
/// `DioException`. Without `ShellInterceptor` the uploader cannot tell the two cases apart,
/// which is the distinction under test.
Dio _shellLike(HttpClientAdapter adapter) {
  final Dio dio = Dio()..httpClientAdapter = adapter;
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
      final _ServerLikeTheRealOne server = _ServerLikeTheRealOne(
        dropOnAppend: 2,
      );
      final UploadManager manager = UploadManager(
        uploader: ResumableDocumentUploader(Dio()..httpClientAdapter = server),
        connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      );
      addTearDown(manager.dispose);

      await manager.enqueue(
        UploadTask(id: '1', displayName: 'deed.pdf', totalBytes: source.length),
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

    /// **Failing to ask is not an answer.** Found on a real phone: a chunk timed out with
    /// 13 MB stored, and the status request that followed went over the same bad
    /// connection and timed out too. Treating that as "the session is gone" threw away
    /// every byte of it and restarted a 28 MB upload on mobile data.
    ///
    /// **Driven through the uploader directly, with a bare `Dio`.** `ShellInterceptor`
    /// auto-retries idempotent methods three times, so a single failing `GET` behind it
    /// succeeds on the shell's own retry and never reaches the branch under test — a first
    /// version of this test passed with the fix removed, for exactly that reason.
    test('a status request that fails does not discard the session', () async {
      final _ServerLikeTheRealOne server = _ServerLikeTheRealOne(
        dropOnAppend: 2,
        failStatusAt: 2,
      );
      final ResumableDocumentUploader uploader = ResumableDocumentUploader(
        Dio()..httpClientAdapter = server,
      );

      Future<void> attempt() => uploader.send(
        document.path,
        mimeType: 'application/pdf',
        onProgress: (int _, int _) {},
      );

      // One chunk lands, the next drops.
      await expectLater(attempt(), throwsA(isA<Object>()));
      // The status request goes over the same bad connection, and fails too.
      await expectLater(attempt(), throwsA(isA<Object>()));
      // The connection is back.
      await attempt();

      expect(
        server.begun,
        hasLength(1),
        reason:
            'the connection was bad, not the session — nothing the server said justified '
            'abandoning it. Sessions begun: ${server.begun}',
      );
      expect(
        server.bytesAccepted,
        source.length,
        reason: 'every byte once, across all three attempts',
      );
    });

    /// The one case that *does* justify starting again: the abandoned-upload cron has
    /// removed the fragment, so there is nothing left to continue.
    test('a session the server has purged begins a new one', () async {
      // The fragment is dropped *and* forgotten between attempts, which is what the
      // abandoned-upload cron does. Here there genuinely is nothing to continue.
      final _ServerLikeTheRealOne server = _ServerLikeTheRealOne(
        dropOnAppend: 2,
        purgeOnDrop: true,
      );
      final UploadManager manager = UploadManager(
        uploader: ResumableDocumentUploader(_shellLike(server)),
        connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      );
      addTearDown(manager.dispose);

      await manager.enqueue(
        UploadTask(id: '1', displayName: 'deed.pdf', totalBytes: source.length),
        path: document.path,
        mimeType: 'application/pdf',
      );

      expect(manager.taskOf('1')!.state, UploadState.completed);
      expect(
        server.begun,
        hasLength(2),
        reason:
            'the 404 is the server saying it no longer holds the fragment, which is the '
            'one case where starting again is right',
      );
    });
  });
}
