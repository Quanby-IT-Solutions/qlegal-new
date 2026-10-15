import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/data/sealed_pdf_fetch.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';

/// A seal that has not published yet is a wait, not a failure.
///
/// From a device, opening a freshly notarised document out of the Requests list:
///
/// ```
/// GET …/documents/f70fdaf5…/notarized-pdf -> 425
///   {"success":false,"error":{"message":"DocOnChain has not published…"}}
/// ```
///
/// The delivery downloader has always known that `425` means "not yet" — it waits, then
/// raises `NotarizedPdfNotReady` so the screen can say the sealed copy is still being
/// prepared. `HttpIenSigningClient` did a plain `GET`, so the same wait arrived as a
/// `DioException` and the preview reported "something went wrong" over a document that
/// was fine. Both now share one policy.
void main() {
  /// Answers [statuses] in turn, then a real PDF if it runs out of them.
  HttpClientAdapter adapter(List<int> statuses, {List<int>? body}) =>
      _Statuses(statuses, body ?? <int>[0x25, 0x50, 0x44, 0x46, 0x2d]);

  HttpIenSigningClient clientFor(HttpClientAdapter a) => HttpIenSigningClient(
    Dio()..httpClientAdapter = a,
    // The retries are real; the waiting between them is not.
    sleep: (Duration _) async {},
  );

  test('a 425 is waited out, and the seal is returned when it lands', () async {
    final client = clientFor(adapter(<int>[425, 425, 200]));

    final List<int> bytes = await client.notarizedPdf(
      meetingId: '8f825f73',
      documentId: 'f70fdaf5',
    );

    expect(
      bytes.take(4),
      <int>[0x25, 0x50, 0x44, 0x46],
      reason: 'the document was never missing — the vault was still publishing',
    );
  });

  test('a seal that never publishes says so, rather than failing', () async {
    final client = clientFor(adapter(List<int>.filled(30, 425)));

    await expectLater(
      () => client.notarizedPdf(meetingId: 'm', documentId: 'd'),
      throwsA(isA<NotarizedPdfNotReady>()),
      reason:
          'out of patience, not out of hope: the screen says the sealed copy is still '
          'being prepared, which is what the delivery screen has always said',
    );
  });

  test('a real refusal still throws as one', () async {
    final client = clientFor(adapter(<int>[404]));

    await expectLater(
      () => client.notarizedPdf(meetingId: 'm', documentId: 'd'),
      throwsA(isA<DioException>()),
      reason: 'only 425 and 503 mean "not yet"; the shell maps the rest',
    );
  });

  test('an answer that is not a PDF is not accepted as one', () async {
    // The zero-byte "notarized document" a user would take to a bank.
    final client = clientFor(
      adapter(<int>[200], body: <int>[0x7b, 0x7d]),
    );

    await expectLater(
      () => client.notarizedPdf(meetingId: 'm', documentId: 'd'),
      throwsA(isA<NotarizedPdfNotReady>()),
    );
  });

  test('both clients read the same policy', () {
    // Re-exported rather than re-declared, so the two cannot come to disagree about how
    // long "not yet" lasts.
    expect(SealedPdfFetch.retryableStatuses, <int>{425, 503});
  });
}

class _Statuses implements HttpClientAdapter {
  _Statuses(this.statuses, this.body);
  final List<int> statuses;
  final List<int> body;
  int _at = 0;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final int status = _at < statuses.length ? statuses[_at++] : 200;
    return ResponseBody.fromBytes(
      status == 200 ? body : <int>[0x7b, 0x7d],
      status,
    );
  }
}
