import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/home/presentation/widgets/verification_required_sheet.dart';
import 'package:mobile/features/request/presentation/widgets/service_fan_overlay.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';
import 'package:mobile/core/shell/shell.dart';

/// VD-29 — the client service sheet that opens from the nav's + button.
void main() {
  UserProfile profile({
    String identity = 'verified',
    bool emailVerified = true,
  }) {
    return UserProfile.fromJson(<String, Object?>{
      'id': 'u1',
      'name': 'Maria Santos',
      'email': 'maria@example.ph',
      'role': 'client',
      'identityStatus': identity,
      'emailVerified': emailVerified,
      'phone': '+639171234567',
    })!;
  }

  late ProviderContainer container;

  Future<GoRouter> pumpShell(
    WidgetTester tester, {
    UserProfile? who,
    String at = '/documents',
  }) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final GoRouter router = GoRouter(
      initialLocation: at,
      routes: <RouteBase>[
        ShellRoute(
          builder: (BuildContext context, GoRouterState state, Widget c) =>
              QAppShell(location: state.matchedLocation, child: c),
          routes: <RouteBase>[
            for (final NavDestination d in NavDestination.values)
              GoRoute(
                path: d.route,
                builder: (BuildContext context, GoRouterState state) =>
                    Scaffold(body: Center(child: Text('tab ${d.route}'))),
              ),
          ],
        ),
        GoRoute(
          path: AppRoutes.requestWizard,
          builder: (_, _) => const Scaffold(body: RequestWizardRoute()),
        ),
      ],
    );
    addTearDown(router.dispose);
    container = ProviderContainer(
      overrides: [
        draftSecureStorageProvider.overrideWithValue(InMemorySecureStore()),
        currentProfileProvider.overrideWith(
          (Ref ref) async => who ?? profile(),
        ),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp.router(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          routerConfig: router,
        ),
      ),
    );
    await tester.pumpAndSettle();
    return router;
  }

  Future<void> openFromPlus(WidgetTester tester) async {
    await tester.tap(find.byKey(QClientNavBar.createKey));
    await tester.pumpAndSettle();
  }

  String location(GoRouter r) => r.routerDelegate.currentConfiguration.uri.path;

  /// VD-29 job C: the bottom nav is hidden (kept in the tree, not painted) while
  /// the + flow shows.
  bool navHidden(WidgetTester tester) {
    final Iterable<Visibility> vis = tester.widgetList<Visibility>(
      find.ancestor(
        of: find.byType(QClientNavBar, skipOffstage: false),
        matching: find.byType(Visibility, skipOffstage: false),
      ),
    );
    return vis.isNotEmpty && vis.every((Visibility v) => !v.visible);
  }

  testWidgets('+ opens the sheet, nothing selected, no Continue button', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openFromPlus(tester);

    expect(find.byKey(const Key('service-fan-scrim')), findsOneWidget);
    // mockup v3
    expect(find.text('What service'), findsNothing);
    expect(find.text('do you need?'), findsNothing);
    expect(find.byKey(const Key('service-fan-notarize')), findsOneWidget);
    expect(find.byKey(const Key('service-fan-consultation')), findsOneWidget);
    expect(
      find.byKey(const Key('service-fan-notarial-request')),
      findsOneWidget,
    );
    // VD-29 job B: the service cards carry no guide or helper text.
    expect(find.text('Online or in person'), findsNothing);
    expect(find.text('Talk to a lawyer'), findsNothing);
    expect(find.byKey(const Key('service-select-continue')), findsNothing);
    expect(find.text('Continue'), findsNothing);
    // VD-29 mockup v3: the bottom nav stays visible while the cards are open.
    expect(navHidden(tester), isFalse);
  });

  testWidgets('tapping Notarize opens the session mode sheet', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openFromPlus(tester);

    await tester.tap(find.byKey(const Key('service-fan-notarize')));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
  });

  for (final (String purpose, RequestStep first, AppointmentPurpose expected)
      in <(String, RequestStep, AppointmentPurpose)>[
        ('consultation', RequestStep.lawyer, AppointmentPurpose.consultation),
      ]) {
    testWidgets('tapping $purpose opens its flow past the purpose step', (
      WidgetTester tester,
    ) async {
      final GoRouter router = await pumpShell(tester);
      await openFromPlus(tester);
      await tester.tap(find.byKey(Key('service-fan-$purpose')));
      await tester.pumpAndSettle();

      expect(location(router), AppRoutes.requestWizard);
      expect(find.byKey(const Key('service-fan-scrim')), findsNothing);
      final RequestDraft draft = await container.read(
        requestDraftControllerProvider.future,
      );
      expect(draft.purpose, expected);
      expect(container.read(requestStepControllerProvider), first);
      expect(
        find.byKey(const Key('request-purpose-option-notarization')),
        findsNothing,
      );
    });
  }

  testWidgets(
    'Notarization then a session mode shows the documents step in the sheet',
    (WidgetTester tester) async {
      final GoRouter router = await pumpShell(tester);
      await openFromPlus(tester);
      await tester.tap(find.byKey(const Key('service-fan-notarize')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
      expect(find.byKey(const Key('add-documents-sheet')), findsNothing);
      await tester.tap(find.byKey(const Key('session-mode-card-remote')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('session-mode-continue')));
      await tester.pumpAndSettle();

      expect(location(router), '/documents');
      expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
      final RequestDraft draft = await container.read(
        requestDraftControllerProvider.future,
      );
      expect(draft.purpose, AppointmentPurpose.notarization);
    },
  );

  testWidgets(
    'gating: an unverified client gets the verification sheet, not this one',
    (WidgetTester tester) async {
      await pumpShell(tester, who: profile(identity: 'pending'));
      await openFromPlus(tester);
      expect(find.byKey(const Key('service-fan-scrim')), findsNothing);
      expect(find.byType(VerificationRequiredSheet), findsOneWidget);
    },
  );

  testWidgets('gating: an unconfirmed email is asked to confirm first', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester, who: profile(emailVerified: false));
    await openFromPlus(tester);
    expect(find.byKey(const Key('service-fan-scrim')), findsNothing);
  });

  Future<void> expectDismissLandsOnHome(
    WidgetTester tester,
    GoRouter router,
    Future<void> Function() dismiss,
  ) async {
    await dismiss();
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 140));
    // Mid-way through sliding back up, still on the tab it was opened from.
    expect(location(router), '/documents');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('service-fan-scrim')), findsNothing);
    expect(location(router), '/documents');
    expect(find.text('tab /documents'), findsOneWidget);
  }

  testWidgets('X closes the cards and stays on the tab', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openFromPlus(tester);
    await expectDismissLandsOnHome(
      tester,
      router,
      () => tester.tap(find.byKey(const Key('client-nav-create'))),
    );
  });

  testWidgets('a tap on the scrim closes the cards', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openFromPlus(tester);
    final String before = location(router);
    await tester.tapAt(const Offset(195, 120));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('service-fan-scrim')), findsNothing);
    expect(location(router), before);
  });

  testWidgets('system Back on step 1 keeps the sheet open', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openFromPlus(tester);
    final String before = location(router);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('service-fan-scrim')), findsOneWidget);
    expect(location(router), before);
  });

  // VD-29 mockup v3: + fan.
  testWidgets('+ turns into X while the cards are open and back when closed', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openFromPlus(tester);
    final Finder create = find.byKey(QClientNavBar.createKey);
    expect(
      find.descendant(of: create, matching: find.byIcon(Icons.close)),
      findsOneWidget,
    );
    await tester.tap(create);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('service-fan-scrim')), findsNothing);
    expect(
      find.descendant(of: create, matching: find.byIcon(Icons.add)),
      findsOneWidget,
    );
  });

  testWidgets('mockup v4: rows stack Notarize, Consultation, Notarial request, '
      'equal widths, about 56 tall, no rotation, centred', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openFromPlus(tester);
    final List<Rect> rects = <Rect>[
      for (final String name in <String>[
        'notarize',
        'consultation',
        'notarial-request',
      ])
        tester.getRect(find.byKey(Key('service-fan-$name'))),
    ];
    final Size screen = tester.view.physicalSize / tester.view.devicePixelRatio;
    for (int i = 0; i < rects.length; i++) {
      final Rect r = rects[i];
      expect(r.height, closeTo(56, 0.5));
      expect(r.left, closeTo(24, 0.5));
      expect(r.right, closeTo(screen.width - 24, 0.5));
      expect(r.width, closeTo(rects.first.width, 0.5));
      if (i > 0) {
        // Stacked in order, 12 apart.
        expect(r.top, closeTo(rects[i - 1].bottom + 12, 0.5));
      }
    }
    // Vertically centred on the screen.
    final double middle = (rects.first.top + rects.last.bottom) / 2;
    expect(middle, closeTo(screen.height / 2, 1));
    // No tilt: no rotation in the fan.
    for (final Transform t in tester.widgetList<Transform>(
      find.descendant(
        of: find.byType(ServiceFanOverlay),
        matching: find.byType(Transform),
      ),
    )) {
      final Matrix4 m = t.transform;
      expect(m.entry(1, 0), closeTo(0, 1e-9));
      expect(m.entry(0, 1), closeTo(0, 1e-9));
    }
    expect(find.text('Notarize'), findsOneWidget);
    expect(find.text('Consultation'), findsOneWidget);
    expect(find.text('Notarial request'), findsOneWidget);
  });

  testWidgets('mockup v4: chevrons on Notarize and Consultation only, and the '
      'name sits left of the chevron', (WidgetTester tester) async {
    await pumpShell(tester);
    await openFromPlus(tester);
    for (final String name in <String>['notarize', 'consultation']) {
      final Finder chevron = find.byKey(Key('service-fan-$name-chevron'));
      expect(chevron, findsOneWidget);
      final Rect row = tester.getRect(find.byKey(Key('service-fan-$name')));
      final Rect c = tester.getRect(chevron);
      expect(c.center.dx, greaterThan(row.center.dx));
      final Rect label = tester.getRect(
        find.descendant(
          of: find.byKey(Key('service-fan-$name')),
          matching: find.byType(Text),
        ),
      );
      // Left-aligned, after the icon circle, before the chevron.
      expect(label.left, lessThan(row.center.dx));
      expect(label.left, greaterThan(row.left + 36));
      expect(label.right, lessThanOrEqualTo(c.left));
    }
    expect(
      find.byKey(const Key('service-fan-notarial-request-chevron')),
      findsNothing,
    );
    expect(
      find.descendant(
        of: find.byKey(const Key('service-fan-notarial-request')),
        matching: find.byIcon(Icons.chevron_right),
      ),
      findsNothing,
    );
  });

  testWidgets('Notarial request is disabled, shows Coming soon, taps do '
      'nothing', (WidgetTester tester) async {
    final GoRouter router = await pumpShell(tester);
    await openFromPlus(tester);
    final String before = location(router);
    final Finder card = find.byKey(const Key('service-fan-notarial-request'));
    expect(
      find.descendant(
        of: card,
        matching: find.byKey(const Key('service-fan-coming-soon')),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(of: card, matching: find.text('Coming soon')),
      findsOneWidget,
    );
    final InkWell ink = tester.widget<InkWell>(
      find.descendant(of: card, matching: find.byType(InkWell)),
    );
    expect(ink.onTap, isNull);
    // The card key sits on its own Opacity.
    expect(tester.widget<Opacity>(card).opacity, closeTo(0.45, 0.001));
    await tester.tap(card, warnIfMissed: false);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('service-fan-scrim')), findsOneWidget);
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
    expect(location(router), before);
  });

  testWidgets('the scrim blurs the background', (WidgetTester tester) async {
    await pumpShell(tester);
    // The floating client bar's frosted capsule and + circle blur too; the scrim
    // adds none of its own before the + opens it.
    expect(
      find.descendant(
        of: find.byType(QClientNavBar),
        matching: find.byType(BackdropFilter),
      ),
      findsNWidgets(2),
    );
    expect(
      find.byType(BackdropFilter),
      findsNWidgets(2),
      reason: 'only the client bar blurs before the + opens the scrim',
    );
    await openFromPlus(tester);
    expect(
      find.descendant(
        of: find.byKey(const Key('service-fan-scrim')),
        matching: find.byType(BackdropFilter),
      ),
      findsOneWidget,
    );
  });
}
