import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/settings/data/data_rights_client.dart';
import 'package:mobile/features/settings/data/http_data_rights.dart';
import 'package:mobile/features/settings/domain/data_right.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({this.body = '{}'});

  final String body;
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
      200,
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

const String receiptBody =
    '{"reference":"DEL-3F2A9C1","submittedAt":"2026-08-28T10:00:00Z",'
    '"retentionNotice":"Notarized documents already issued stay valid."}';

/// BEN-3 — SEC-12, FR-SET-04, RA 10173.
void main() {
  group('BEN3-T01 — the four routes act on the caller\'s own data', () {
    test('each is the published one', () {
      expect(
        HttpDataRightsClient.consentsEndpoint,
        endsWith('/privacy/consents'),
      );
      expect(
        HttpDataRightsClient.withdrawEndpoint,
        endsWith('/privacy/consents/withdraw'),
      );
      expect(
        HttpDataRightsClient.copyEndpoint,
        endsWith('/privacy/requests/copy'),
      );
      expect(
        HttpDataRightsClient.deletionEndpoint,
        endsWith('/privacy/requests/deletion'),
      );
    });

    test('no request ever names a user', () async {
      // A route that took a user id would be a route that could be pointed at somebody
      // else — which is what separates these from /admin/users/soft-delete.
      final _Adapter a = _Adapter(body: receiptBody);
      final HttpDataRightsClient client = HttpDataRightsClient(shellLike(a));
      await client.requestCopy();
      await client.requestDeletion();
      await client.withdraw('identity_verification');
      for (final RequestOptions request in a.sent) {
        final Map<String, Object?> body = request.data! as Map<String, Object?>;
        expect(body.containsKey('userId'), isFalse, reason: request.path);
      }
    });
  });

  group('BEN3-T02 — consent is per purpose', () {
    test('records are read with their dates', () async {
      final List<ConsentRecordSummary> consents = await HttpDataRightsClient(
        shellLike(
          _Adapter(
            body:
                '[{"purpose":"identity_verification","noticeVersion":"v1",'
                '"lawfulBasis":"consent","agreedAt":"2026-08-01T10:00:00Z",'
                '"withdrawnAt":null,"isWithdrawable":true},'
                '{"purpose":"notarial_record","noticeVersion":"v1",'
                '"lawfulBasis":"legal_obligation","agreedAt":"2026-08-01T10:00:00Z",'
                '"withdrawnAt":null,"isWithdrawable":false}]',
          ),
        ),
      ).consents();

      expect(consents, hasLength(2));
      expect(consents.first.purpose, 'identity_verification');
      expect(consents.first.agreedAt, DateTime.utc(2026, 8, 1, 10));
      // The server's answer, never inferred here: a legal obligation is not withdrawable,
      // and the client does not know that rule.
      expect(consents.first.isWithdrawable, isTrue);
      expect(consents.last.isWithdrawable, isFalse);
    });

    test('a consent with no date is dropped, not shown vaguely', () async {
      // "You agreed at some point" is not a record anyone can act on.
      final List<ConsentRecordSummary> consents = await HttpDataRightsClient(
        shellLike(
          _Adapter(body: '[{"purpose":"marketing","isWithdrawable":true}]'),
        ),
      ).consents();
      expect(consents, isEmpty);
    });

    test(
      'an unreadable list is an error, never "you agreed to nothing"',
      () async {
        // That sentence is false, and is exactly the reassuring lie a privacy screen must
        // not tell (`WN-058`).
        await expectLater(
          HttpDataRightsClient(shellLike(_Adapter(body: '{}'))).consents(),
          throwsA(isA<Object>()),
        );
      },
    );
  });

  group('BEN3-T03 — a receipt is a reference', () {
    test('a deletion receipt carries one, and the right it answers', () async {
      final DataRightReceipt receipt = await HttpDataRightsClient(
        shellLike(_Adapter(body: receiptBody)),
      ).requestDeletion();
      expect(receipt.reference, 'DEL-3F2A9C1');
      expect(receipt.right, DataRight.deleteAccount);
      expect(receipt.submittedAt, DateTime.utc(2026, 8, 28, 10));
    });

    test('a blank reference is refused rather than displayed', () async {
      // "We got it" with nothing to quote is an animation, not a receipt — and showing one
      // would tell the user their request is on file when the app cannot prove it.
      for (final String body in <String>[
        '{"submittedAt":"2026-08-28T10:00:00Z"}',
        '{"reference":"   "}',
        '{"reference":""}',
      ]) {
        await expectLater(
          HttpDataRightsClient(shellLike(_Adapter(body: body))).requestCopy(),
          throwsA(isA<Object>()),
          reason: body,
        );
      }
    });

    test('each enumerated right comes back tagged as itself', () async {
      final HttpDataRightsClient client = HttpDataRightsClient(
        shellLike(_Adapter(body: receiptBody)),
      );
      expect((await client.requestCopy()).right, DataRight.requestCopy);
      // A withdrawal isn't one of the enumerated `DataRight`s any more (BEN-3 defect fix,
      // `data_right.dart`) — it's a per-consent action — so its receipt carries no right.
      expect((await client.withdraw('marketing')).right, isNull);
    });
  });

  group('BEN3-T04 — calling twice records once', () {
    test('every write carries an idempotency key', () async {
      final _Adapter a = _Adapter(body: receiptBody);
      final HttpDataRightsClient client = HttpDataRightsClient(shellLike(a));
      await client.requestCopy();
      await client.requestDeletion();
      await client.withdraw('marketing');

      for (final RequestOptions request in a.sent) {
        final Map<String, Object?> body = request.data! as Map<String, Object?>;
        expect(body['idempotencyKey'], isA<String>(), reason: request.path);
        expect((body['idempotencyKey']! as String).length, greaterThan(8));
      }
    });

    test('the withdrawal names the purpose', () async {
      final _Adapter a = _Adapter(body: receiptBody);
      await HttpDataRightsClient(
        shellLike(a),
      ).withdraw('identity_verification');
      final Map<String, Object?> body =
          a.sent.single.data! as Map<String, Object?>;
      expect(body['purpose'], 'identity_verification');
    });

    test('a fresh key per attempt, so next week is a new request', () async {
      // The key guards against one attempt arriving twice, not against a user deliberately
      // asking again later. A persistent key would silently return the first receipt for a
      // genuine second deletion request.
      final _Adapter a = _Adapter(body: receiptBody);
      final HttpDataRightsClient client = HttpDataRightsClient(shellLike(a));
      await client.requestDeletion();
      await client.requestDeletion();
      final String first =
          (a.sent.first.data! as Map<String, Object?>)['idempotencyKey']!
              as String;
      final String second =
          (a.sent.last.data! as Map<String, Object?>)['idempotencyKey']!
              as String;
      expect(first, isNot(second));
    });
  });

  group('BEN3-T05 — the refusing implementation still exists', () {
    test(
      'it still refuses, for anywhere rights must not be exercised',
      () async {
        const UnavailableDataRightsClient client =
            UnavailableDataRightsClient();
        await expectLater(client.consents(), throwsA(isA<Object>()));
        await expectLater(client.withdraw('p'), throwsA(isA<Object>()));
        await expectLater(client.requestCopy(), throwsA(isA<Object>()));
        await expectLater(client.requestDeletion(), throwsA(isA<Object>()));
      },
    );
  });
}
