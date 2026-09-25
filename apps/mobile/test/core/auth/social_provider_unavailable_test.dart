import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// `QA-AUTH-1 F2` — a backend with no Google provider is permanent, not worth retrying.
///
/// The two cases are distinguishable at the wire and the app was discarding the
/// distinction, so a misconfigured deployment told the user "please try again" under a
/// button that could never succeed. Measured against staging on 2026-09-22:
///
///     provider configured, junk token   ->  HTTP 500
///     provider not configured           ->  HTTP 404 PROVIDER_NOT_FOUND
void main() {
  final RequestOptions request = RequestOptions(path: '/auth/sign-in/social');

  DioException rejected(int status) => DioException(
    requestOptions: request,
    // The shell replaces the raw error with a typed failure before rejecting, which is
    // the shape every caller actually sees.
    error: FailureMapper.fromStatus(status),
    response: Response<Object?>(requestOptions: request, statusCode: status),
  );

  test('a 404 is the provider being absent, and is permanent', () {
    expect(isSocialProviderUnavailable(rejected(404)), isTrue);
  });

  test('a 500 is a refused token and stays retryable', () {
    // The case that must NOT withdraw the button: the provider exists, this attempt
    // failed. Withdrawing here would remove a working route on one bad request.
    expect(isSocialProviderUnavailable(rejected(500)), isFalse);
  });

  test('offline and timeout stay retryable', () {
    for (final FailureKind kind in <FailureKind>[
      FailureKind.offline,
      FailureKind.timeout,
      FailureKind.server,
      FailureKind.unauthorized,
    ]) {
      expect(
        isSocialProviderUnavailable(
          DioException(requestOptions: request, error: FailureMapper.of(kind)),
        ),
        isFalse,
        reason: '$kind must not be read as a missing provider',
      );
    }
  });

  test('a directly thrown QFailure is understood too', () {
    // Not every path goes through the interceptor; one that builds a failure itself must
    // not be read as retryable simply because it is unwrapped.
    expect(
      isSocialProviderUnavailable(FailureMapper.of(FailureKind.notFound)),
      isTrue,
    );
  });

  test('an unrelated error is not mistaken for a missing provider', () {
    expect(isSocialProviderUnavailable(StateError('something else')), isFalse);
  });
}
