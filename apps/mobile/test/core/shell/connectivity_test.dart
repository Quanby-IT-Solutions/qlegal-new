import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/shell.dart';

/// NFR-OFF-01 and NFR-OFF-03 — a persistent, non-alarming indicator that tells the truth.
void main() {
  late _ScriptedProbe probe;
  late ConnectivityMonitor monitor;

  setUp(() {
    probe = _ScriptedProbe();
    monitor = ConnectivityMonitor(
      probe: probe,
      recheckInterval: const Duration(seconds: 10),
    );
  });

  tearDown(() => monitor.dispose());

  group('FND6-T11 — the app starts believing it is online', () {
    test('an app that opens by declaring itself offline alarms everyone', () {
      expect(monitor.status, ConnectivityStatus.online);
      expect(monitor.isOffline, isFalse);
    });
  });

  group('FND6-T12 — a loss is confirmed before it is shown', () {
    test('one failed request against a reachable host shows nothing', () async {
      probe.reachable = true;
      await monitor.reportPossibleLoss();

      expect(
        monitor.isOffline,
        isFalse,
        reason:
            'a banner that appears on one flaky call teaches people to ignore the banner',
      );
      expect(probe.calls, 1);
    });

    test(
      'a failed request against an unreachable host shows the indicator',
      () async {
        probe.reachable = false;
        await monitor.reportPossibleLoss();

        expect(monitor.isOffline, isTrue);
      },
    );

    test('listeners are notified once per change, not per report', () async {
      int notifications = 0;
      monitor.addListener(() => notifications++);

      probe.reachable = false;
      await monitor.reportPossibleLoss();
      await monitor.reportPossibleLoss();
      await monitor.reportPossibleLoss();

      expect(notifications, 1);
    });
  });

  group('FND6-T13 — the indicator does not outlive the outage', () {
    test(
      'a successful request clears it immediately and without a probe',
      () async {
        probe.reachable = false;
        await monitor.reportPossibleLoss();
        expect(monitor.isOffline, isTrue);

        final int callsBefore = probe.calls;
        monitor.reportSuccess();

        expect(monitor.isOffline, isFalse);
        expect(
          probe.calls,
          callsBefore,
          reason: 'a response in hand is better evidence than a lookup',
        );
      },
    );

    test(
      'while offline it rechecks, and stops as soon as the connection returns',
      () {
        fakeAsync((FakeAsync async) {
          probe.reachable = false;
          monitor.reportPossibleLoss();
          async.flushMicrotasks();
          expect(monitor.isOffline, isTrue);

          async.elapse(const Duration(seconds: 30));
          expect(monitor.isOffline, isTrue);

          probe.reachable = true;
          async.elapse(const Duration(seconds: 10));
          async.flushMicrotasks();
          expect(monitor.isOffline, isFalse);

          // The timer must stop, or the app polls the radio forever (PERF-08).
          final int callsAfterRecovery = probe.calls;
          async.elapse(const Duration(minutes: 5));
          expect(probe.calls, callsAfterRecovery);
        });
      },
    );

    test('there is no polling at all while online', () {
      fakeAsync((FakeAsync async) {
        async.elapse(const Duration(minutes: 10));
        expect(
          probe.calls,
          0,
          reason:
              'a timer that wakes the radio to ask a question nobody asked is how the '
              'PERF-08 battery budget gets spent',
        );
      });
    });

    test('an explicit check reports and applies the answer', () async {
      probe.reachable = false;
      expect(await monitor.check(), isFalse);
      expect(monitor.isOffline, isTrue);

      probe.reachable = true;
      expect(await monitor.check(), isTrue);
      expect(monitor.isOffline, isFalse);
    });
  });

  group('FND6-T14 — the DNS probe answers rather than throwing', () {
    test(
      'an unresolvable host is reported as unreachable, not as an exception',
      () async {
        const DnsConnectivityProbe probe = DnsConnectivityProbe(
          host: 'this-host-does-not-exist.invalid',
          timeout: Duration(seconds: 2),
        );
        expect(await probe.isReachable(), isFalse);
      },
    );
  });
}

class _ScriptedProbe implements ConnectivityProbe {
  bool reachable = true;
  int calls = 0;

  @override
  Future<bool> isReachable() async {
    calls++;
    return reachable;
  }

  /// These doubles stand in for a device-level probe, which cannot see service health —
  /// so they answer with the two states such a probe can genuinely distinguish (WIR-2).
  @override
  Future<Reachability> probe() async =>
      await isReachable() ? Reachability.reachable : Reachability.deviceOffline;
}
