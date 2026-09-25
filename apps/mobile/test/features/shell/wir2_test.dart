import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/health_probe.dart';
import 'package:mobile/core/shell/q_connectivity_banner.dart';
import 'package:mobile/core/theme/app_theme.dart';

import '../../support/snapshot_harness.dart';

/// A network probe that answers whatever the test states.
class _Network implements ConnectivityProbe {
  const _Network(this.reachable);
  final bool reachable;
  @override
  Future<bool> isReachable() async => reachable;
  @override
  Future<Reachability> probe() async =>
      reachable ? Reachability.reachable : Reachability.deviceOffline;
}

/// Replies to the health route with a stated status, or throws a stated error.
class _HealthAdapter implements HttpClientAdapter {
  _HealthAdapter({this.status = 200, this.error});
  final int status;
  final Object? error;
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
    if (error != null) throw error!;
    return ResponseBody.fromString('{"ok":true}', status);
  }
}

/// WIR-2 — NFR-OFF-01, FR-GEN-05.
void main() {
  Dio dioWith(HttpClientAdapter adapter) => Dio()..httpClientAdapter = adapter;

  HealthConnectivityProbe probeWith({
    required bool network,
    int status = 200,
    Object? error,
  }) => HealthConnectivityProbe(
    dio: () => dioWith(_HealthAdapter(status: status, error: error)),
    network: _Network(network),
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 & 2 — the two situations are told apart.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR2-T01 — the probe distinguishes whose fault it is', () {
    test('the route is the anonymous readiness one, not a feature route', () {
      // A readiness endpoint is designed to be called often and cheaply. Inferring health
      // from a feature request costs a database query to answer a question nobody asked.
      expect(HealthConnectivityProbe.endpoint, endsWith('/health/ready'));
      expect(HealthConnectivityProbe.endpoint, startsWith('http'));
    });

    test(
      'no network reports deviceOffline, and never asks the service',
      () async {
        final _HealthAdapter adapter = _HealthAdapter();
        final HealthConnectivityProbe p = HealthConnectivityProbe(
          dio: () => dioWith(adapter),
          network: const _Network(false),
        );
        expect(await p.probe(), Reachability.deviceOffline);
        // Asking the health route first would report a service outage to every user on a
        // train in a tunnel.
        expect(adapter.calls, 0);
      },
    );

    test('a network with a healthy service reports reachable', () async {
      expect(await probeWith(network: true).probe(), Reachability.reachable);
      expect(await probeWith(network: true).isReachable(), isTrue);
    });

    test(
      'a network with an unready service reports serviceUnavailable',
      () async {
        // 503 is an unready service answering honestly — read, not thrown.
        expect(
          await probeWith(network: true, status: 503).probe(),
          Reachability.serviceUnavailable,
        );
        expect(
          await probeWith(network: true, status: 500).probe(),
          Reachability.serviceUnavailable,
        );
      },
    );

    test(
      'a timeout with a working connection is the service, not the user',
      () async {
        expect(
          await probeWith(
            network: true,
            error: DioException.connectionTimeout(
              timeout: const Duration(seconds: 1),
              requestOptions: RequestOptions(),
            ),
          ).probe(),
          Reachability.serviceUnavailable,
        );
      },
    );

    test('a connection error with no readable cause is a service outage, not the '
        'user\'s (QA-FND-1 F6)', () async {
      // Previously this fell back to deviceOffline on the bare DioExceptionType alone.
      // An unclassified connectionError gets the same treatment as any other
      // unclassified failure: never blame the device without evidence for it.
      expect(
        await probeWith(
          network: true,
          error: DioException(
            requestOptions: RequestOptions(),
            type: DioExceptionType.connectionError,
          ),
        ).probe(),
        Reachability.serviceUnavailable,
      );
    });

    test('an unclassified failure is never reported as reachable', () async {
      // Defaulting to "fine" would hide exactly the outage this probe exists to report.
      expect(
        await probeWith(network: true, error: StateError('boom')).probe(),
        Reachability.serviceUnavailable,
      );
    });

    test(
      'DNS says only what it knows — it never claims a service outage',
      () async {
        // A name that resolves says the device has a connection and nothing about the API.
        const DnsConnectivityProbe dns = DnsConnectivityProbe(
          host: 'localhost',
        );
        final Reachability r = await dns.probe();
        expect(r, isNot(Reachability.serviceUnavailable));
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // A refused or reset TCP connection is a service outage, not the user's device
  // (QA-FND-1 F6, Linear PAL-5). The network check has already passed by the time any of
  // these fire, so every case here means the device is known reachable.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR2-T04 — connectionError is classified by what actually failed', () {
    /// Builds the `DioException` Dio itself raises for a `connectionError`, carrying a
    /// `SocketException` with the stated errno — matching `io_adapter.dart`'s
    /// `DioException.connectionError(requestOptions: ..., reason: e.message, error: e)`.
    DioException connectionErrorFrom(
      String osMessage,
      int errorCode, {
      String socketMessage = 'connection failed',
    }) => DioException(
      requestOptions: RequestOptions(),
      type: DioExceptionType.connectionError,
      error: SocketException(
        socketMessage,
        osError: OSError(osMessage, errorCode),
      ),
    );

    test('refused (Darwin 61) is a service outage', () async {
      expect(
        await probeWith(
          network: true,
          error: connectionErrorFrom('Connection refused', 61),
        ).probe(),
        Reachability.serviceUnavailable,
      );
    });

    test('refused (Linux/Android 111) is a service outage', () async {
      expect(
        await probeWith(
          network: true,
          error: connectionErrorFrom('Connection refused', 111),
        ).probe(),
        Reachability.serviceUnavailable,
      );
    });

    test('reset (Darwin 54) is a service outage', () async {
      expect(
        await probeWith(
          network: true,
          error: connectionErrorFrom('Connection reset by peer', 54),
        ).probe(),
        Reachability.serviceUnavailable,
      );
    });

    test('reset (Linux/Android 104) is a service outage', () async {
      expect(
        await probeWith(
          network: true,
          error: connectionErrorFrom('Connection reset by peer', 104),
        ).probe(),
        Reachability.serviceUnavailable,
      );
    });

    test('network unreachable (Darwin 51) is the device', () async {
      expect(
        await probeWith(
          network: true,
          error: connectionErrorFrom('Network is unreachable', 51),
        ).probe(),
        Reachability.deviceOffline,
      );
    });

    test('network unreachable (Linux/Android 101) is the device', () async {
      expect(
        await probeWith(
          network: true,
          error: connectionErrorFrom('Network is unreachable', 101),
        ).probe(),
        Reachability.deviceOffline,
      );
    });

    test('host unreachable (Darwin 65) is the device', () async {
      expect(
        await probeWith(
          network: true,
          error: connectionErrorFrom('No route to host', 65),
        ).probe(),
        Reachability.deviceOffline,
      );
    });

    test('host unreachable (Linux/Android 113) is the device', () async {
      expect(
        await probeWith(
          network: true,
          error: connectionErrorFrom('No route to host', 113),
        ).probe(),
        Reachability.deviceOffline,
      );
    });

    test('DNS failure (Darwin errno 8) is the device', () async {
      expect(
        await probeWith(
          network: true,
          error: connectionErrorFrom(
            'nodename nor servname provided, or not known',
            8,
          ),
        ).probe(),
        Reachability.deviceOffline,
      );
    });

    test(
      'DNS failure reported by message only (no stable errno) is the device',
      () async {
        // Android/Linux getaddrinfo failures do not carry one portable errno, so this
        // reads the `dart:io` HttpClient's own message shape instead.
        expect(
          await probeWith(
            network: true,
            error: connectionErrorFrom(
              'Failed host lookup: \'api.qlegal.local\'',
              0,
              socketMessage: 'Failed host lookup: \'api.qlegal.local\'',
            ),
          ).probe(),
          Reachability.deviceOffline,
        );
      },
    );

    test('an unrecognised errno never blames the device', () async {
      // Neither table above names this code: default to our own fault rather than guess.
      expect(
        await probeWith(
          network: true,
          error: connectionErrorFrom('Something else entirely', 9999),
        ).probe(),
        Reachability.serviceUnavailable,
      );
    });

    test('a 503 response is a service outage', () async {
      // Same family as WIR2-T01's 500/503 case, kept here so every AC3/F6 shape reads
      // from one group.
      expect(
        await probeWith(network: true, status: 503).probe(),
        Reachability.serviceUnavailable,
      );
    });

    test('the timeout ruling: a hung connect/receive is a service outage, not '
        'the device (unchanged by this fix)', () async {
      // The probe's own `.timeout()` throws a plain TimeoutException, handled before
      // DioException is ever reached — already correct, and pinned here so the F6 fix
      // stays scoped to the connectionError branch it actually changed.
      expect(
        await probeWith(
          network: true,
          error: DioException.connectionTimeout(
            timeout: const Duration(seconds: 1),
            requestOptions: RequestOptions(),
          ),
        ).probe(),
        Reachability.serviceUnavailable,
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // The monitor carries the distinction through to the UI.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR2-T02 — the monitor keeps the two apart', () {
    test('every consumer that gates behaviour still sees one question', () {
      // `isOffline` means "cannot reach the service" — both non-online states answer it
      // the same way, so the 36 existing consumers need no change.
      expect(ConnectivityStatus.online.isOffline, isFalse);
      expect(ConnectivityStatus.offline.isOffline, isTrue);
      expect(ConnectivityStatus.serviceUnavailable.isOffline, isTrue);
      // The reason is only interesting to the copy.
      expect(ConnectivityStatus.offline.isServiceOutage, isFalse);
      expect(ConnectivityStatus.serviceUnavailable.isServiceOutage, isTrue);
    });

    test('a service outage reaches the monitor as its own status', () async {
      final ConnectivityMonitor m = ConnectivityMonitor(
        probe: probeWith(network: true, status: 503),
      );
      addTearDown(m.dispose);
      await m.check();
      expect(m.status, ConnectivityStatus.serviceUnavailable);
      expect(m.isOffline, isTrue, reason: 'behaviour still gates on it');
    });

    test('a device outage reaches the monitor as offline', () async {
      final ConnectivityMonitor m = ConnectivityMonitor(
        probe: probeWith(network: false),
      );
      addTearDown(m.dispose);
      await m.check();
      expect(m.status, ConnectivityStatus.offline);
    });

    test('recovery clears it', () async {
      final ConnectivityMonitor m = ConnectivityMonitor(
        probe: probeWith(network: true),
      );
      addTearDown(m.dispose);
      expect(await m.check(), isTrue);
      expect(m.status, ConnectivityStatus.online);
    });

    test('a probe failure never blocks — the app keeps working', () async {
      // AC 3: a probe that could not run is not evidence of an outage the user must act on.
      final ConnectivityMonitor m = ConnectivityMonitor(
        probe: probeWith(network: true, error: StateError('boom')),
      );
      addTearDown(m.dispose);
      // It reports the outage, but `check()` returns rather than throwing, and nothing
      // in the app awaits a probe before rendering.
      await expectLater(m.check(), completes);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 & 2, in the words the user reads.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR2-T03 — the copy tells the user which fault it is', () {
    Widget banner({required bool serviceOutage}) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(
        key: ValueKey<bool>(serviceOutage),
        body: QConnectivityBanner(isServiceOutage: serviceOutage),
      ),
    );

    testWidgets('a device outage tells the user to check their connection', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(banner(serviceOutage: false));
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(QConnectivityBanner)),
      );
      expect(find.text(l10n.shellOfflineTitle), findsOneWidget);
      expect(find.text(l10n.shellOfflineBody), findsOneWidget);
    });

    testWidgets('a service outage says so, and denies the wrong conclusion', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(banner(serviceOutage: true));
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(QConnectivityBanner)),
      );
      expect(find.text(l10n.shellServiceOutageTitle), findsOneWidget);
      expect(find.text(l10n.shellServiceOutageBody), findsOneWidget);
      // Never "check your connection" when the fault is ours — that sends the user to
      // restart a router that is working perfectly.
      expect(find.text(l10n.shellOfflineTitle), findsNothing);
      expect(
        l10n.shellServiceOutageBody.toLowerCase(),
        contains('your connection is fine'),
      );
      // The reassurance about saved work survives both states.
      expect(
        l10n.shellServiceOutageBody.toLowerCase(),
        contains('saved your work'),
      );
    });

    testWidgets('the screen-reader announcement differs too (SF-30)', (
      WidgetTester tester,
    ) async {
      for (final bool outage in <bool>[false, true]) {
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pumpWidget(banner(serviceOutage: outage));
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(QConnectivityBanner)),
        );
        final String expected = outage
            ? l10n.shellServiceOutageIndicatorSemantics
            : l10n.shellOfflineIndicatorSemantics;
        expect(
          tester
              .widgetList<Semantics>(find.byType(Semantics))
              .any((Semantics s) => s.properties.label == expected),
          isTrue,
          reason:
              'a screen-reader user must not be told to check a working connection',
        );
      }
    });

    testWidgets('both states survive 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'wir-2/service-outage-banner',
        // Component chrome, matching FND-6's snapshot of the same banner. Page chrome
        // forces it to fill a viewport it never fills in the app — it sits at the top of a
        // Column with the scrolling page below — and at the 3.1x guard rail that produced
        // a 90px overflow that cannot happen in production.
        builder: (BuildContext context) =>
            const QConnectivityBanner(isServiceOutage: true),
      );
    });
  });
}
