import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/nav_drawer.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/support/bottom_obstruction.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The shell every Module B–K screen mounts inside (NAV-1, FR-NAV-02, FR-NAV-03).
///
/// **Inherited, never opted into.** FR-NAV-03 requires the FND-4 support affordance and
/// SUP-1's contextual help to reach a screen "by default", and a per-screen wrapper is a
/// rule that holds until the twentieth screen forgets it. The shell is applied by the
/// router from the registry, so a new route inherits it by existing.
///
/// **The bar is not drawn on every route.** `AppRoute.isFullScreen` takes it away for
/// onboarding, sign-in and — when VID-2 lands — the notarial session. A bottom bar during
/// a liveness check or a live notarial act invites the user to walk out of a legal
/// proceeding, and the tabs would be unreachable anyway because the flow is modal.
class QAppShell extends ConsumerWidget {
  const QAppShell({super.key, required this.child, required this.location});

  final Widget child;

  /// The current route path, from GoRouter.
  final String location;

  static List<QNavDestination> destinationsOf(
    AppL10n l10n, {
    int unread = 0,
  }) => <QNavDestination>[
    QNavDestination(
      label: l10n.navHome,
      icon: Icons.home_outlined,
      selectedIcon: Icons.home,
      routeName: 'home',
    ),
    QNavDestination(
      label: l10n.navDocuments,
      icon: Icons.description_outlined,
      selectedIcon: Icons.description,
      routeName: 'documents',
    ),
    QNavDestination(
      label: l10n.navNotifications,
      icon: Icons.notifications_outlined,
      selectedIcon: Icons.notifications,
      routeName: 'notifications',
      badgeCount: unread,
      semanticLabel: unread > 0 ? l10n.navNotificationsUnread(unread) : null,
    ),
    QNavDestination(
      label: l10n.navHelp,
      icon: Icons.help_outline,
      selectedIcon: Icons.help,
      routeName: 'help',
    ),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppL10n l10n = context.l10n;
    final NavDestination? current = RouteRegistry.destinationFor(location);

    // Outside the tabbed app — no bar, and no tab pretending to be selected.
    if (current == null) return child;

    int index = RouteRegistry.navigationOrder.indexOf(current);
    // NTF-10: the unread badge. The inbox provider is kept alive, so watching it here
    // reads the inbox once for the session and never again on a tab switch; `select`
    // rebuilds the bar only when the count itself changes. A failed or unfinished read
    // is no badge, not an error in the navigation bar.
    final int unread = ref.watch(
      notificationCentreProvider.select(
        (AsyncValue<NotificationInbox> inbox) => inbox.value?.unreadCount ?? 0,
      ),
    );
    final destinations = destinationsOf(l10n, unread: unread);
    final isEnp = ref.watch(currentProfileProvider).value?.isEnp == true;
    if (isEnp) {
      index = location == AppRoutes.enpAppointments
          ? 1
          : current == NavDestination.notifications
          ? 2
          : current == NavDestination.help
          ? 3
          : 0;
      destinations[0] = QNavDestination(
        label: l10n.enpShellDashboard,
        useBrandIcon: false,
        icon: Icons.dashboard_outlined,
        selectedIcon: Icons.dashboard,
        routeName: 'home',
      );
      destinations[1] = QNavDestination(
        label: l10n.enpShellAppointments,
        useBrandIcon: false,
        icon: Icons.calendar_month_outlined,
        selectedIcon: Icons.calendar_month,
        routeName: 'enp_appointments',
      );
    }

    void go(String route) => context.go(route);
    void push(String route) => unawaited(context.push<void>(route));
    QNavDrawerItem item(
      String label,
      IconData icon,
      String route, {
      void Function(String)? open,
    }) => QNavDrawerItem(
      label: label,
      icon: icon,
      selected: location == route,
      onTap: () => (open ?? go)(route),
    );

    return Scaffold(
      drawer: QNavDrawer(
        portalLabel: isEnp
            ? l10n.navDrawerEnpPortal
            : l10n.navDrawerClientPortal,
        sections: <QNavDrawerSection>[
          QNavDrawerSection(l10n.navDrawerOverview, <QNavDrawerItem>[
            item(
              isEnp ? l10n.enpShellDashboard : l10n.navHome,
              Icons.home_outlined,
              AppRoutes.home,
            ),
          ]),
          if (isEnp)
            QNavDrawerSection(l10n.navDrawerNotaryWork, <QNavDrawerItem>[
              item(
                l10n.enpShellAppointments,
                Icons.calendar_month_outlined,
                AppRoutes.enpAppointments,
              ),
            ]),
          QNavDrawerSection(
            isEnp ? l10n.navDrawerMyDocuments : l10n.navDrawerNotarization,
            <QNavDrawerItem>[
              item(
                l10n.navDocuments,
                Icons.upload_file_outlined,
                AppRoutes.documents,
              ),
            ],
          ),
          QNavDrawerSection(l10n.navDrawerTools, <QNavDrawerItem>[
            item(
              l10n.navDrawerMessages,
              Icons.chat_bubble_outline,
              AppRoutes.messages,
              open: push,
            ),
            item(l10n.navHelp, Icons.help_outline, AppRoutes.help),
            item(
              l10n.navDrawerSettings,
              Icons.settings_outlined,
              AppRoutes.settings,
              open: push,
            ),
          ]),
        ],
      ),
      body: Builder(
        builder: (BuildContext inner) => QNavDrawerScope(
          open: () => Scaffold.of(inner).openDrawer(),
          child: child,
        ),
      ),
      // Measured and published so FND-4's affordance can sit clear of it (`WN-098`).
      // The affordance is mounted above the Navigator and cannot see a bar a route puts
      // below it, so the bar reports its own height upwards instead.
      bottomNavigationBar: QBottomObstructionReporter(
        child: QNavBar(
          destinations: destinations,
          scaleLabelsToFit: isEnp,
          selectedIndex: index,
          onDestinationSelected: (int selected) {
            if (isEnp) {
              context.go(
                [
                  AppRoutes.home,
                  AppRoutes.enpAppointments,
                  AppRoutes.notifications,
                  AppRoutes.help,
                ][selected],
              );
              return;
            }
            final NavDestination destination =
                RouteRegistry.navigationOrder[selected];
            if (destination == current) return;
            // `go`, not `push`: tabs are peers, and pushing would build a back stack of
            // tab visits that the system Back button then walks in reverse — a senior user
            // pressing Back four times to leave the app is the failure this avoids.
            context.go(destination.route);
          },
        ),
      ),
    );
  }
}
