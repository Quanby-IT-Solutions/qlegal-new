import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/services/api/provider_call_options.dart';

/// Walk 2026-10-15: accepting an in-person quote starts the DocOnChain signing project and
/// took 18 s end to end, so on the shared 10 s the phone reported an error for an accept
/// the server had already recorded.
class _Capture implements HttpClientAdapter {
  final List<RequestOptions> requests = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    return ResponseBody.fromString(
      '{"id":"r1","status":"approved"}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  test(
    'accepting a quote waits for the provider, not the shared 10 s',
    () async {
      final _Capture capture = _Capture();
      await HttpRequestClient(
        Dio(BaseOptions(receiveTimeout: const Duration(seconds: 10)))
          ..httpClientAdapter = capture,
      ).acceptReviewQuote('r1');
      final RequestOptions sent = capture.requests.single;
      expect(sent.path, endsWith('/document-review-requests/r1/accept-quote'));
      expect(sent.receiveTimeout, providerCallTimeout);
    },
  );
}
