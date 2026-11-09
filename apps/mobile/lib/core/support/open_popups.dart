import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Counts the sheets, dialogs and menus open on the navigator it observes (MQA-13 S).
///
/// **Why the help pill needs it.** `SupportScope` is mounted above the Navigator, so it
/// floats over every route, modal ones included, and it cannot see them. Over a bottom
/// sheet it sat above the scrim, a second control on top of a choice the user was making
/// (`1106-85`). Every sheet, dialog and popup menu is a [PopupRoute]; while one is open the
/// pill steps aside, and it comes back when the last one closes. Decided 11/9 (Miguel).
///
/// Attached to the root `GoRouter`. Outside the four tabs every route is on the root
/// navigator, and inside them help is a tab and the pill is not drawn anyway.
class OpenPopupsObserver extends NavigatorObserver {
  /// How many popup routes are open now.
  final ValueNotifier<int> open = ValueNotifier<int>(0);

  void _change(Route<dynamic>? route, int by) {
    if (route is! PopupRoute<dynamic>) return;
    final int next = open.value + by;
    open.value = next < 0 ? 0 : next;
  }

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) =>
      _change(route, 1);

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) =>
      _change(route, -1);

  @override
  void didRemove(Route<dynamic> route, Route<dynamic>? previousRoute) =>
      _change(route, -1);

  @override
  void didReplace({Route<dynamic>? newRoute, Route<dynamic>? oldRoute}) {
    _change(oldRoute, -1);
    _change(newRoute, 1);
  }
}

/// The one observer, shared by the router (which reports to it) and `SupportScope`
/// (which reads it).
final Provider<OpenPopupsObserver> openPopupsObserverProvider =
    Provider<OpenPopupsObserver>((Ref ref) {
      final OpenPopupsObserver observer = OpenPopupsObserver();
      ref.onDispose(observer.open.dispose);
      return observer;
    });
