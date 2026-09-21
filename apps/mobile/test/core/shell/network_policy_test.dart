import 'dart:math' as math;

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/shell.dart';

/// NFR-OFF-07 — sensible timeouts and backoff, and **never** an automatic retry of a
/// non-idempotent operation.
void main() {
  late _FakeProbe probe;
  late ConnectivityMonitor monitor;

  setUp(() {
    probe = _FakeProbe();
    monitor = ConnectivityMonitor(probe: probe);
    addTearDown(monitor.dispose);
  });

  group('FND6-T05 — idempotency is an allow-list, not a deny-list', () {
    const NetworkPolicy policy = NetworkPolicy();

    test('reads are retried when the failure is transient', () {
      for (final String method in <String>['GET', 'HEAD', 'OPTIONS', 'get']) {
        expect(
          policy.allowsAutomaticRetry(
            method,
            FailureMapper.of(FailureKind.server),
          ),
          isTrue,
          reason: method,
        );
      }
    });

    test('writes are never retried — payment above all (NFR-OFF-07)', () {
      for (final String method in <String>['POST', 'PUT', 'PATCH', 'DELETE']) {
        for (final FailureKind kind in FailureKind.values) {
          expect(
            policy.allowsAutomaticRetry(method, FailureMapper.of(kind)),
            isFalse,
            reason: '$method must never auto-retry on ${kind.name}',
          );
        }
      }
    });

    test('DELETE is excluded although the RFC calls it idempotent', () {
      // Deleting twice leaves the same state, but an auto-retried delete whose first
      // attempt actually succeeded reports a second success for a document the user may
      // have re-created in between. The property is not worth the failure mode.
      expect(NetworkPolicy.idempotentMethods.contains('DELETE'), isFalse);
    });

    test('a read is still not retried when retrying cannot help', () {
      for (final FailureKind kind in <FailureKind>[
        FailureKind.offline,
        FailureKind.unauthorized,
        FailureKind.forbidden,
        FailureKind.notFound,
        FailureKind.conflict,
        FailureKind.validation,
        FailureKind.unknown,
      ]) {
        expect(
          policy.allowsAutomaticRetry('GET', FailureMapper.of(kind)),
          isFalse,
          reason: kind.name,
        );
      }
    });
  });

  group('FND6-T06 — backoff grows, is capped, and is jittered', () {
    const NetworkPolicy policy = NetworkPolicy();

    test('the ceiling grows with the attempt and stops at maxDelay', () {
      // Seeded to the top of the jitter range so the ceiling itself is observable.
      Duration ceiling(int attempt) =>
          policy.delayFor(attempt, random: _MaxRandom());

      expect(ceiling(0), const Duration(milliseconds: 400));
      expect(ceiling(1), const Duration(milliseconds: 800));
      expect(ceiling(2), const Duration(milliseconds: 1600));
      expect(ceiling(10), policy.maxDelay, reason: 'capped, not unbounded');
    });

    test(
      'jitter spreads retries, so a tower coming back is not a thundering herd',
      () {
        final Set<int> observed = <int>{
          for (int i = 0; i < 40; i++) policy.delayFor(3).inMilliseconds,
        };
        expect(
          observed.length,
          greaterThan(1),
          reason:
              'without jitter every queued device retries in the same window — a '
              'self-inflicted denial of service on the Client API',
        );
      },
    );
  });

  group(
    'FND6-T07 — the interceptor types every error and tracks connectivity',
    () {
      test('a successful response clears an offline belief', () async {
        probe.reachable = false;
        await monitor.reportPossibleLoss();
        expect(monitor.isOffline, isTrue);

        final Dio dio = Dio();
        final ShellInterceptor interceptor = ShellInterceptor(
          policy: const NetworkPolicy(),
          connectivity: monitor,
          client: dio,
        );
        interceptor.onResponse(
          Response<dynamic>(requestOptions: RequestOptions(path: '/x')),
          ResponseInterceptorHandler(),
        );

        expect(monitor.isOffline, isFalse);
      });

      test(
        'what leaves the interceptor is a QFailure, not a provider error',
        () async {
          final Dio dio = Dio();
          dio.interceptors.add(
            ShellInterceptor(
              policy: const NetworkPolicy(maxAttempts: 1),
              connectivity: monitor,
              client: dio,
              sleep: (Duration _) async {},
            ),
          );
          dio.httpClientAdapter = _FailingAdapter(500);

          Object? caught;
          try {
            await dio.get<dynamic>('http://example.invalid/x');
          } on DioException catch (error) {
            caught = error.error;
          }

          expect(
            caught,
            isA<QFailure>(),
            reason:
                'DioException.error is what a careless catch would stringify, so what lives '
                'there must already be safe to show',
          );
          expect((caught! as QFailure).kind, FailureKind.server);
        },
      );

      test(
        'a read is retried up to the limit; a write is sent exactly once',
        () async {
          Future<int> attemptsFor(String method) async {
            final Dio dio = Dio();
            final _CountingAdapter adapter = _CountingAdapter(500);
            dio.interceptors.add(
              ShellInterceptor(
                policy: const NetworkPolicy(maxAttempts: 3),
                connectivity: monitor,
                client: dio,
                sleep: (Duration _) async {},
              ),
            );
            dio.httpClientAdapter = adapter;
            try {
              await dio.request<dynamic>(
                'http://example.invalid/x',
                options: Options(method: method),
              );
            } on DioException {
              // expected
            }
            return adapter.calls;
          }

          expect(await attemptsFor('GET'), 3);
          expect(
            await attemptsFor('POST'),
            1,
            reason:
                'NFR-OFF-07: a write is never repeated on the user\'s behalf',
          );
        },
      );
    },
  );
}

class _FakeProbe implements ConnectivityProbe {
  bool reachable = true;

  @override
  Future<bool> isReachable() async => reachable;

  /// These doubles stand in for a device-level probe, which cannot see service health —
  /// so they answer with the two states such a probe can genuinely distinguish (WIR-2).
  @override
  Future<Reachability> probe() async =>
      await isReachable() ? Reachability.reachable : Reachability.deviceOffline;
}

/// Always returns the top of the jitter range, making the ceiling observable.
class _MaxRandom implements math.Random {
  @override
  bool nextBool() => true;

  @override
  double nextDouble() => 1;

  @override
  int nextInt(int max) => max - 1;
}

class _FailingAdapter implements HttpClientAdapter {
  _FailingAdapter(this.status);

  final int status;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString('', status);
}

class _CountingAdapter extends _FailingAdapter {
  _CountingAdapter(super.status);

  int calls = 0;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) {
    calls++;
    return super.fetch(options, requestStream, cancelFuture);
  }
}
