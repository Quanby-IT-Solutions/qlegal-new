/// Mobile asks the sign-link route when initiate-signing has no link — as web does.
///
/// Web treats an initiate response without a usable link as a prompt to try the
/// signer-owned fallback, not as a failure. Mobile refused at the first answer, so a
/// session that signed on a laptop failed on a phone.
library;

import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';

const String signUrl = 'https://stg-app.doconchain.com/sign/abc123';
const String plotUrl =
    'https://stg-app.doconchain.com/plot/abc?user_type=ENTERPRISE_API&rm=true';

class _Router implements HttpClientAdapter {
  _Router(this.answers);

  /// Path fragment -> body. Matched in insertion order.
  final Map<String, String> answers;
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
    for (final MapEntry<String, String> entry in answers.entries) {
      if (options.path.contains(entry.key)) {
        return ResponseBody.fromString(
          entry.value,
          200,
          headers: <String, List<String>>{
            Headers.contentTypeHeader: <String>[Headers.jsonContentType],
          },
        );
      }
    }
    return ResponseBody.fromString(
      '{}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

Future<String> _open(_Router router) => HttpIenSigningClient(
  Dio()..httpClientAdapter = router,
).openSigningLink(meetingId: 'm1', documentId: 'd1', email: 'a@b.test');

void main() {
  test(
    'initiate answering with a link is used directly, with no second call',
    () async {
      final _Router router = _Router(<String, String>{
        'initiate-signing': jsonEncode(<String, Object?>{
          'projectUuid': 'p1',
          'link': signUrl,
          'kind': 'sign',
        }),
      });

      expect(await _open(router), signUrl);
      expect(
        router.paths.where((String p) => p.contains('sign-link')),
        isEmpty,
      );
    },
  );

  test('a link inside a data envelope is read rather than refused', () async {
    final _Router router = _Router(<String, String>{
      'initiate-signing': jsonEncode(<String, Object?>{
        'data': <String, Object?>{'link': signUrl},
      }),
    });

    expect(await _open(router), signUrl);
  });

  test('no link on initiate falls back to the sign-link route', () async {
    final _Router router = _Router(<String, String>{
      'sign-link': jsonEncode(<String, Object?>{'signLink': signUrl}),
      'initiate-signing': jsonEncode(<String, Object?>{'projectUuid': 'p1'}),
    });

    expect(await _open(router), signUrl);
    expect(
      router.paths.where((String p) => p.contains('sign-link')),
      isNotEmpty,
    );
  });

  test('the plotting workspace is a conflict, not a signing page', () async {
    final _Router router = _Router(<String, String>{
      'sign-link': jsonEncode(<String, Object?>{'signLink': plotUrl}),
      'initiate-signing': jsonEncode(<String, Object?>{'link': plotUrl}),
    });

    // `conflict` carries copy that says to wait for the notary. `server` would say
    // something broke and invite a retry that cannot succeed until plotting is confirmed.
    await expectLater(
      _open(router),
      throwsA(
        isA<QFailure>().having(
          (QFailure f) => f.kind,
          'kind',
          FailureKind.conflict,
        ),
      ),
    );
  });

  test('neither route answering with anything usable still refuses', () async {
    final _Router router = _Router(<String, String>{});

    await expectLater(
      _open(router),
      throwsA(
        isA<QFailure>().having(
          (QFailure f) => f.kind,
          'kind',
          FailureKind.server,
        ),
      ),
    );
  });
}
