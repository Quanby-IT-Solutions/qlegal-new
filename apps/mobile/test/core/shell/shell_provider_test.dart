import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/shell.dart';

import 'in_memory_secure_store.dart';

/// The shell's wiring: one monitor, one policy, one draft store, reachable from anywhere.
void main() {
  ProviderContainer makeContainer({ConnectivityProbe? probe}) {
    final ProviderContainer container = ProviderContainer(
      overrides: [
        if (probe != null) connectivityProbeProvider.overrideWithValue(probe),
        draftSecureStorageProvider.overrideWithValue(InMemorySecureStore()),
      ],
    );
    addTearDown(container.dispose);
    return container;
  }

  group('FND6-T28 — the shell is mounted once and shared', () {
    test('the monitor is a singleton, so two screens cannot disagree', () {
      final ProviderContainer container = makeContainer();
      expect(
        container.read(connectivityMonitorProvider),
        same(container.read(connectivityMonitorProvider)),
      );
    });

    test('the policy ships with the safe defaults', () {
      final NetworkPolicy policy = makeContainer().read(networkPolicyProvider);
      expect(policy.maxAttempts, greaterThanOrEqualTo(1));
      expect(NetworkPolicy.idempotentMethods.contains('POST'), isFalse);
    });

    test('the draft store writes into the namespaced vault', () async {
      final ProviderContainer container = makeContainer();
      await container.read(draftStoreProvider).save('step', <String, String>{
        'a': '1',
      });

      final InMemorySecureStore store =
          container.read(draftSecureStorageProvider) as InMemorySecureStore;
      expect(store.values.keys.single, DraftStore.keyFor('step'));
    });
  });

  group('FND6-T29 — the offline status reaches widgets that watch it', () {
    test('it starts online and follows the monitor', () async {
      final _Probe probe = _Probe(reachable: false);
      final ProviderContainer container = makeContainer(probe: probe);

      expect(
        container.read(connectivityStatusControllerProvider),
        ConnectivityStatus.online,
      );
      expect(container.read(requiresConnectionProvider), isFalse);

      await container.read(connectivityMonitorProvider).reportPossibleLoss();

      expect(
        container.read(connectivityStatusControllerProvider),
        ConnectivityStatus.offline,
      );
      expect(
        container.read(requiresConnectionProvider),
        isTrue,
        reason: 'NFR-OFF-06 gates the step on this',
      );
    });

    test(
      'recovery propagates too, so nothing stays gated after the outage',
      () async {
        final _Probe probe = _Probe(reachable: false);
        final ProviderContainer container = makeContainer(probe: probe);
        final ConnectivityMonitor monitor = container.read(
          connectivityMonitorProvider,
        );

        await monitor.reportPossibleLoss();
        expect(container.read(requiresConnectionProvider), isTrue);

        monitor.reportSuccess();
        expect(container.read(requiresConnectionProvider), isFalse);
      },
    );
  });
}

class _Probe implements ConnectivityProbe {
  _Probe({required this.reachable});

  bool reachable;

  @override
  Future<bool> isReachable() async => reachable;

  /// These doubles stand in for a device-level probe, which cannot see service health —
  /// so they answer with the two states such a probe can genuinely distinguish (WIR-2).
  @override
  Future<Reachability> probe() async =>
      await isReachable() ? Reachability.reachable : Reachability.deviceOffline;
}
