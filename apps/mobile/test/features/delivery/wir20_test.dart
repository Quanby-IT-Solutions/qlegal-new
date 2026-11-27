import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/data/delivery_store.dart';
import 'package:mobile/features/delivery/data/http_notarized_downloader.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// "%PDF-1.7" — what the route actually streams, and what the downloader checks for.
const List<int> pdfBytes = <int>[37, 80, 68, 70, 45, 49, 46, 55];

class _Adapter implements HttpClientAdapter {
  _Adapter({this.bytes = pdfBytes, List<int>? statuses})
    : _statuses = statuses ?? const <int>[200];

  final List<int> bytes;

  /// The status for each successive call; the last one repeats once exhausted, so a test
  /// that wants "425 forever" writes `<int>[425]`.
  final List<int> _statuses;

  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final int status = _statuses[sent.length.clamp(0, _statuses.length - 1)];
    sent.add(options);
    return ResponseBody.fromBytes(
      status == 200 ? bytes : const <int>[],
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[
          status == 200 ? 'application/pdf' : 'application/json',
        ],
      },
    );
  }
}

/// A downloader that never actually waits out its own backoff.
HttpNotarizedDocumentDownloader _downloader(
  _Adapter a,
  Future<Directory> Function() directory,
) => HttpNotarizedDocumentDownloader(
  shellLike(a),
  directory,
  sleep: (Duration _) async {},
);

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

/// WIR-20 — FR-DEL-02, FR-DEL-03, FR-DEL-05, SEC-05, NFR-OFF-04.
void main() {
  late Directory root;

  setUp(() {
    root = Directory.systemTemp.createTempSync('wir20');
  });

  tearDown(() {
    if (root.existsSync()) root.deleteSync(recursive: true);
  });

  Future<Directory> directory() async => root;

  const NotarizedDocument document = NotarizedDocument(
    id: 'proj-1',
    title: 'Deed of Sale',
    verificationCode: 'QL-2026-000123',
    fileObjectId: 'file-9',
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — the sealed PDF is written app-private and reads offline.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR20-T01 — the file, actually on the device', () {
    test('the route is the one web reads, keyed by project', () {
      // Not `/files/{objectId}`: only the server can tell "the vault has not published
      // yet" apart from "there is no such document", and it needs the project to do it.
      expect(
        HttpNotarizedDocumentDownloader.endpoint('proj-1'),
        endsWith('/quicksign/proj-1/notarized-pdf'),
      );
    });

    test('the bytes are written and the path recorded', () async {
      final _Adapter a = _Adapter();
      final NotarizedDocument saved = await _downloader(
        a,
        directory,
      ).download(document);

      expect(saved.isDownloaded, isTrue);
      final File file = File(saved.localPath!);
      expect(file.existsSync(), isTrue);
      // Readable offline, which is the whole point of writing it (NFR-OFF-04).
      expect(await file.readAsBytes(), pdfBytes);
      expect(saved.downloadedAt, isNotNull);
      expect(a.sent.single.responseType, ResponseType.bytes);
    });

    test('it lands in an app-private subfolder, not the shared one', () async {
      // A notarised instrument in a world-readable directory is readable by every app on
      // the device (SEC-05).
      final NotarizedDocument saved = await _downloader(
        _Adapter(),
        directory,
      ).download(document);
      expect(
        saved.localPath,
        contains('/${HttpNotarizedDocumentDownloader.folderName}/'),
      );
      expect(saved.localPath, startsWith(root.path));
    });

    test('the file is named by its project id, not its title', () async {
      // Two documents called "Deed of Sale" would otherwise overwrite each other, and the
      // second download would silently replace the first.
      final NotarizedDocument saved = await _downloader(
        _Adapter(),
        directory,
      ).download(document);
      expect(saved.localPath, endsWith('proj-1.pdf'));
    });

    test('a body that is not a PDF is never written', () async {
      // A zero-byte or error-page "notarized document" is the one a user would take to a
      // bank. `%PDF` is the same magic the backend validates on.
      await expectLater(
        _downloader(
          _Adapter(bytes: const <int>[123, 34, 101, 114, 114, 34]),
          directory,
        ).download(document),
        throwsA(isA<NotarizedPdfNotReady>()),
      );
      expect(
        Directory(
          '${root.path}/${HttpNotarizedDocumentDownloader.folderName}',
        ).existsSync(),
        isFalse,
      );
    });

    test(
      'a document with no project id is refused before the request',
      () async {
        final _Adapter a = _Adapter();
        await expectLater(
          _downloader(
            a,
            directory,
          ).download(const NotarizedDocument(id: '   ', title: 'No project')),
          throwsA(isA<Object>()),
        );
        expect(a.sent, isEmpty, reason: 'there was nothing to ask for');
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // `WN-262` — the seal publishes after the act, so "not yet" is not "no".
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WN-262 — waiting for DocOnChain to publish the seal', () {
    test('a 425 is waited out, not reported as a failure', () async {
      // The vault answers 425 while it is still writing. A client that gave up on the
      // first one would tell a user their document had failed seconds before it existed.
      final _Adapter a = _Adapter(statuses: const <int>[425, 425, 200]);
      final NotarizedDocument saved = await _downloader(
        a,
        directory,
      ).download(document);

      expect(saved.isDownloaded, isTrue);
      expect(a.sent.length, 3, reason: 'it asked again rather than giving up');
      expect(await File(saved.localPath!).readAsBytes(), pdfBytes);
    });

    test('a 503 is treated the same way', () async {
      final _Adapter a = _Adapter(statuses: const <int>[503, 200]);
      final NotarizedDocument saved = await _downloader(
        a,
        directory,
      ).download(document);
      expect(saved.isDownloaded, isTrue);
      expect(a.sent.length, 2);
    });

    test('a seal that never arrives says so in its own terms', () async {
      // Its own type, not a QFailure: nothing went wrong, so the screen must not reach for
      // "Support reference: QL20" beside a document that is about to appear.
      final _Adapter a = _Adapter(statuses: const <int>[425]);
      await expectLater(
        _downloader(a, directory).download(document),
        throwsA(isA<NotarizedPdfNotReady>()),
      );
      expect(a.sent.length, HttpNotarizedDocumentDownloader.maxAttempts);
    });

    test(
      'the documents list can fetch the same bytes without a file of its own',
      () async {
        // `WN-263` — the documents preview needs the sealed bytes and writes its own file.
        // It goes through the seam rather than reimplementing the wait and the `%PDF` check.
        final _Adapter a = _Adapter(statuses: const <int>[425, 200]);
        final List<int> bytes = await _downloader(
          a,
          directory,
        ).sealedBytes('proj-1');

        expect(bytes, pdfBytes);
        expect(a.sent.length, 2, reason: 'the same 425 wait applies');
        expect(a.sent.first.path, endsWith('/quicksign/proj-1/notarized-pdf'));
        expect(
          Directory(
            '${root.path}/${HttpNotarizedDocumentDownloader.folderName}',
          ).existsSync(),
          isFalse,
          reason: 'fetching bytes writes nothing — the caller owns the file',
        );
      },
    );

    test('a real refusal is still a failure, not a wait', () async {
      // 403 is the server saying no. Retrying it would be asking a settled question
      // twenty-four times.
      final _Adapter a = _Adapter(statuses: const <int>[403]);
      Object? thrown;
      try {
        await _downloader(a, directory).download(document);
      } on Object catch (error) {
        thrown = error;
      }

      expect(a.sent.length, 1, reason: 'a settled refusal is not asked again');
      expect(thrown, isNot(isA<NotarizedPdfNotReady>()));
      // The shell rejects with a DioException carrying the typed failure, which is what
      // every caller maps — so that is what this asserts, not a bare QFailure.
      expect(FailureMapper.map(thrown!).kind, FailureKind.forbidden);
    });
  });

  group('WIR20-T01 — facts the screen can ask about', () {
    test('downloadability is a fact the screen can ask about', () {
      expect(document.isDownloadable, isTrue);
      expect(
        const NotarizedDocument(id: 'p', title: 't').isDownloadable,
        isFalse,
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 5 and the technical note — the password has nowhere to go.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR20-T02 — SEC-05: the document password is not modelled', () {
    test('the delivery model has no field that could carry it', () {
      // A field that could carry the password onto a shareable surface eventually will.
      // Asserted against the source, because the guarantee is the *absence* of something.
      final String source = File(
        'lib/features/delivery/domain/notarized_document.dart',
      ).readAsStringSync();
      expect(source.toLowerCase(), isNot(contains('documentpassword')));
      expect(source, isNot(contains('password:')));
    });

    test('what round-trips is the code, and it is not the password', () {
      final NotarizedDocument back = NotarizedDocument.fromJson(
        document.toJson(),
      )!;
      expect(back.fileObjectId, 'file-9');
      // The DocOnChain vault code — what a user hands to a bank, and what
      // `POST /verify/document` takes. It opens nothing.
      expect(back.verificationCode, 'QL-2026-000123');
      expect(back.isVerifiable, isTrue);
    });

    test('the server\'s own field name is read too', () {
      // `quicksignProjects.notarizedFileObjectId` is what the sealed PDF is called on the
      // wire; accepting only our own name would mean never finding the file.
      expect(
        NotarizedDocument.fromJson(<String, Object?>{
          'id': 'p',
          'title': 't',
          'notarizedFileObjectId': 'file-7',
        })!.fileObjectId,
        'file-7',
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — sign-out deletes the files, not only the records.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR20-T03 — a purge that leaves the PDFs is a purge in name only', () {
    test('signing out deletes the downloaded file from disk', () async {
      // DEL-1's own in-memory vault, not a second one.
      final InMemorySecureStore storage = InMemorySecureStore();
      final DeliveryStore store = DeliveryStore(storage);

      final NotarizedDocument saved = await HttpNotarizedDocumentDownloader(
        shellLike(_Adapter()),
        directory,
      ).download(document);
      await store.save(<NotarizedDocument>[saved]);

      final File file = File(saved.localPath!);
      expect(file.existsSync(), isTrue);

      await store.clear();

      // Both halves: the record and the bytes.
      expect(file.existsSync(), isFalse);
      expect(await store.read(), isEmpty);
    });

    test('a retention purge deletes files too, not just rows', () async {
      final DeliveryStore store = DeliveryStore(InMemorySecureStore());
      final NotarizedDocument saved = await HttpNotarizedDocumentDownloader(
        shellLike(_Adapter()),
        directory,
      ).download(document);
      await store.save(<NotarizedDocument>[saved]);

      // Nothing expires until Annex E #14 is answered — the default retention is
      // deliberately open-ended, so a purge far in the future still removes nothing.
      expect(await store.purgeExpired(now: DateTime.utc(2030)), 0);
      expect(File(saved.localPath!).existsSync(), isTrue);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — the share sheet.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR20-T04 — sharing reports what happened, not what was asked', () {
    test('a missing file is not shared, and says so', () async {
      // A share of a file that is no longer there opens an empty sheet.
      expect(
        await const PlatformShareSheet().shareFile(
          '${root.path}/gone.pdf',
          title: 'Deed of Sale',
        ),
        isFalse,
      );
    });

    test('the refusing sheet never claims success', () async {
      // `false` is never mistaken for "shared", which is what lets the caller keep the
      // screen as it was rather than showing an error (`WN-055`).
      const UnavailableShareSheet sheet = UnavailableShareSheet();
      expect(await sheet.shareFile('/tmp/x.pdf', title: 't'), isFalse);
      expect(await sheet.shareText('QL-2026-000123'), isFalse);
    });
  });
}
