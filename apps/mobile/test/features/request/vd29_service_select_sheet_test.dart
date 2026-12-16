import 'package:flutter/rendering.dart';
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
import 'package:mobile/features/request/presentation/widgets/client_service_speed_dial.dart';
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

  /// Vencent: the + rotates an eighth of a turn into the X while the dial is open.
  double createTurns(WidgetTester tester) => tester
      .widget<RotationTransition>(
        find.descendant(
          of: find.byKey(QClientNavBar.createKey),
          matching: find.byKey(const Key('client-nav-create-turn')),
        ),
      )
      .turns
      .value;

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
    // The + itself, rotated into an X.
    expect(createTurns(tester), closeTo(0.125, 0.001));
    await tester.tap(create);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('service-fan-scrim')), findsNothing);
    expect(
      find.descendant(of: create, matching: find.byIcon(Icons.add)),
      findsOneWidget,
    );
  });

  // Vencent: the + opens a speed dial instead of the cards.
  testWidgets('speed dial: Notarization, Consultation, Notarial request stack '
      'above the X, circles centred on its axis, labels to the left', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openFromPlus(tester);
    expect(find.byType(ServiceFanOverlay), findsNothing);
    expect(find.byType(ClientServiceSpeedDial), findsOneWidget);
    final Rect x = tester.getRect(find.byKey(QClientNavBar.createKey));
    const List<String> names = <String>[
      'notarize',
      'consultation',
      'notarial-request',
    ];
    Rect iconOf(String name) => tester.getRect(
      find.descendant(
        of: find.byKey(Key('service-fan-$name')),
        matching: find.byType(Icon),
      ),
    );
    final List<Rect> circles = <Rect>[for (final String n in names) iconOf(n)];
    for (int i = 0; i < circles.length; i++) {
      // Centred on the X's vertical axis, and above it.
      expect(circles[i].center.dx, closeTo(x.center.dx, 0.5));
      expect(circles[i].bottom, lessThan(x.top));
      if (i > 0) expect(circles[i].top, greaterThan(circles[i - 1].bottom));
      final Rect label = tester.getRect(
        find
            .descendant(
              of: find.byKey(Key('service-fan-${names[i]}')),
              matching: find.byType(Text),
            )
            .first,
      );
      expect(label.right, lessThan(circles[i].left));
    }
    // The round icon buttons are about 40-48 wide.
    final Rect button = tester.getRect(
      find.descendant(
        of: find.byKey(const Key('service-fan-notarize')),
        matching: find.byType(InkWell),
      ),
    );
    expect(button.width, closeTo(ClientServiceSpeedDial.optionSize, 0.5));
    expect(button.height, closeTo(button.width, 0.5));
    expect(find.text('Notarize'), findsOneWidget);
    expect(find.text('Consultation'), findsOneWidget);
    expect(find.text('Notarial request'), findsOneWidget);
    expect(find.byIcon(Icons.chevron_right), findsNothing);
  });

  testWidgets('speed dial: the blur covers the 4-tab capsule, and the X stays '
      'sharp through a hole', (WidgetTester tester) async {
    await pumpShell(tester);
    await openFromPlus(tester);
    final Rect scrim = tester.getRect(
      find.byKey(const Key('service-fan-scrim')),
    );
    final Rect capsule = tester.getRect(find.byKey(QClientNavBar.capsuleKey));
    final Rect x = tester.getRect(find.byKey(QClientNavBar.createKey));
    final Size screen = tester.view.physicalSize / tester.view.devicePixelRatio;
    expect(scrim, Rect.fromLTWH(0, 0, screen.width, screen.height));
    expect(scrim.contains(capsule.center), isTrue);
    // Painted above the nav bar: a tap on the capsule lands on the scrim.
    final HitTestResult hit = tester.hitTestOnBinding(capsule.center);
    final RenderObject scrimBox = tester.renderObject(
      find.byKey(const Key('service-fan-scrim')),
    );
    expect(hit.path.any((HitTestEntry e) => e.target == scrimBox), isTrue);
    final RenderObject capsuleBox = tester.renderObject(
      find.byKey(QClientNavBar.capsuleKey),
    );
    expect(hit.path.any((HitTestEntry e) => e.target == capsuleBox), isFalse);
    final ClipPath clip = tester.widget<ClipPath>(
      find.byKey(ClientServiceSpeedDial.holeKey),
    );
    final Path path = clip.clipper!.getClip(scrim.size);
    expect(path.contains(x.center), isFalse, reason: 'the X is in the hole');
    expect(path.contains(capsule.center), isTrue, reason: 'capsule blurred');
    expect(path.contains(const Offset(10, 10)), isTrue);
    // The X is the nav bar's own button, still an X, and still closes.
    expect(createTurns(tester), closeTo(0.125, 0.001));
  });

  testWidgets('speed dial: options fade and slide up in a stagger', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await tester.tap(find.byKey(QClientNavBar.createKey));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 60));
    double opacityOf(String name) {
      final Iterable<Opacity> all = tester.widgetList<Opacity>(
        find.ancestor(
          of: find.byKey(Key('service-fan-$name')),
          matching: find.byType(Opacity),
        ),
      );
      return all.first.opacity;
    }

    // Closest to the X leads.
    expect(opacityOf('notarial-request'), greaterThan(opacityOf('notarize')));
    await tester.pumpAndSettle();
    expect(opacityOf('notarize'), 1);
    expect(opacityOf('consultation'), 1);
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
    final GestureDetector label = tester.widget<GestureDetector>(
      find.descendant(of: card, matching: find.byType(GestureDetector)).first,
    );
    expect(label.onTap, isNull);
    // The card key sits on its own Opacity.
    // The speed dial draws the disabled option at 0.6.
    expect(tester.widget<Opacity>(card).opacity, closeTo(0.6, 0.001));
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

  // Vencent: speed dial animation.
  BackdropFilter scrimBlur(WidgetTester tester) =>
      tester.widget<BackdropFilter>(
        find.descendant(
          of: find.byKey(const Key('service-fan-scrim')),
          matching: find.byType(BackdropFilter),
        ),
      );

  double scrimSigma(WidgetTester tester) =>
      scrimBlur(tester).filter.toString().contains('blur')
      ? double.parse(
          RegExp(
            r'blur\(([0-9.]+)',
          ).firstMatch(scrimBlur(tester).filter.toString())!.group(1)!,
        )
      : -1;

  double scrimDim(WidgetTester tester) => tester
      .widget<ColoredBox>(
        find.descendant(
          of: find.byKey(const Key('service-fan-scrim')),
          matching: find.byType(ColoredBox),
        ),
      )
      .color
      .a;

  double optionOpacity(WidgetTester tester, String name) => tester
      .widgetList<Opacity>(
        find.ancestor(
          of: find.byKey(Key('service-fan-$name')),
          matching: find.byType(Opacity),
        ),
      )
      .first
      .opacity;

  double optionDy(WidgetTester tester, String name) => tester
      .widgetList<Transform>(
        find.ancestor(
          of: find.byKey(Key('service-fan-$name')),
          matching: find.byType(Transform),
        ),
      )
      .first
      .transform
      .getTranslation()
      .y;

  testWidgets('animation: mid-open blur, dim and + rotation are partial, and '
      'settled values are 10, 28% and an eighth turn', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await tester.tap(find.byKey(QClientNavBar.createKey));
    await tester.pump();
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 150));
    final double sigma = scrimSigma(tester);
    final double dim = scrimDim(tester);
    final double turns = createTurns(tester);
    expect(sigma, greaterThan(0));
    expect(sigma, lessThan(10));
    expect(dim, greaterThan(0));
    expect(dim, lessThan(0.28));
    expect(turns, greaterThan(0));
    expect(turns, lessThan(0.125));
    await tester.pump(const Duration(milliseconds: 200));
    expect(scrimSigma(tester), closeTo(10, 0.01));
    expect(scrimDim(tester), closeTo(0.28, 0.005));
    expect(createTurns(tester), closeTo(0.125, 0.001));
  });

  testWidgets('animation: options rise about 32 and stagger bottom first', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await tester.tap(find.byKey(QClientNavBar.createKey));
    await tester.pump();
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    double op(String n) => optionOpacity(tester, n);
    // Bottom option leads, top lags.
    expect(op('notarial-request'), greaterThan(op('consultation')));
    expect(op('consultation'), greaterThan(op('notarize')));
    // Still rising: offset below its resting place, at most 32.
    final double dy = optionDy(tester, 'notarial-request');
    expect(dy, greaterThan(0));
    expect(dy, lessThanOrEqualTo(ClientServiceSpeedDial.rise));
    await tester.pumpAndSettle();
    expect(optionDy(tester, 'notarize'), closeTo(0, 0.01));
    expect(op('notarize'), 1);
  });

  Future<void> expectReverseClose(
    WidgetTester tester,
    Future<void> Function() close,
  ) async {
    await close();
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    double op(String n) => optionOpacity(tester, n);
    // Top option leaves first.
    expect(op('notarize'), lessThan(op('notarial-request')));
    expect(scrimSigma(tester), lessThan(10));
    expect(createTurns(tester), lessThan(0.125));
    await tester.pump(const Duration(milliseconds: 100));
    expect(scrimSigma(tester), lessThan(10));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('service-fan-scrim')), findsNothing);
    expect(find.byIcon(Icons.add), findsWidgets);
    expect(tester.binding.transientCallbackCount, 0);
  }

  testWidgets('animation: closing by the scrim reverses', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openFromPlus(tester);
    await expectReverseClose(
      tester,
      () => tester.tapAt(const Offset(195, 120)),
    );
  });

  testWidgets('animation: closing by the X reverses', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openFromPlus(tester);
    await expectReverseClose(
      tester,
      () => tester.tap(find.byKey(QClientNavBar.createKey)),
    );
  });

  testWidgets('animation: an option closes the dial first, then acts', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openFromPlus(tester);
    await tester.tap(find.byKey(const Key('service-fan-consultation')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 120));
    // Still on the tab, dial closing.
    expect(location(router), '/documents');
    expect(find.byKey(const Key('service-fan-scrim')), findsOneWidget);
    expect(scrimSigma(tester), lessThan(10));
    await tester.pumpAndSettle();
    expect(location(router), AppRoutes.requestWizard);
    expect(tester.binding.transientCallbackCount, 0);
  });

  testWidgets('animation: Notarization closes the dial, and cancelling the '
      'mode sheet opens it again', (WidgetTester tester) async {
    await pumpShell(tester);
    await openFromPlus(tester);
    await tester.tap(find.byKey(const Key('service-fan-notarize')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
    // Dismiss the mode sheet without choosing.
    await tester.tapAt(const Offset(195, 40));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
    expect(find.byKey(const Key('service-fan-scrim')), findsOneWidget);
    expect(scrimSigma(tester), closeTo(10, 0.01));
    expect(createTurns(tester), closeTo(0.125, 0.001));
  });
}
