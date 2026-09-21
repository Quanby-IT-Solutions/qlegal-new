import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/payment/data/http_payment_client.dart';
import 'package:mobile/features/payment/data/payment_client.dart';
import 'package:mobile/features/payment/domain/payment_outcome.dart';

/// Answers a scripted sequence, so a poll that changes its mind can be modelled.
class _Adapter implements HttpClientAdapter {
  _Adapter({List<String>? bodies, this.body = '{}'})
    : _bodies = bodies == null ? null : List<String>.of(bodies);

  final List<String>? _bodies;
  final String body;

  /// Every test here drives outcomes through the body, never through a status line.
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
    final List<String>? scripted = _bodies;
    // The last scripted answer repeats: a poll that outlives the script should keep
    // saying the same thing rather than falling off the end into a different one.
    final String answer = scripted == null
        ? body
        : scripted[sent.length - 1 < scripted.length
              ? sent.length - 1
              : scripted.length - 1];
    return ResponseBody.fromString(
      answer,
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

String paymentBody(String status, {bool paid = false, int total = 1120}) =>
    '{"appointmentId":"a1","paymentIntentId":"pi_1","status":"$status",'
    '"paid":$paid,"required":true,"totalFeePhp":$total,'
    '"referenceNumber":"PAY-9","checkoutUrl":"https://pay.example/1",'
    '"breakdown":{"notarialFeePhp":1000,"convenienceFeePhp":0,'
    '"processingFeePhp":0,"vatPhp":120,"totalPhp":$total}}';

/// WIR-15 — FR-REQ-05, FR-REQ-08, FR-REQ-09, INT-06.
void main() {
  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 and AC 5 — success, and a refund is still a payment.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR15-T01 — the outcome is stated, never inferred', () {
    test('the routes are the booking-quote ones, not the in-meeting ones', () {
      // `/appointments/{id}/meeting-payment` is the parallel set for fees added during a
      // session, which WIR-17 owns. Paying for a quote is this one.
      expect(
        HttpPaymentClient.endpoint('a1'),
        endsWith('/appointments/a1/booking-quote/payment'),
      );
      expect(
        HttpPaymentClient.brandsEndpoint('a1'),
        endsWith('/appointments/a1/booking-quote/payment/brands'),
      );
    });

    test('a succeeded payment carries its reference and amount', () async {
      final PaymentAttempt a = await HttpPaymentClient(
        shellLike(_Adapter(body: paymentBody('succeeded', paid: true))),
      ).start('a1');
      expect(a.outcome, PaymentOutcome.succeeded);
      expect(a.intentId, 'pi_1');
      expect(a.amountPhp, 1120);
      expect(a.referenceNumber, 'PAY-9');
      expect(a.hasReceipt, isTrue);
    });

    test('a refund is a completed payment, not a failure', () async {
      // A user whose money came back has certainly paid. Telling them "not paid" is the
      // ambiguity FR-REQ-09 exists to remove.
      final PaymentAttempt a = await HttpPaymentClient(
        shellLike(_Adapter(body: paymentBody('refunded', paid: true))),
      ).start('a1');
      expect(a.outcome, PaymentOutcome.succeeded);
      expect(a.isRefunded, isTrue);
      expect(a.outcome.offersRetry, isFalse);
    });

    test('a paid payment with no status field still reads as paid', () async {
      // `MeetingPaymentStatusSchema` makes `status` nullable. Reporting a settled payment
      // as unknown sends the user to check something already done.
      final PaymentAttempt a = await HttpPaymentClient(
        shellLike(
          _Adapter(
            body:
                '{"appointmentId":"a1","paymentIntentId":"pi_1","status":null,'
                '"paid":true,"required":true,"totalFeePhp":1120}',
          ),
        ),
      ).status('a1');
      expect(a.outcome, PaymentOutcome.succeeded);
      expect(a.amountPhp, 1120);
    });

    test('a body the app cannot describe is refused, never guessed', () async {
      // A payment screen that guesses is wrong half the time, and the half it gets wrong
      // is somebody's money.
      await expectLater(
        HttpPaymentClient(
          shellLike(_Adapter(body: '{"appointmentId":"a1","paid":false}')),
        ).status('a1'),
        throwsA(isA<Object>()),
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — a failure takes nothing and offers a retry.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR15-T02 — a failure is recoverable and says so', () {
    test(
      'failed and cancelled are different, and both offer a retry',
      () async {
        for (final MapEntry<String, PaymentOutcome> entry
            in <String, PaymentOutcome>{
              'failed': PaymentOutcome.failed,
              'cancelled': PaymentOutcome.cancelled,
            }.entries) {
          final PaymentAttempt a = await HttpPaymentClient(
            shellLike(_Adapter(body: paymentBody(entry.key))),
          ).status('a1');
          expect(a.outcome, entry.value);
          expect(a.outcome.offersRetry, isTrue);
          expect(a.outcome.isPaid, isFalse, reason: 'nothing was taken');
        }
      },
    );

    test('backing out at the gateway is not blamed on the user', () {
      // Showing a red error to someone who changed their mind is the app blaming them.
      expect(PaymentOutcome.cancelled.isPaid, isFalse);
      expect(PaymentOutcome.cancelled.resolvesByPolling, isFalse);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — a timeout says the outcome is not yet known.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR15-T03 — WN-046: the fifth outcome is the client\'s own', () {
    test('pending resolves by polling and never offers a retry', () async {
      // A "Try again" on a waiting screen is how a user is charged twice.
      final PaymentAttempt a = await HttpPaymentClient(
        shellLike(_Adapter(body: paymentBody('pending'))),
      ).status('a1');
      expect(a.outcome, PaymentOutcome.pending);
      expect(a.outcome.resolvesByPolling, isTrue);
      expect(a.outcome.offersRetry, isFalse);
    });

    test('processing and pending are one wait, not two screens', () async {
      final PaymentAttempt a = await HttpPaymentClient(
        shellLike(_Adapter(body: paymentBody('processing'))),
      ).status('a1');
      expect(a.outcome, PaymentOutcome.pending);
    });

    test('polling stops the moment the gateway settles', () async {
      final _Adapter adapter = _Adapter(
        bodies: <String>[
          paymentBody('pending'),
          paymentBody('processing'),
          paymentBody('succeeded', paid: true),
        ],
      );
      final PaymentAttempt a = await HttpPaymentClient(shellLike(adapter))
          .awaitResolution(
            'a1',
            interval: const Duration(milliseconds: 1),
            sleep: (Duration _) async {},
          );
      expect(a.outcome, PaymentOutcome.succeeded);
      expect(
        adapter.sent,
        hasLength(3),
        reason: 'it stopped, it did not keep polling',
      );
    });

    test('waiting long enough ends in timedOut, not in a verdict', () async {
      // There is no `timeout` status on the server and there could not be: a timeout is
      // the client deciding it has waited long enough for an answer that never came.
      DateTime now = DateTime.utc(2026, 8, 28, 10);
      final PaymentAttempt a =
          await HttpPaymentClient(
            shellLike(_Adapter(body: paymentBody('pending'))),
          ).awaitResolution(
            'a1',
            timeout: const Duration(minutes: 2),
            interval: const Duration(seconds: 30),
            sleep: (Duration d) async => now = now.add(d),
            clock: () => now,
          );
      expect(a.outcome, PaymentOutcome.timedOut);
      // The identifiers survive, so the screen can say what to quote when checking.
      expect(a.intentId, 'pi_1');
      expect(a.amountPhp, 1120);
      expect(
        a.outcome.offersRetry,
        isFalse,
        reason: 'retrying might pay twice',
      );
      expect(
        a.outcome.isPaid,
        isFalse,
        reason: 'and it must not claim success either',
      );
    });

    test('the wait is bounded by the deadline, not by a poll count', () async {
      DateTime now = DateTime.utc(2026, 8, 28, 10);
      final _Adapter adapter = _Adapter(body: paymentBody('pending'));
      await HttpPaymentClient(shellLike(adapter)).awaitResolution(
        'a1',
        timeout: const Duration(seconds: 9),
        interval: const Duration(seconds: 3),
        sleep: (Duration d) async => now = now.add(d),
        clock: () => now,
      );
      // First read, then three intervals fit inside nine seconds.
      expect(adapter.sent, hasLength(4));
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — no double charge.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR15-T04 — FR-REQ-07: never charged twice', () {
    test('a POST is not in the shell\'s retry allow-list', () {
      // The network half is a property of the transport, not of anyone remembering.
      expect(NetworkPolicy.idempotentMethods, isNot(contains('POST')));
      expect(NetworkPolicy.idempotentMethods, contains('GET'));
    });

    test('a repeat start refreshes the same intent', () async {
      // The server keys the intent to the appointment, so calling again is a refresh. This
      // proves the id comes back unchanged rather than trusting the route's summary.
      final HttpPaymentClient client = HttpPaymentClient(
        shellLike(_Adapter(body: paymentBody('pending'))),
      );
      final PaymentAttempt first = await client.start('a1');
      final PaymentAttempt second = await client.start('a1');
      expect(second.intentId, first.intentId);
    });

    test('the guard blocks the second tap and latches a success', () {
      final PaymentSubmissionGuard guard = PaymentSubmissionGuard();
      expect(guard.begin('a1'), isTrue);
      expect(
        guard.begin('a1'),
        isFalse,
        reason:
            'the first request is still in flight and nothing visibly happened',
      );
      guard.end('a1', succeeded: true);
      expect(
        guard.begin('a1'),
        isFalse,
        reason: 'a paid appointment stays unpayable even after navigating back',
      );
      expect(guard.hasPaid('a1'), isTrue);
    });

    test('a failure releases the guard, because a retry is allowed', () {
      final PaymentSubmissionGuard guard = PaymentSubmissionGuard();
      guard
        ..begin('a1')
        ..end('a1', succeeded: false);
      expect(guard.begin('a1'), isTrue);
    });

    test(
      'checking the status is a GET, so it is never a second charge',
      () async {
        final _Adapter adapter = _Adapter(body: paymentBody('pending'));
        await HttpPaymentClient(shellLike(adapter)).status('a1');
        expect(adapter.sent.single.method, 'GET');
        // Asked precisely when the user returns from the gateway, which is the moment the
        // server's own throttle would otherwise answer with a stale status.
        expect(adapter.sent.single.queryParameters['syncFromRemote'], isTrue);
      },
    );

    test('an option code is sent only when there is one', () async {
      final _Adapter adapter = _Adapter(body: paymentBody('pending'));
      final HttpPaymentClient client = HttpPaymentClient(shellLike(adapter));
      await client.start('a1');
      await client.start('a1', optionCode: 'qrph');
      expect(jsonEncode(adapter.sent.first.data), '{}');
      expect(
        jsonEncode(adapter.sent.last.data),
        '{"paymentOptionCode":"qrph"}',
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // The brand list.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR15-T05 — the ways to pay are the gateway\'s, in its own words', () {
    test('brands are read with their steps intact', () async {
      final List<PaymentBrand> brands = await HttpPaymentClient(
        shellLike(
          _Adapter(
            body:
                '{"integrationProcess":"checkout","brands":['
                '{"code":"qrph","label":"QR Ph","checkoutProcess":"redirect",'
                '"processSummary":"Scan to pay",'
                '"clientSteps":["Open your bank app","Scan the code"]}]}',
          ),
        ),
      ).brands('a1');
      expect(brands.single.code, 'qrph');
      expect(brands.single.label, 'QR Ph');
      // The gateway's own words. A paraphrase of a flow that has since changed is worse
      // than none.
      expect(brands.single.clientSteps, <String>[
        'Open your bank app',
        'Scan the code',
      ]);
    });

    test('an unlabelled brand keeps its code rather than vanishing', () async {
      final List<PaymentBrand> brands = await HttpPaymentClient(
        shellLike(_Adapter(body: '{"brands":[{"code":"gcash"}]}')),
      ).brands('a1');
      expect(brands.single.label, 'gcash');
    });

    test('no brands is a state, not a failure', () async {
      expect(
        await HttpPaymentClient(
          shellLike(
            _Adapter(body: '{"integrationProcess":"checkout","brands":[]}'),
          ),
        ).brands('a1'),
        isEmpty,
      );
    });
  });

  group('WIR15-T06 — the refusing implementation still refuses', () {
    test('both directions throw', () async {
      const UnavailablePaymentClient client = UnavailablePaymentClient();
      await expectLater(client.start('a1'), throwsA(isA<Object>()));
      await expectLater(client.status('a1'), throwsA(isA<Object>()));
    });
  });
}
