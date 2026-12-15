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

  double slideY(WidgetTester tester) => tester
      .widget<SlideTransition>(find.byKey(const Key('service-select-slide')))
      .position
      .value
      .dy;

  Border cardBorder(WidgetTester tester, String purpose) {
    final AnimatedContainer c = tester.widget<AnimatedContainer>(
      find.descendant(
        of: find.byKey(
          Key('service-select-card-NAME'.replaceFirst('NAME', purpose)),
        ),
        matching: find.byType(AnimatedContainer),
      ),
    );
    return (c.decoration! as BoxDecoration).border! as Border;
  }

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

    expect(find.byKey(const Key('service-select-sheet')), findsOneWidget);
    expect(find.text('What service'), findsOneWidget);
    expect(find.text('do you need?'), findsOneWidget);
    // VD-29 job B: the service cards carry no guide or helper text.
    expect(find.text('Online or in person'), findsNothing);
    expect(find.text('Talk to a lawyer'), findsNothing);
    expect(find.byKey(const Key('service-select-continue')), findsNothing);
    expect(find.text('Continue'), findsNothing);
    expect(
      find.byKey(const Key('service-select-check-notarization')),
      findsNothing,
    );
    expect(
      find.byKey(const Key('service-select-check-consultation')),
      findsNothing,
    );
    expect(cardBorder(tester, 'notarization').top.width, 1);
    // The sheet slides down from above the top edge.
    expect(slideY(tester), 0);
    // VD-29 job C: the bottom nav is hidden on the service sheet.
    expect(navHidden(tester), isTrue);
  });

  testWidgets('tapping Notarization draws the 2px border and the check', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openFromPlus(tester);

    await tester.tap(find.byKey(const Key('service-select-card-notarization')));
    await tester.pumpAndSettle();

    final Border chosen = cardBorder(tester, 'notarization');
    expect(chosen.top.width, 2);
    expect(chosen.top.color, AppTheme.light().colorScheme.primary);
    expect(
      find.byKey(const Key('service-select-check-notarization')),
      findsOneWidget,
    );
    expect(cardBorder(tester, 'consultation').top.width, 1);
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
      await tester.tap(find.byKey(Key('service-select-card-$purpose')));
      await tester.pumpAndSettle();

      expect(location(router), AppRoutes.requestWizard);
      expect(find.byKey(const Key('service-select-sheet')), findsNothing);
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
      await tester.tap(
        find.byKey(const Key('service-select-card-notarization')),
      );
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
      expect(find.byKey(const Key('service-select-sheet')), findsNothing);
      expect(find.byType(VerificationRequiredSheet), findsOneWidget);
    },
  );

  testWidgets('gating: an unconfirmed email is asked to confirm first', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester, who: profile(emailVerified: false));
    await openFromPlus(tester);
    expect(find.byKey(const Key('service-select-sheet')), findsNothing);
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
    expect(slideY(tester), lessThan(0));
    expect(location(router), '/documents');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('service-select-sheet')), findsNothing);
    expect(location(router), AppRoutes.home);
    expect(find.text('tab ${AppRoutes.home}'), findsOneWidget);
  }

  testWidgets('X slides the sheet up, then lands on Home', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openFromPlus(tester);
    await expectDismissLandsOnHome(
      tester,
      router,
      () => tester.tap(find.byKey(const Key('service-select-close'))),
    );
  });

  testWidgets('a tap outside keeps the sheet open', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openFromPlus(tester);
    final String before = location(router);
    await tester.tapAt(const Offset(195, 720));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('service-select-sheet')), findsOneWidget);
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
    expect(find.byKey(const Key('service-select-sheet')), findsOneWidget);
    expect(location(router), before);
  });
}
