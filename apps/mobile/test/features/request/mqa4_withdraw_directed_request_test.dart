import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/request/data/request_client.dart';

import 'wir14_test.dart' show shellLike;

/// MQA-4 — "Delete" on a request sent to one notary handed it to the others instead.
///
/// Walked on the Android emulator, 2026-10-27: "Delete this document? ... will be removed.
/// This cannot be undone." on a request directed to Enp Testing left it in Requests as
/// "Waiting for notary"; the server had moved it `pending` -> `open`. `cancel` on `staging`
/// releases a directed request to the open pool and cancels only an unassigned open one,
/// so a second Delete was needed (`open` -> `cancelled`). Miguel's call: Delete withdraws.
void main() {
  Future<List<String>> withdraw(List<String> answers) async {
    final _Sequence adapter = _Sequence(answers);
    await HttpRequestClient(shellLike(adapter)).cancelReviewRequest('r1');
    return adapter.paths;
  }

  test('a directed request released to the pool is cancelled again', () async {
    final List<String> calls = await withdraw(<String>['open', 'cancelled']);
    expect(calls, hasLength(2));
    expect(calls, everyElement(endsWith('/r1/cancel')));
  });

  test('a request cancelled at once is cancelled once', () async {
    expect(await withdraw(<String>['cancelled']), hasLength(1));
  });

  test('a notary-started request closed at once is cancelled once', () async {
    expect(await withdraw(<String>['closed']), hasLength(1));
  });

  test('never more than twice, whatever the server answers', () async {
    expect(await withdraw(<String>['open', 'open', 'open']), hasLength(2));
  });
}

class _Sequence implements HttpClientAdapter {
  _Sequence(this.statuses);
  final List<String> statuses;
  final List<String> paths = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    paths.add(options.path);
    final String status =
        statuses[(paths.length - 1).clamp(0, statuses.length - 1)];
    return ResponseBody.fromString(
      jsonEncode(<String, Object?>{'id': 'r1', 'status': status}),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
