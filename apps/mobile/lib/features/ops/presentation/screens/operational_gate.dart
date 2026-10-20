import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/config/installed_build.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/features/ops/data/remote_config_client.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/ops/data/maintenance_windows.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/maintenance_notice_banner.dart';
import 'package:mobile/features/ops/presentation/screens/forced_update_screen.dart';
import 'package:mobile/features/ops/presentation/screens/maintenance_screen.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

part 'operational_gate.g.dart';

/// Where the last-known-good state lives.
///
/// **Plain preferences, not the vault.** A maintenance flag and three feature booleans
/// identify nobody, and SEC-02's audit stays meaningful only while the vault has few doors
/// — adding one for data that is not personal makes the list longer without making anything
/// safer. The storage audit caught the first draft of this file reaching for the vault out
/// of habit, which is exactly what it is for.
@Riverpod(keepAlive: true)
SecureKeyValueStore opsStorage(Ref ref) =>
    PreferencesKeyValueStore(ref.watch(sharedPreferencesProvider));

@Riverpod(keepAlive: true)
OperationalStateCache operationalStateCache(Ref ref) =>
    OperationalStateCache(ref.watch(opsStorageProvider));

/// **A real client.** `/maintenance/status` and `/platform-modules/*` are public.
@Riverpod(keepAlive: true)
RemoteConfigClient remoteConfigClient(Ref ref) =>
    HttpRemoteConfigClient(ref.watch(dioProvider));

/// The platform's operational state, with NFR-REL-05's last-known-good fallback.
@Riverpod(keepAlive: true)
class OperationalStateController extends _$OperationalStateController {
  @override
  Future<OperationalState> build() => _load();

  Future<OperationalState> _load() async {
    final OperationalStateCache cache = ref.read(operationalStateCacheProvider);
    try {
      final OperationalState fresh = await ref
          .read(remoteConfigClientProvider)
          .fetch();
      await cache.save(fresh);
      return fresh;
    } on Object {
      // NFR-REL-05 — fall back to last-known-good, and to permissive when there is no
      // last-known-good at all. `read()` returns null for "nobody has ever told us
      // anything", which is the only case where assuming is right: locking a user out
      // because our own config fetch failed would be an outage we caused.
      return await cache.read() ?? OperationalState.permissive;
    }
  }

  /// The maintenance screen's "Try again" (FR-GEN-10 — "resumes normally when cleared").
  Future<void> recheck() async {
    state = const AsyncValue<OperationalState>.loading();
    state = AsyncValue<OperationalState>.data(await _load());
  }
}

/// Whether a risk-bearing feature may run right now (NFR-REL-05).
///
/// Reads the same state as the gate, so a feature cannot be enabled on one screen and
/// disabled on another. Defaults to **enabled** while the state is loading: a flag that
/// blinks off for one frame on every launch is worse than one that arrives a moment late.
@riverpod
bool isFeatureEnabled(Ref ref, FeatureFlag flag) =>
    ref.watch(operationalStateControllerProvider).value?.isEnabled(flag) ??
    true;

/// Puts the maintenance and forced-update screens above the whole app (OPS-1).
///
/// **Above the router, not inside it.** FR-GEN-10 says *every session* shows the screen,
/// and a route-level check is one every new route can forget — the same reasoning that put
/// FND-4's support affordance above the Navigator. It also means the forced-update screen
/// can keep the hotline reachable while everything behind it is gone.
class OperationalGate extends ConsumerStatefulWidget {
  const OperationalGate({super.key, required this.child, this.currentVersion});

  final Widget child;

  /// Injected for tests. Defaults to the installed build's version ([InstalledBuild]).
  final String? currentVersion;

  @override
  ConsumerState<OperationalGate> createState() => _OperationalGateState();
}

class _OperationalGateState extends ConsumerState<OperationalGate> {
  bool _storeFailed = false;

  @override
  Widget build(BuildContext context) {
    final AsyncValue<OperationalState> async = ref.watch(
      operationalStateControllerProvider,
    );
    final SupportContact contact = ref.watch(supportContactProvider);
    // The installed build's version (SHIP-10), not a compiled-in default that could
    // disagree with what the store shipped.
    final String version =
        widget.currentVersion ?? InstalledBuild.current.version;

    // While the first fetch is in flight the app runs normally. Showing a spinner over the
    // whole app on every cold start, to answer a question that is "no" almost always,
    // would make the platform's rarest state the one every user sees first.
    final OperationalState? current = async.value;
    if (current == null) return widget.child;

    void call() {
      final Uri? target = contact.dialUri;
      if (target != null) ref.read(supportDiallerProvider)(target);
    }

    if (current.requirementFor(version) == UpdateRequirement.forced) {
      return ForcedUpdateScreen(
        contact: contact,
        storeUnavailable: _storeFailed,
        onCall: call,
        onOpenStore: () async {
          final bool opened = await ref.read(storeOpenerProvider)();
          if (!mounted) return;
          // The fallback appears only after a real failure — telling every user the button
          // might not work is how a working button stops being trusted.
          if (!opened) setState(() => _storeFailed = true);
        },
      );
    }

    if (current.isUnderMaintenance) {
      return MaintenanceScreen(
        contact: contact,
        operatorMessage: current.maintenanceMessage,
        isRetrying: async.isLoading,
        onCall: call,
        onRetry: () =>
            ref.read(operationalStateControllerProvider.notifier).recheck(),
      );
    }

    // WIR-3 — the advance notice, **after** the two screens that stop the user. A banner
    // underneath a maintenance screen is noise: they are already stopped, and telling them
    // when it starts is answering a question they no longer have.
    final MaintenanceWindow? window = HttpMaintenanceWindows.nextOf(
      ref.watch(maintenanceWindowsControllerProvider).value ??
          const <MaintenanceWindow>[],
      DateTime.now(),
    );
    if (window == null) return widget.child;

    return Column(
      children: <Widget>[
        Padding(
          padding: AppLayout.pagePadding,
          child: MaintenanceNoticeBanner(window: window, now: DateTime.now()),
        ),
        Expanded(child: widget.child),
      ],
    );
  }
}

/// The upcoming maintenance windows (WIR-3).
///
/// Its own provider rather than a field on `OperationalState`: the kill-switch and the
/// flags answer "may I do this right now?", and this answers "when should I not start
/// something?". Merging them would make a notice fetch able to fail a config fetch.
@Riverpod(keepAlive: true)
class MaintenanceWindowsController extends _$MaintenanceWindowsController {
  @override
  Future<List<MaintenanceWindow>> build() =>
      ref.read(maintenanceWindowsProvider).upcoming();
}

/// The notices transport. Reachable because of BEN-1.
@Riverpod(keepAlive: true)
MaintenanceWindows maintenanceWindows(Ref ref) =>
    HttpMaintenanceWindows(ref.watch(dioProvider));

/// Opens this app's store listing. Returns false when the platform declined.
typedef StoreOpener = Future<bool> Function();

/// The shipped opener: reports that it could not open.
///
/// No store URL exists to open — the application ID is unfixed while access item A-13 is
/// open (`WN-006`), and a guessed listing URL would send a locked-out user to a 404 or,
/// worse, to somebody else's app. The screen's fallback copy names two other ways forward.
@Riverpod(keepAlive: true)
StoreOpener storeOpener(Ref ref) =>
    () async => false;
