import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/navigation/route_registry.dart';

Widget notarioShell({required String location, required Widget child}) =>
    _NotarioRouterShell(
      key: ObjectKey(child),
      location: location,
      initialChild: child,
    );

class _NotarioRouterShell extends StatefulWidget {
  const _NotarioRouterShell({
    super.key,
    required this.location,
    required this.initialChild,
  });

  final String location;
  final Widget initialChild;

  @override
  State<_NotarioRouterShell> createState() => _NotarioRouterShellState();
}

class _NotarioRouterShellState extends State<_NotarioRouterShell> {
  late final GoRouter _router = GoRouter(
    initialLocation: widget.location,
    routes: <RouteBase>[
      ShellRoute(
        builder: (BuildContext context, GoRouterState state, Widget child) =>
            QAppShell(location: state.matchedLocation, child: child),
        routes: <RouteBase>[
          for (final NavDestination destination
              in RouteRegistry.navigationOrder)
            GoRoute(
              path: destination.route,
              builder: (BuildContext context, GoRouterState state) =>
                  state.matchedLocation == widget.location
                  ? widget.initialChild
                  : _DestinationBody(destination: destination),
            ),
        ],
      ),
    ],
  );

  @override
  void dispose() {
    _router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      ProviderScope(child: Router.withConfig(config: _router));
}

class _DestinationBody extends StatelessWidget {
  const _DestinationBody({required this.destination});

  final NavDestination destination;

  @override
  Widget build(BuildContext context) => Material(
    type: MaterialType.transparency,
    child: Center(child: Text('${_label(destination)} destination')),
  );
}

String _label(NavDestination destination) => switch (destination) {
  NavDestination.home => 'Home',
  NavDestination.documents => 'Documents',
  NavDestination.notifications => 'Notifications',
  NavDestination.help => 'Help',
  NavDestination.qchat => 'QChat',
  NavDestination.others => 'Others',
};
