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
import 'package:mobile/features/request/domain/appointment_purpose.dart';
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

  Future<void> pickMode(WidgetTester tester, String mode) async {
    await tester.tap(find.byKey(Key('session-mode-card-$mode')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-continue')));
    await tester.pumpAndSettle();
  }

  FilledButton modeContinue(WidgetTester tester) => tester.widget<FilledButton>(
    find.byKey(const Key('session-mode-continue')),
  );

  testWidgets('tapping Notarization opens the session mode bottom sheet', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openDocumentsStep(tester);
    expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
    expect(find.byKey(const Key('service-select-sheet')), findsOneWidget);
    expect(find.byKey(const Key('add-documents-sheet')), findsNothing);
    expect(location(router), '/documents');
    final Rect sheet = tester.getRect(
      find.byKey(const Key('session-mode-sheet')),
    );
    // A bottom sheet: its bottom sits at the bottom of the screen.
    expect(sheet.bottom, closeTo(844, 1));
    expect(find.text('Choose your session mode'), findsOneWidget);
    expect(find.text('Video call with your notary'), findsOneWidget);
    expect(find.text("Visit your notary's office"), findsOneWidget);
    final Rect online = tester.getRect(
      find.byKey(const Key('session-mode-card-remote')),
    );
    final Rect inPerson = tester.getRect(
      find.byKey(const Key('session-mode-card-inPerson')),
    );
    // Stacked, not side by side.
    expect(online.bottom, lessThanOrEqualTo(inPerson.top));
    // Notarization is selected behind it, with its check.
    expect(
      find.byKey(const Key('service-select-check-notarization')),
      findsOneWidget,
    );
    expect(navHidden(tester), isTrue);
  });

  testWidgets('Continue stays disabled until an option is picked', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    // No preselection, even if the draft already holds a mode.
    expect(modeContinue(tester).onPressed, isNull);
    await tester.tap(find.byKey(const Key('session-mode-card-inPerson')));
    await tester.pumpAndSettle();
    expect(modeContinue(tester).onPressed, isNotNull);
    // Nothing is written until Continue.
    final RequestDraft draft = await container.read(
      requestDraftControllerProvider.future,
    );
    expect(draft.mode, isNot(SessionMode.inPerson));
  });

  for (final (String card, SessionMode mode) in <(String, SessionMode)>[
    ('remote', SessionMode.remote),
    ('inPerson', SessionMode.inPerson),
  ]) {
    testWidgets('Continue with $card writes the mode and opens documents', (
      WidgetTester tester,
    ) async {
      await pumpShell(tester);
      await openDocumentsStep(tester);
      await pickMode(tester, card);
      expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
      expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
      final RequestDraft draft = await container.read(
        requestDraftControllerProvider.future,
      );
      expect(draft.mode, mode);
      expect(draft.purpose, AppointmentPurpose.notarization);
    });
  }

  testWidgets('an outside tap closes only the mode sheet and deselects', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openDocumentsStep(tester);
    await tester.tapAt(const Offset(195, 40));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
    expect(find.byKey(const Key('service-select-sheet')), findsOneWidget);
    expect(
      find.byKey(const Key('service-select-check-notarization')),
      findsNothing,
    );
    expect(location(router), '/documents');
    expect(navHidden(tester), isTrue);
  });

  testWidgets('swiping the mode sheet down closes only it and deselects', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    await tester.fling(
      find.byKey(const Key('session-mode-heading')),
      const Offset(0, 400),
      1200,
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
    expect(find.byKey(const Key('service-select-sheet')), findsOneWidget);
    expect(
      find.byKey(const Key('service-select-check-notarization')),
      findsNothing,
    );
    expect(navHidden(tester), isTrue);
  });

  testWidgets('system Back closes only the mode sheet and deselects', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
    expect(find.byKey(const Key('service-select-sheet')), findsOneWidget);
    expect(
      find.byKey(const Key('service-select-check-notarization')),
      findsNothing,
    );
  });

  testWidgets('system Back on documents returns to step 1, mode sheet closed', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    await pickMode(tester, 'remote');
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('add-documents-sheet')), findsNothing);
    expect(find.byKey(const Key('service-select-sheet')), findsOneWidget);
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
    expect(navHidden(tester), isTrue);
  });

  testWidgets('details Back returns to the documents step', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    await pickMode(tester, 'remote');
    await addDocument(tester, 'one.pdf');
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    await pickPreferredAppointment(tester);
    expect(find.byKey(const Key('document-details-back')), findsOneWidget);
    await tester.tap(find.byKey(const Key('document-details-back')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
  });
}
