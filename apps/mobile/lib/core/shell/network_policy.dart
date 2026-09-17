import 'dart:async';
import 'dart:math' as math;

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// HTTP client policy: timeouts, backoff and idempotency (NFR-OFF-07, SEC-01).
///
/// NFR-OFF-07's rule is short and absolute — non-idempotent operations, "notably payment",
/// are never retried without explicit user confirmation. The way that requirement is
/// usually broken is not by someone deciding to retry a payment; it is by a retry
/// interceptor written for reads that nobody remembered to exclude writes from.
///
/// So the policy is an **allow-list, not a deny-list**. A method is auto-retryable only
/// if it appears in [idempotentMethods]. Adding `POST` there is a visible, reviewable,
/// one-line change; forgetting to add it to a deny-list is invisible.
class NetworkPolicy {
  const NetworkPolicy({
    this.maxAttempts = 3,
    this.baseDelay = const Duration(milliseconds: 400),
    this.maxDelay = const Duration(seconds: 8),
  }) : assert(maxAttempts >= 1, 'An attempt count below one sends nothing.');

  /// Methods safe to repeat because repeating them changes nothing.
  ///
  /// `DELETE` is idempotent in the RFC sense — deleting twice leaves the same state — but
  /// it is **excluded on purpose**. DOC-3 deletes documents behind a confirmation, and an
  /// auto-retried delete whose first attempt actually succeeded produces a second
  /// "deleted" outcome for a document the user may have re-created in between. The
  /// theoretical property is not worth the failure mode.
  static const Set<String> idempotentMethods = <String>{
    'GET',
    'HEAD',
    'OPTIONS',
  };

  final int maxAttempts;
  final Duration baseDelay;
  final Duration maxDelay;

  bool allowsAutomaticRetry(String method, QFailure failure) {
    if (!idempotentMethods.contains(method.toUpperCase())) return false;
    return failure.isAutomaticallyRetryable;
  }

  /// Exponential backoff with full jitter.
  ///
  /// Jittered because the failure mode this protects against is correlated: a tower comes
  /// back and every device that was queued retries in the same 400 ms window, which is a
  /// self-inflicted denial of service on the Client's own API.
  Duration delayFor(int attempt, {math.Random? random}) {
    final int exponent = math.min(attempt, 6);
    final int ceiling = math.min(
      baseDelay.inMilliseconds * (1 << exponent),
      maxDelay.inMilliseconds,
    );
    final math.Random rng = random ?? math.Random();
    return Duration(milliseconds: rng.nextInt(math.max(ceiling, 1) + 1));
  }
}

/// One line describing a refused request, for a debug log — never for a screen.
///
/// Reads the response body because that is where the server puts its reason, and the body
/// is the one thing [FailureMapper] inspects and then drops. Bounded so a stack-shaped or
/// HTML error page cannot flood the log, and it names the route so a failure can be tied to
/// the call that caused it.
String describeServerRefusal(DioException error, QFailure failure) {
  final RequestOptions request = error.requestOptions;
  final int? status = error.response?.statusCode;
  final Object? body = error.response?.data;

  final String reason = switch (body) {
    final Map<String, Object?> map =>
      (map['message'] ?? map['error'] ?? map['detail'] ?? map).toString(),
    null => error.message ?? error.type.name,
    _ => body.toString(),
  };

  final String trimmed = reason.replaceAll(RegExp(r'\s+'), ' ').trim();
  final String bounded = trimmed.length > 400
      ? '${trimmed.substring(0, 400)}…'
      : trimmed;

  return '${request.method} ${request.path} -> '
      '${status ?? '-'} ${failure.kind.name} :: $bounded';
}

/// Applies [NetworkPolicy] to a Dio client and keeps [ConnectivityMonitor] honest.
///
/// Everything leaving this interceptor as an error is a [QFailure]. Nothing above it ever
/// sees a `DioException`, which is what makes FR-GEN-05 a property of the architecture
/// rather than of each screen's catch block.
class ShellInterceptor extends Interceptor {
  ShellInterceptor({
    required this.policy,
    required this.connectivity,
    required Dio client,
    Future<void> Function(Duration)? sleep,
  }) : _client = client,
       _sleep = sleep ?? Future<void>.delayed;

  final NetworkPolicy policy;
  final ConnectivityMonitor connectivity;
  final Dio _client;
  final Future<void> Function(Duration) _sleep;

  /// Set on a request that has already been retried, so the retry's own failure does not
  /// start another chain.
  static const String attemptKey = 'shell.attempt';

  @override
  void onResponse(
    Response<dynamic> response,
    ResponseInterceptorHandler handler,
  ) {
    connectivity.reportSuccess();
    handler.next(response);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final QFailure failure = FailureMapper.map(err);
    final RequestOptions request = err.requestOptions;
    final int attempt = (request.extra[attemptKey] as int?) ?? 0;

    // **The server's reason, kept out of the UI but not out of the debugger.**
    //
    // FR-GEN-05 stops a provider's sentence reaching a user, and [QFailure] enforces it by
    // simply not carrying one — only a code-shaped `serverCode` survives. That is right for
    // the screen and wrong for whoever has to fix the screen: a refusal like
    // "Could not open signing: <vendor fault>" became "Please check the details you
    // entered", and the sentence naming the actual fault was discarded at the boundary with
    // nothing written down. There is no request logging anywhere in this shell, so the only
    // way to recover it was to guess from the copy.
    //
    // Debug builds only. `kDebugMode` is a compile-time constant, so this and the string it
    // builds are tree-shaken out of a release binary — the user-facing guarantee is
    // unchanged, and nothing is logged on a device in the field.
    if (kDebugMode) {
      // `debugPrint`, not `developer.log`. The latter reaches the Dart VM service — the
      // `flutter run` console and DevTools — and never appears in `adb logcat`, which is
      // where anyone debugging a handset actually looks. Written the slow way once already.
      debugPrint('[qlegal.net] ${describeServerRefusal(err, failure)}');
    }

    if (failure.kind == FailureKind.offline) {
      // Confirmed rather than assumed: a single failed request is not proof of an outage,
      // and a banner that appears on one flaky call teaches people to ignore it.
      unawaited(connectivity.reportPossibleLoss());
    }

    if (attempt + 1 < policy.maxAttempts &&
        policy.allowsAutomaticRetry(request.method, failure)) {
      await _sleep(failure.retryAfter ?? policy.delayFor(attempt));
      request.extra[attemptKey] = attempt + 1;
      try {
        final Response<dynamic> response = await _client.fetch<dynamic>(
          request,
        );
        connectivity.reportSuccess();
        handler.resolve(response);
        return;
      } on DioException catch (retryError) {
        // `callFollowingErrorInterceptor: true` — this interceptor's job is to *map*, not
        // to end the conversation. Rejecting without it silently prevents every later
        // error interceptor from running, which is how WIR-7's MFA observer was added,
        // wired correctly, and never once fired.
        handler.reject(_asFailure(retryError), true);
        return;
      }
    }

    handler.reject(_asFailure(err, failure), true);
  }

  DioException _asFailure(DioException source, [QFailure? mapped]) {
    return DioException(
      requestOptions: source.requestOptions,
      response: source.response,
      type: source.type,
      // The typed failure replaces the raw error. `DioException.error` is what a careless
      // `catch (e) => e.toString()` would surface, so what lives there must already be
      // safe to hold — a kind and a support code, never a provider message.
      error: mapped ?? FailureMapper.map(source),
    );
  }
}
