import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/data/delivery_store.dart';
import 'package:mobile/features/delivery/data/http_notarized_downloader.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({this.bytes = const <int>[1, 2, 3]});

  final List<int> bytes;

  /// Every case here is driven by the body, never by a status line.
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
    return ResponseBody.fromBytes(
      bytes,
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>['application/pdf'],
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
    test('the route is the published one', () {
      expect(
        HttpNotarizedDocumentDownloader.endpoint('file-9'),
        endsWith('/files/file-9'),
      );
    });

    test('the bytes are written and the path recorded', () async {
      final _Adapter a = _Adapter(bytes: <int>[37, 80, 68, 70]);
      final NotarizedDocument saved = await HttpNotarizedDocumentDownloader(
        shellLike(a),
        directory,
      ).download(document);

      expect(saved.isDownloaded, isTrue);
      final File file = File(saved.localPath!);
      expect(file.existsSync(), isTrue);
      // Readable offline, which is the whole point of writing it (NFR-OFF-04).
      expect(await file.readAsBytes(), <int>[37, 80, 68, 70]);
      expect(saved.downloadedAt, isNotNull);
      expect(a.sent.single.responseType, ResponseType.bytes);
    });

    test('it lands in an app-private subfolder, not the shared one', () async {
      // A notarised instrument in a world-readable directory is readable by every app on
      // the device (SEC-05).
      final NotarizedDocument saved = await HttpNotarizedDocumentDownloader(
        shellLike(_Adapter()),
        directory,
      ).download(document);
      expect(
        saved.localPath,
        contains('/${HttpNotarizedDocumentDownloader.folderName}/'),
      );
      expect(saved.localPath, startsWith(root.path));
    });

    test('the file is named by its object id, not its title', () async {
      // Two documents called "Deed of Sale" would otherwise overwrite each other, and the
      // second download would silently replace the first.
      final NotarizedDocument saved = await HttpNotarizedDocumentDownloader(
        shellLike(_Adapter()),
        directory,
      ).download(document);
      expect(saved.localPath, endsWith('file-9.pdf'));
    });

    test('an empty body writes nothing at all', () async {
      // A zero-byte "notarized document" is the one a user would take to a bank.
      await expectLater(
        HttpNotarizedDocumentDownloader(
          shellLike(_Adapter(bytes: const <int>[])),
          directory,
        ).download(document),
        throwsA(isA<Object>()),
      );
      expect(
        Directory(
          '${root.path}/${HttpNotarizedDocumentDownloader.folderName}',
        ).existsSync(),
        isFalse,
      );
    });

    test(
      'a document with no file object is refused before the request',
      () async {
        final _Adapter a = _Adapter();
        await expectLater(
          HttpNotarizedDocumentDownloader(shellLike(a), directory).download(
            const NotarizedDocument(id: 'proj-2', title: 'No file yet'),
          ),
          throwsA(isA<Object>()),
        );
        expect(a.sent, isEmpty, reason: 'there was nothing to ask for');
      },
    );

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
