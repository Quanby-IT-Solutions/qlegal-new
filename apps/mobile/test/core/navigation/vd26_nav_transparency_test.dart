import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// VD-26 — the client bar floats over the page: the body draws behind it, the area
/// around the floating capsule shows the page, the frosted capsule lets it show through
/// softly, and scroll views leave room.
void main() {
  const Color page = Color(0xFFFF0000);

  Future<void> pumpShell(
    WidgetTester tester, {
    String at = '/',
    bool enp = false,
    Widget? child,
  }) async {
    final GoRouter router = GoRouter(
      initialLocation: at,
      routes: <RouteBase>[
        ShellRoute(
          builder: (BuildContext context, GoRouterState state, Widget c) =>
              QAppShell(location: state.matchedLocation, child: child ?? c),
          routes: <RouteBase>[
            for (final NavDestination d in NavDestination.values)
              GoRoute(
                path: d.route,
                builder: (BuildContext context, GoRouterState state) =>
                    const ColoredBox(color: page, child: SizedBox.expand()),
              ),
            GoRoute(
              path: AppRoutes.enpAppointments,
              builder: (BuildContext context, GoRouterState state) =>
                  const ColoredBox(color: page, child: SizedBox.expand()),
            ),
          ],
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      RepaintBoundary(
        key: _boundary,
        child: ProviderScope(
          overrides: [
            if (enp)
              currentProfileProvider.overrideWith(
                (Ref ref) async => UserProfile.fromJson(<String, Object?>{
                  'id': 'enp-1',
                  'name': 'Maria Santos',
                  'role': 'enp',
                  'identityStatus': 'verified',
                }),
              ),
          ],
          child: MaterialApp.router(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            routerConfig: router,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<Color Function(int, int)> pixels(WidgetTester tester) async {
    final RenderRepaintBoundary b =
        _boundary.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    late ui.Image img;
    late dynamic data;
    await tester.runAsync(() async {
      img = await b.toImage();
      data = await img.toByteData(format: ui.ImageByteFormat.rawRgba);
    });
    return (int x, int y) {
      final int o = (y * img.width + x) * 4;
      return Color.fromARGB(
        data.getUint8(o + 3) as int,
        data.getUint8(o) as int,
        data.getUint8(o + 1) as int,
        data.getUint8(o + 2) as int,
      );
    };
  }

  testWidgets('client shell draws the body behind the bar (extendBody)', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    final Scaffold scaffold = tester.widget<Scaffold>(
      find
          .descendant(
            of: find.byType(QAppShell),
            matching: find.byType(Scaffold),
          )
          .first,
    );
    expect(scaffold.extendBody, isTrue);
  });

  testWidgets('ENP shell: the docked client bar, and the body stops above it', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester, enp: true);
    // ENP phase 0: the notary has the docked bar too, not the old QNavBar.
    expect(find.byType(QNavBar), findsNothing);
    expect(find.byType(QClientNavBar), findsOneWidget);
    final Scaffold scaffold = tester.widget<Scaffold>(
      find
          .descendant(
            of: find.byType(QAppShell),
            matching: find.byType(Scaffold),
          )
          .first,
    );
    expect(scaffold.extendBody, isFalse);
  });

  for (final (String name, String at) in <(String, String)>[
    ('Home', '/'),
    ('Requests', '/documents'),
    ('QChat', '/messages'),
    ('Others', '/others'),
  ]) {
    testWidgets('$name: the floating capsule lets the page show through, softly', (
      WidgetTester tester,
    ) async {
      await pumpShell(tester, at: at);
      final Rect bar = tester.getRect(find.byType(QClientNavBar));
      final Rect capsule = tester.getRect(find.byKey(QClientNavBar.capsuleKey));
      final Rect button = tester.getRect(find.byKey(QClientNavBar.createKey));
      final Color Function(int, int) px = await pixels(tester);
      // Around the floating capsule: the side margins, the gap between capsule and
      // +, and the space above the capsule, all show the page unchanged.
      for (final Offset p in <Offset>[
        Offset(bar.left + 4, capsule.center.dy),
        Offset(bar.right - 4, capsule.center.dy),
        Offset((capsule.right + button.left) / 2, capsule.center.dy),
        Offset(capsule.center.dx, bar.top + 3),
      ]) {
        _expectPage(px(p.dx.toInt(), p.dy.toInt()), '$name at $p');
      }
      // Inside the capsule, away from its tabs and above the active pill (which has
      // its own fill), the red page still shows through the frosted glass (green
      // above 0), blurred and never the milky near-white of before. VD-44: the glass
      // carries a subtle brand-blue tint, so red drops a little and blue rises.
      final Color inside = px(
        ((capsule.left + tester.getRect(find.text('Home')).left) / 2).toInt(),
        (capsule.top + 2).toInt(),
      );
      expect(inside.r, greaterThan(0.7), reason: name);
      expect(inside.r, lessThan(0.9), reason: name);
      expect(inside.g, greaterThan(0.05), reason: name);
      expect(inside.g, lessThan(0.45), reason: name);
      expect(inside.b, greaterThan(inside.g), reason: name);
      // VD-44: the + is a white icon on a darker translucent brand-blue frosted
      // circle, not a solid blue circle: blue dominates, and the page still tints it.
      final Color circle = px(
        button.center.dx.toInt(),
        (button.top + 5).toInt(),
      );
      expect(circle.b, greaterThan(circle.r), reason: name);
      expect(circle.b, greaterThan(circle.g), reason: name);
      expect(circle.b, lessThan(0.97), reason: name);
    });
  }

  testWidgets('behindBottomBar adds the bar height the shell reports', (
    WidgetTester tester,
  ) async {
    late double reported;
    late EdgeInsets padded;
    await pumpShell(
      tester,
      child: Builder(
        builder: (BuildContext context) {
          reported = MediaQuery.paddingOf(context).bottom;
          padded = AppLayout.behindBottomBar(context, AppLayout.pagePadding);
          return const SizedBox.expand();
        },
      ),
    );
    final Rect bar = tester.getRect(find.byType(QClientNavBar));
    expect(reported, closeTo(bar.height, 0.5));
    expect(padded.bottom, AppLayout.pagePadding.bottom + reported);
    expect(padded.top, AppLayout.pagePadding.top);
  });
}

final GlobalKey _boundary = GlobalKey();

/// The page colour, allowing for the bar's soft shadow just above its edge (a few levels
/// at most), but not for any opaque fill such as the scaffold's surface.
void _expectPage(Color actual, String reason) {
  expect(actual.a, 1, reason: reason);
  expect(actual.r, greaterThan(0.95), reason: reason);
  expect(actual.g, lessThan(0.05), reason: reason);
  expect(actual.b, lessThan(0.05), reason: reason);
}
