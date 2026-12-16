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
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// VD-26 round 3 — the area above the client bar's notched top edge, beside the raised +,
/// shows the page behind it; the body draws behind the bar and scroll views leave room.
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
    testWidgets(
      '$name: nothing opaque is painted above the bar\'s notched top edge',
      (WidgetTester tester) async {
        await pumpShell(tester, at: at);
        final Rect bar = tester.getRect(find.byType(QClientNavBar));
        final Rect button = tester.getRect(find.byKey(QClientNavBar.createKey));
        final double edge = bar.top + QClientNavBar.createOverhang;
        final Color Function(int, int) px = await pixels(tester);
        // Beside the raised +, between the widget's top and the notched edge: the page.
        for (final double x in <double>[
          8,
          bar.width * 0.25,
          bar.width * 0.75,
          bar.width - 8,
        ]) {
          for (final double y in <double>[bar.top + 2, bar.top + 8, edge - 3]) {
            _expectPage(px(x.toInt(), y.toInt()), '$name at ($x, $y)');
          }
        }
        // Just beside the button, inside the notch gap, still the page.
        _expectPage(px((button.left - 3).toInt(), (bar.top + 4).toInt()), name);
        // The button itself is brand blue, and the bar below its edge is white.
        expect(
          px(button.center.dx.toInt(), (button.top + 6).toInt()),
          AppPalette.royalBlue,
        );
        expect(px(8, (edge + 6).toInt()), AppPalette.white, reason: name);
      },
    );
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
