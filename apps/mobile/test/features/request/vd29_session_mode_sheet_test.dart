import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// VD-29 B — the session mode step drawn as a top sheet after the documents step.
void main() {
  late ProviderContainer container;

  Future<GoRouter> pumpShell(WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final GoRouter router = GoRouter(
      initialLocation: '/documents',
      routes: <RouteBase>[
        ShellRoute(
          builder: (BuildContext context, GoRouterState state, Widget c) =>
              QAppShell(location: state.matchedLocation, child: c),
          routes: <RouteBase>[
            for (final NavDestination d in NavDestination.values)
              GoRoute(
                path: d.route,
                builder: (BuildContext context, GoRouterState state) =>
                    Scaffold(body: Center(child: Text('tab \${d.route}'))),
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
          (Ref ref) async => UserProfile.fromJson(<String, Object?>{
            'id': 'u1',
            'name': 'Maria Santos',
            'email': 'maria@example.ph',
            'role': 'client',
            'identityStatus': 'verified',
            'emailVerified': true,
            'phone': '+639171234567',
          })!,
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

  String location(GoRouter r) => r.routerDelegate.currentConfiguration.uri.path;

  /// VD-29: step 2's button opens the preferred appointment sheet; pick tomorrow at the
  /// default time and Continue, which leads on to the session mode step.
  Future<void> pickPreferredAppointment(WidgetTester tester) async {
    if (find
        .byKey(const Key('preferred-appointment-sheet'))
        .evaluate()
        .isEmpty) {
      return;
    }
    final DateTime manila = DateTime.now().toUtc().add(const Duration(hours: 8));
    final DateTime tomorrow = DateTime(
      manila.year,
      manila.month,
      manila.day + 1,
    );
    if (tomorrow.month != manila.month) {
      await tester.tap(find.byKey(const Key('preferred-appointment-next')));
      await tester.pumpAndSettle();
    }
    await tester.tap(
      find.byKey(Key('preferred-appointment-day-${tomorrow.day}')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('preferred-appointment-time')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('preferred-appointment-continue')));
    await tester.pumpAndSettle();
  }

  Future<void> openDocumentsStep(WidgetTester tester) async {
    await tester.tap(find.byKey(QClientNavBar.createKey));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('service-select-card-notarization')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('service-select-continue')));
    await tester.pumpAndSettle();
  }

  Future<void> addDocument(
    WidgetTester tester,
    String title, {
    String purpose = '',
  }) async {
    final RequestDraft draft = await container.read(
      requestDraftControllerProvider.future,
    );
    await container
        .read(requestDraftControllerProvider.notifier)
        .record(
          draft.withDocument(
            RequestDocument(
              fileObjectIds: <String>['f-\$title'],
              title: title,
              mimeType: 'application/pdf',
              sizeBytes: 1258291,
              purpose: purpose,
            ),
          ),
        );
    await tester.pumpAndSettle();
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

  int selectedTabs(WidgetTester tester) {
    return tester
        .widgetList<Semantics>(
          find.descendant(
            of: find.byType(QClientNavBar),
            matching: find.byType(Semantics),
          ),
        )
        .where((Semantics s) => s.properties.selected ?? false)
        .length;
  }

  double slideY(WidgetTester tester) => tester
      .widget<SlideTransition>(find.byKey(const Key('service-select-slide')))
      .position
      .value
      .dy;

  Future<void> openModeStep(WidgetTester tester) async {
    await openDocumentsStep(tester);
    await addDocument(tester, 'one.pdf');
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    await pickPreferredAppointment(tester);
  }

  FilledButton modeContinue(WidgetTester tester) => tester.widget<FilledButton>(
    find.byKey(const Key('session-mode-continue')),
  );

  testWidgets('documents Continue shows the session mode sheet in place', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openModeStep(tester);
    expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
    expect(find.byKey(const Key('add-documents-sheet')), findsNothing);
    expect(location(router), '/documents');
    final Rect sheet = tester.getRect(
      find.byKey(const Key('session-mode-sheet')),
    );
    expect(sheet.top, 0);
    expect(sheet.height, closeTo(844 * 0.63, 1));
    expect(find.text('Choose your'), findsOneWidget);
    expect(find.text('session mode'), findsOneWidget);
    expect(find.text('Video call with your notary'), findsOneWidget);
    expect(find.text("Visit your notary's office"), findsOneWidget);
    expect(find.textContaining('Select how you want'), findsNothing);
    expect(find.textContaining('Your notary proposes a time'), findsNothing);
    final Rect online = tester.getRect(
      find.byKey(const Key('session-mode-card-remote')),
    );
    final Rect inPerson = tester.getRect(
      find.byKey(const Key('session-mode-card-inPerson')),
    );
    expect(online.top, inPerson.top);
    expect(online.right, lessThan(inPerson.left));
    expect(inPerson.bottom, lessThanOrEqualTo(sheet.bottom));
    final Rect cont = tester.getRect(
      find.byKey(const Key('session-mode-continue')),
    );
    expect(cont.top, greaterThan(sheet.bottom));
    expect(selectedTabs(tester), 0);
  });

  testWidgets('choosing a card writes the existing draft mode', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openModeStep(tester);
    expect(modeContinue(tester).onPressed, isNull);
    await tester.tap(find.byKey(const Key('session-mode-card-inPerson')));
    await tester.pumpAndSettle();
    RequestDraft draft = await container.read(
      requestDraftControllerProvider.future,
    );
    expect(draft.mode, SessionMode.inPerson);
    expect(
      find.byKey(const Key('session-mode-check-inPerson')),
      findsOneWidget,
    );
    expect(modeContinue(tester).onPressed, isNotNull);
    await tester.tap(find.byKey(const Key('session-mode-card-remote')));
    await tester.pumpAndSettle();
    draft = await container.read(requestDraftControllerProvider.future);
    expect(draft.mode, SessionMode.remote);
    expect(find.byKey(const Key('session-mode-check-remote')), findsOneWidget);
    expect(find.byKey(const Key('session-mode-check-inPerson')), findsNothing);
  });

  testWidgets('mode Back returns to the documents step', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openModeStep(tester);
    await tester.tap(find.byKey(const Key('session-mode-back')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
    expect(find.byKey(const Key('add-documents-card-0')), findsOneWidget);
  });

  testWidgets('X on the mode step slides the sheet up, then lands on Home', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openModeStep(tester);
    await tester.tap(find.byKey(const Key('session-mode-close')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 140));
    expect(slideY(tester), lessThan(0));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
    expect(location(router), AppRoutes.home);
  });

  testWidgets('the bottom nav is hidden on the mode step', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openModeStep(tester);
    expect(navHidden(tester), isTrue);
  });

  testWidgets('mode Continue opens Document details, and Back returns', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openModeStep(tester);
    await tester.tap(find.byKey(const Key('session-mode-card-remote')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-continue')));
    await tester.pumpAndSettle();

    // VD-29 step 4: Document details replaces the review for the + flow.
    expect(location(router), '/documents');
    expect(find.text('Document details'), findsOneWidget);
    expect(container.read(serviceSheetModePhaseProvider), isFalse);

    await tester.tap(find.byKey(const Key('document-details-back')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
    expect(find.byKey(const Key('session-mode-check-remote')), findsOneWidget);
  });
}
