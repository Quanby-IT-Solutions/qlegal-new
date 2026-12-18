import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/incoming/incoming_request_card.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/home/presentation/screens/home_route.dart'
    show startRequest;
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';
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
  const QAppShell({
    super.key,
    required this.child,
    required this.location,
    this.branchIndex = 0,
  });

  final Widget child;

  /// The current route path, from GoRouter.
  final String location;

  /// [StatefulNavigationShell.currentIndex] — used for ENP pushed-tab detection
  /// when [location] alone is unreliable (N-14).
  final int branchIndex;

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
    // VD-26: the client bar is Home, Requests, +, QChat, Others. The badge moves from
    // Notifications (no longer a tab) to QChat, counting unread conversations as Home's
    // QChat entry does. ENP reuses the same QClientNavBar with remapped tabs below.
    final List<QNavDestination> clientDestinations = <QNavDestination>[
      destinations[0],
      destinations[1],
      QNavDestination(
        label: l10n.navQchat,
        icon: Icons.chat_bubble_outline,
        selectedIcon: Icons.chat_bubble,
        routeName: 'messages',
      ),
      QNavDestination(
        label: l10n.navOthers,
        icon: Icons.menu,
        selectedIcon: Icons.menu,
        routeName: 'others',
      ),
    ];
    int clientIndex = switch (current) {
      NavDestination.home => 0,
      NavDestination.documents => 1,
      NavDestination.qchat => 2,
      // Notifications and Help are reached from Others and keep it marked.
      _ => 3,
    };
    // ENP portal: profile role drives tab labels, badges, extendBody, and route remap.
    final bool enpPortal = ref.watch(currentProfileProvider).value?.isEnp == true;
    final bool sheetOpen = ref.watch(serviceSelectSheetVisibilityProvider);
    // VD-29 mockup v3: step 1 of the + flow is the card fan; the nav stays visible and
    // its centre button is an X. The later steps keep the nav hidden.
    final bool fanOpen =
        sheetOpen &&
        !ref.watch(serviceSheetDocumentsPhaseProvider) &&
        !ref.watch(serviceSheetDetailsPhaseProvider);
    // N-14: ENP pages pushed from More (Help, Notifications, QChat, Transactions)
    // reuse client shell branches — hide the bottom nav. Detect by path and by
    // branch index (documents=1, notifications=2, help=3, messages=5).
    final bool enpPushedByPath =
        location == AppRoutes.help ||
        location == AppRoutes.notifications ||
        location == AppRoutes.messages ||
        location == AppRoutes.documents ||
        location.startsWith('${AppRoutes.messages}?') ||
        location.startsWith('${AppRoutes.help}?') ||
        location.startsWith('${AppRoutes.notifications}?') ||
        location.startsWith('${AppRoutes.documents}?');
    final bool enpPushedByBranch = const <int>{
      1,
      2,
      3,
      5,
    }.contains(branchIndex);
    final bool enpPushedShellPage =
        enpPortal && (enpPushedByPath || enpPushedByBranch);
    // Vencent: an open QChat conversation hides the bottom nav; only the composer
    // sits at the bottom. Back to the list brings the nav back.
    final bool qchatThreadOpen =
        branchIndex == 5 && ref.watch(qchatThreadOpenProvider);
    final bool navHidden =
        (sheetOpen && !fanOpen) || enpPushedShellPage || qchatThreadOpen;
    // The unread QChat count: the client's QChat tab, and the ENP More tab (ENP spec §2).
    final int unreadChats = ref.watch(unreadConversationsProvider).value ?? 0;
    clientDestinations[2] = QNavDestination(
      label: l10n.navQchat,
      icon: Icons.chat_bubble_outline,
      selectedIcon: Icons.chat_bubble,
      routeName: 'messages',
      badgeCount: unreadChats,
    );

    // ENP: fill the client bar slots with Home / Appointments / Documents / More.
    if (enpPortal) {
      clientDestinations
        ..clear()
        ..addAll(<QNavDestination>[
          QNavDestination(
            label: l10n.navHome,
            icon: Icons.home_outlined,
            selectedIcon: Icons.home,
            routeName: 'home',
          ),
          QNavDestination(
            label: l10n.enpShellAppointments,
            icon: Icons.calendar_month_outlined,
            selectedIcon: Icons.calendar_month,
            routeName: 'enp_appointments',
          ),
          QNavDestination(
            label: l10n.enpNavDocuments,
            icon: Icons.description_outlined,
            selectedIcon: Icons.description,
            routeName: 'enp_available',
          ),
          QNavDestination(
            label: l10n.navOthers,
            icon: Icons.menu,
            selectedIcon: Icons.menu,
            routeName: 'others',
            badgeCount: unreadChats,
            semanticLabel: unreadChats > 0
                ? '${l10n.navOthers}, ${l10n.enpHeaderQchatUnread(unreadChats)}'
                : null,
          ),
        ]);
      clientIndex = sheetOpen && !fanOpen
          ? -1
          : location == AppRoutes.enpAppointments
          ? 1
          : location == AppRoutes.enpAvailable
          ? 2
          : current == NavDestination.documents || current == NavDestination.qchat
          ? -1
          : current == NavDestination.others ||
                current == NavDestination.notifications ||
                current == NavDestination.help
          ? 3
          : 0;
    }

    // VD-29 v6: from the + flow, the sheet slides up first, then the next page. Without
    // this the sheet would stay drawn over wherever the user went.
    void go(String route) {
      if (enpPortal) {
        // Base QClientNavBar still emits client tab paths; map them to ENP tabs.
        route = switch (route) {
          AppRoutes.documents => AppRoutes.enpAppointments,
          AppRoutes.messages => AppRoutes.enpAvailable,
          _ => route,
        };
      }
      if (ref.read(serviceSelectSheetVisibilityProvider)) {
        ref.read(serviceSheetExitRequestProvider.notifier).request(route);
        return;
      }
      context.go(route);
    }

    // Incoming-request card sits in an outer Stack so it floats above the frosted
    // nav (spec §9). Home + Appointments only; never over the + sheet.
    return Stack(
      children: <Widget>[
        Scaffold(
          // VD-26 round 3: the bar's + sticks up above the notched top edge, and the area
          // beside it must show the page, not the scaffold background. Drawing the body
          // behind the bar leaves only the frosted pill and the button painted there; the
          // Scaffold reports the bar's height as the body's bottom padding so pages can keep
          // their last items clear of it (AppLayout.behindBottomBar). Client and ENP both
          // extend — ENP tab pages pad with behindBottomBar the same way.
          extendBody: true,
          // VD-29: the service sheet slides down over the tabs; the bottom nav is the
          // Scaffold's own bar, so it stays visible and unchanged above nothing. The notary
          // opens it from the + too (Upload for client / Upload for yourself).
          body: sheetOpen
              ? Stack(
                  children: <Widget>[
                    child,
                    const Positioned.fill(child: ServiceSelectSheet()),
                  ],
                )
              : child,
          // Measured and published so FND-4's affordance can sit clear of it (`WN-098`).
          // The affordance is mounted above the Navigator and cannot see a bar a route puts
          // below it, so the bar reports its own height upwards instead.
          // N-14: omit the bar on ENP pushed shell pages so content is full-bleed (no
          // reserved nav height). The + flow still keeps size via Visibility below.
          bottomNavigationBar: enpPushedShellPage || qchatThreadOpen
              ? null
              : QBottomObstructionReporter(
            // VD-29 job C: the bottom nav is hidden on every step of the + flow. It
            // keeps its size, so the body's bottom padding (and Home under the sheet)
            // does not move, and the steps draw through to the bottom edge.
            child: Stack(
              children: <Widget>[
                // Hidden, the bar stops taking taps, and a tap there would fall
                // through to the + flow's tap-outside area and close it.
                // A lawyer opens the + flow from Documents too, so the bar hides there as well.
                // VD-29: the hidden bar lets taps through to the step below it, whose
                // sticky button now sits at the bottom edge. Each step handles its own
                // background taps.
                if (navHidden)
                  const Positioned.fill(
                    child: IgnorePointer(child: SizedBox.expand()),
                  ),
                Visibility(
                  visible: !navHidden,
                  maintainSize: true,
                  maintainAnimation: true,
                  maintainState: true,
                  // Client and ENP both use QClientNavBar; ENP tabs/routes are set above.
                  child: QClientNavBar(
                    destinations: clientDestinations,
                    // VD-29 v6: while the + flow is showing, no tab is highlighted.
                    selectedIndex: sheetOpen && !fanOpen ? -1 : clientIndex,
                    onDestinationSelected: (int selected) {
                      const List<String> routes = <String>[
                        AppRoutes.home,
                        AppRoutes.documents,
                        AppRoutes.messages,
                        AppRoutes.others,
                      ];
                      go(routes[selected]);
                    },
                    createIsClose: fanOpen,
                    // Vencent's speed dial: the + turns into the X with the dial's own
                    // animation, and back as it closes.
                    createTurn:
                        fanOpen ||
                            ref.watch(serviceDialAnimationProvider) != null
                        ? ref.watch(serviceDialAnimationProvider)
                        : null,
                    onCreate: fanOpen
                        ? () => ref
                              .read(serviceSheetExitRequestProvider.notifier)
                              .request(location)
                        : () => unawaited(
                            startRequest(
                              context,
                              ref,
                              isVerified:
                                  ref
                                      .read(currentProfileProvider)
                                      .value
                                      ?.identityStatus
                                      .isVerified ??
                                  false,
                            ),
                          ),
                    createSemanticLabel: fanOpen
                        ? l10n.serviceFanClose
                        : l10n.navCreateRequest,
                  ),
                ),
              ],
            ),
          ),
        ),
        if (enpPortal)
          IncomingRequestHost(
            location: location,
            enabled: enpPortal,
            navVisible: !navHidden,
          ),
      ],
    );
  }
}
