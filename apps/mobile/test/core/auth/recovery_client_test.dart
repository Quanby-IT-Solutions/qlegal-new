import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/recovery.dart';
import 'package:mobile/core/auth/recovery_client.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/shell.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({this.status = 200});
  final int status;

  /// Fixed: every case here turns on the *status*, and a body that varied would suggest
  /// the client reads one. It does not.
  static const String body = '{}';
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

/// `WN-101` — the reset request went to a route that no longer exists.
///
/// AUTH-3 was covered for its routes, its dead-end rule and its throttling, and **nothing
/// asserted the path it posts to**. `better-auth@1.4.12` removed `forget-password` with no
/// alias, so every request 404'd and the screen reported the only thing visible to it: that
/// the link could not be sent.
void main() {
  group('AUTH3-T09 — the published route, and only the published route', () {
    test('it posts to request-password-reset', () async {
      final _Adapter a = _Adapter();
      await HttpRecoveryClient(shellLike(a)).sendResetEmail('juan@example.ph');

      expect(a.sent.single.path, endsWith('/auth/request-password-reset'));
      // The name that 404s. Asserted by absence as well as by presence, because this
      // failed silently for exactly as long as nothing looked.
      expect(a.sent.single.path, isNot(contains('forget-password')));
    });

    test('the redirect is a path, as apps/web sends', () async {
      final _Adapter a = _Adapter();
      await HttpRecoveryClient(shellLike(a)).sendResetEmail('juan@example.ph');

      // Better Auth resolves this against its own browser-visible origin. An absolute URL
      // built from the API origin points at a different host in every environment.
      expect(
        a.sent.single.data,
        containsPair('redirectTo', ApiConstants.passwordResetPath),
      );
      expect(ApiConstants.passwordResetPath, startsWith('/'));
      expect(a.sent.single.data, containsPair('email', 'juan@example.ph'));
    });

    test('a 404 is a failure, not a sent link', () async {
      // The reported behaviour, now asserted: the route being wrong must never read as
      // success to the screen above.
      final ResetEmailOutcome outcome = await HttpRecoveryClient(
        shellLike(_Adapter(status: 404)),
      ).sendResetEmail('juan@example.ph');

      expect(outcome, isNot(ResetEmailOutcome.sent));
    });

    test('a 200 is reported as sent', () async {
      expect(
        await HttpRecoveryClient(
          shellLike(_Adapter()),
        ).sendResetEmail('juan@example.ph'),
        ResetEmailOutcome.sent,
      );
    });
  });
}
