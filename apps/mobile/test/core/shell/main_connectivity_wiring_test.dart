import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
// Prefixed: this file declares its own `main`, and so does the library under test.
import 'package:mobile/main.dart' as app;

/// Answers every request with a stated status, so the health route can be failed.
class _HealthAdapter implements HttpClientAdapter {
  _HealthAdapter(this.status);

  final int status;
  int calls = 0;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    calls++;
    return ResponseBody.fromString('{"ok":true}', status);
  }
}

/// WIR-2 — the monitor the **app** builds, not the one the provider would have.
///
/// `wir2_test.dart` already proves `HealthConnectivityProbe` itself works, and
/// `shell_provider_test.dart` proves the provider wires one up. Neither asserted what
/// `main` actually constructs, and `main` overrides `connectivityMonitorProvider` — so the
/// app shipped with a bare `DnsConnectivityProbe`, `serviceUnavailable` was unreachable,
/// and every gate passed. These tests close that gap by asserting the seam `main` uses.
void main() {
  Dio dioAnswering(int status) =>
      Dio()..httpClientAdapter = _HealthAdapter(status);

  group('MAIN-T01 — the app distinguishes a service outage from no connection', () {
    test('a service that answers badly reads as a service outage', () async {
      // The device has a connection — the DNS probe resolves the configured host — and the
      // health route answers 500. Telling this user to check their signal would send them
      // to restart a router that is working perfectly.
      final ConnectivityMonitor monitor = app.buildConnectivityMonitor(
        () => dioAnswering(500),
      );

      await monitor.check();

      expect(monitor.status, ConnectivityStatus.serviceUnavailable);
      expect(monitor.status.isServiceOutage, isTrue);
    });

    test('a healthy service reads as online', () async {
      final ConnectivityMonitor monitor = app.buildConnectivityMonitor(
        () => dioAnswering(200),
      );

      await monitor.check();

      expect(monitor.status, ConnectivityStatus.online);
      expect(monitor.isOffline, isFalse);
    });

    test(
      'the probe is resolved lazily, so the client need not exist yet',
      () async {
        // The dependency is circular: the client needs the monitor and the health probe needs
        // the client. Building the monitor must therefore not touch `dio`, or `main` cannot
        // construct one at all.
        late final Dio dio;
        final ConnectivityMonitor monitor = app.buildConnectivityMonitor(
          () => dio,
        );

        // Assigned only now — after construction, before any probe runs.
        dio = dioAnswering(500);

        await monitor.check();

        expect(monitor.status, ConnectivityStatus.serviceUnavailable);
      },
    );
  });
}
