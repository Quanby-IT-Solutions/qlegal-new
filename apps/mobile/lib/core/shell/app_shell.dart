import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/q_connectivity_banner.dart';
import 'package:mobile/core/shell/shell_provider.dart';

/// Mounts the app-wide shell surfaces once, above every route.
///
/// The same argument FND-4 makes for the support affordance applies here and for the same
/// reason: NFR-OFF-01 asks for a **persistent** indicator, and an indicator each screen
/// remembers to add is persistent until the first screen that forgets. Mounting it above
/// the Navigator makes coverage a property of where it sits.
///
/// It is mounted *inside* [SupportScope]'s parent and *outside* the Navigator so the
/// banner takes space from the routes rather than painting over them — at 200% font scale
/// an overlay would cover a whole row of a form (SF-03).
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ConnectivityStatus status = ref.watch(
      connectivityStatusControllerProvider,
    );

    return QConnectivityScope(
      isOffline: status.isOffline,
      isServiceOutage: status.isServiceOutage,
      onRetry: () async {
        await ref.read(connectivityMonitorProvider).check();
      },
      child: child,
    );
  }
}
