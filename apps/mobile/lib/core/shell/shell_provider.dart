import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/health_probe.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/core/shell/network_policy.dart';

part 'shell_provider.g.dart';

/// How reachability is discovered. Overridden in tests; swappable for a platform plugin
/// without touching a single consumer.
///
/// **WIR-2 — two probes, in order.** DNS answers "does this device have a connection"; the
/// public `/health/ready` route answers "is the service answering". Asking only the first
/// cannot tell a user whose signal is fine that the fault is ours, and asking only the
/// second reports a service outage to everyone in a tunnel.
@Riverpod(keepAlive: true)
ConnectivityProbe connectivityProbe(Ref ref) => HealthConnectivityProbe(
  dio: () => ref.read(dioProvider),
  network: DnsConnectivityProbe(host: Uri.parse(AppConfig.apiBaseUrl).host),
);

/// The single connectivity monitor (NFR-OFF-01).
@Riverpod(keepAlive: true)
ConnectivityMonitor connectivityMonitor(Ref ref) {
  final ConnectivityMonitor monitor = ConnectivityMonitor(
    probe: ref.watch(connectivityProbeProvider),
  );
  ref.onDispose(monitor.dispose);
  return monitor;
}

/// Whether the app currently believes it is offline.
///
/// A separate provider from the monitor so widgets rebuild on the *status* rather than on
/// the notifier's identity — a `ChangeNotifier` watched directly rebuilds nothing.
@Riverpod(keepAlive: true)
class ConnectivityStatusController extends _$ConnectivityStatusController {
  @override
  ConnectivityStatus build() {
    final ConnectivityMonitor monitor = ref.watch(connectivityMonitorProvider);
    void listener() => state = monitor.status;
    monitor.addListener(listener);
    ref.onDispose(() => monitor.removeListener(listener));
    return monitor.status;
  }
}

/// Where preserved form input lives (NFR-OFF-03).
///
/// Keychain/Keystore-backed rather than shared preferences: a draft of an onboarding form
/// holds the user's name and email, and by ONB-7 their identity answers. See [DraftStore].
@Riverpod(keepAlive: true)
DraftStore draftStore(Ref ref) =>
    DraftStore(ref.watch(draftSecureStorageProvider));

/// The vault the drafts sit in. Its own provider so tests can substitute one, and so the
/// namespace separation from AUTH-1's token store is visible rather than implied.
@Riverpod(keepAlive: true)
SecureKeyValueStore draftSecureStorage(Ref ref) =>
    const FlutterSecureKeyValueStore(FlutterSecureStorage());

/// Timeouts, backoff and the idempotency allow-list (NFR-OFF-07).
@Riverpod(keepAlive: true)
NetworkPolicy networkPolicy(Ref ref) => const NetworkPolicy();

/// Whether the shell should refuse to start a step that needs a connection (NFR-OFF-06).
@riverpod
bool requiresConnection(Ref ref) =>
    ref.watch(connectivityStatusControllerProvider).isOffline;

/// Debug-only assertion surface: the minimum step timeout SF-23 fixes.
@visibleForTesting
const String shellDiagnostics = 'FND-6 app shell';
