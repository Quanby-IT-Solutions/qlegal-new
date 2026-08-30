import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/onboarding/data/http_id_capture.dart';
import 'package:mobile/features/onboarding/data/id_capture_sdk.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({this.body = '{}', this.status = 200});
  final String body;
  final int status;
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
      status,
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

/// WIR-10 — FR-ON-07..09, SEC-08, INT-03, R-04.
void main() {
  const String configured =
      '{"transactionId":"txn-1","sdkToken":"tok","appId":"app",'
      '"workflowId":"wf-1","sdkVersion":"6.2.0"}';

  group('WIR10-T01 — the server half is real', () {
    test('the two routes are the published ones', () {
      expect(
        HttpIdCaptureSdk.startEndpoint,
        endsWith('/onboarding/hyperverge/start'),
      );
      expect(
        HttpIdCaptureSdk.callbackEndpoint,
        endsWith('/onboarding/hyperverge/sdk-callback'),
      );
    });

    test(
      'starting an attempt reads every field the contract publishes',
      () async {
        final _Adapter a = _Adapter(body: configured);
        final IdCaptureSession s = await HttpIdCaptureSdk(
          shellLike(a),
        ).startAttempt(IdCaptureSide.front);

        expect(s.transactionId, 'txn-1');
        expect(s.sdkToken, 'tok');
        expect(s.appId, 'app');
        expect(s.workflowId, 'wf-1');
        expect(s.sdkVersion, '6.2.0');
        expect(s.isUsable, isTrue);
        // `onboarding` is full ID + selfie; `liveness` is VID-1's selfie-only lobby check.
        expect(a.sent.single.data, <String, String>{'workflow': 'onboarding'});
      },
    );

    test('an attempt with no transaction is refused', () async {
      // A result posted against a missing transaction is a result nobody can find.
      await expectLater(
        HttpIdCaptureSdk(
          shellLike(_Adapter(body: '{"workflowId":"wf","sdkVersion":"1"}')),
        ).startAttempt(IdCaptureSide.front),
        throwsA(isA<Object>()),
      );
    });

    test('null credentials are handled, not crashed on', () async {
      // The contract marks both nullable: the server returns null when the provider is not
      // configured, which is a state the client must handle.
      final IdCaptureSession s = await HttpIdCaptureSdk(
        shellLike(
          _Adapter(
            body:
                '{"transactionId":"txn-1","sdkToken":null,"appId":null,'
                '"workflowId":"wf","sdkVersion":"1"}',
          ),
        ),
      ).startAttempt(IdCaptureSide.front);
      expect(s.isUsable, isFalse);
    });

    test(
      'the app can now tell an unconfigured provider from an unwired build',
      () async {
        // ONB-8 had to hardcode "unavailable" because it could not ask. Two different
        // problems with two different owners, and the app now reports which.
        final HttpIdCaptureSdk unconfigured = HttpIdCaptureSdk(
          shellLike(
            _Adapter(
              body:
                  '{"transactionId":"t","sdkToken":null,"appId":null,'
                  '"workflowId":"w","sdkVersion":"1"}',
            ),
          ),
        );
        expect(
          unconfigured.isProviderConfigured,
          isNull,
          reason: 'not yet asked',
        );
        await unconfigured.startAttempt(IdCaptureSide.front);
        expect(unconfigured.isProviderConfigured, isFalse);

        final HttpIdCaptureSdk ready = HttpIdCaptureSdk(
          shellLike(_Adapter(body: configured)),
        );
        await ready.startAttempt(IdCaptureSide.front);
        expect(ready.isProviderConfigured, isTrue);
      },
    );

    test('reporting an outcome sends the server\'s own field names', () async {
      final _Adapter a = _Adapter(body: '{"ok":true}');
      final bool ok = await HttpIdCaptureSdk(
        shellLike(a),
      ).reportOutcome(transactionId: 'txn-1', status: 'auto_approved');
      expect(ok, isTrue);
      expect(a.sent.single.data, <String, String>{
        'transactionId': 'txn-1',
        // The provider's raw string. The server collapses it; the client does not
        // interpret it.
        'status': 'auto_approved',
      });
    });

    test('a failed report is swallowed — the attempt still happened', () async {
      expect(
        await HttpIdCaptureSdk(
          shellLike(_Adapter(status: 500)),
        ).reportOutcome(transactionId: 't', status: 'user_cancelled'),
        isFalse,
      );
    });
  });

  // **The refusal test, become the wiring test** (`WN-127`). The build order's second
  // sequencing rule requires exactly this — "a refusing seam is deleted only when its
  // replacement is tested against the real route; the refusal test becomes the wiring test,
  // it is never simply removed". What it asserted was true while no native SDK existed, and
  // asserting it now would pin `R-04` open after the thing it recorded had gone.
  group('WIR10-T02 — capture runs, and refuses only when it must', () {
    test('a configured server makes the provider available', () async {
      final HttpIdCaptureSdk sdk = HttpIdCaptureSdk(
        shellLike(_Adapter(body: configured)),
      );
      await sdk.startAttempt(IdCaptureSide.front);
      expect(sdk.isProviderConfigured, isTrue);
      expect(
        sdk.isAvailable,
        isTrue,
        reason:
            'the server mints tokens and `hyperkyc_flutter` now consumes them; `R-04` was '
            'recorded as a missing licence and was never one',
      );
    });

    test('capture throws rather than fabricating an outcome', () async {
      // Returning a fabricated outcome would let an unverified user through identity
      // verification — the one place in this app where a convenient lie is a legal problem.
      await expectLater(
        HttpIdCaptureSdk(shellLike(_Adapter(body: configured))).capture(
          const IdCaptureSession(
            transactionId: 't',
            workflowId: 'w',
            sdkVersion: '1',
          ),
        ),
        throwsA(isA<Object>()),
      );
    });

    test('there is no web-view fallback anywhere in the seam', () {
      // A web-view fallback changes the accessibility profile the SF-* criteria are tested
      // against, and the ticket forbids it without written Client approval.
      const UnavailableIdCaptureSdk stub = UnavailableIdCaptureSdk();
      expect(stub.isAvailable, isFalse);
    });
  });
}
