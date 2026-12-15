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
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/preferred_appointment_sheet.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// VD-29 — the preferred appointment sheet between step 2 and the session mode step.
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

  Future<void> openDocumentsStep(WidgetTester tester) async {
    await tester.tap(find.byKey(QClientNavBar.createKey));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('service-select-card-notarization')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-card-remote')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-continue')));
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

  Future<FilledButton> openSheet(WidgetTester tester) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    await addDocument(tester, 'Affidavit of Loss.pdf');
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    return tester.widget<FilledButton>(
      find.byKey(const Key('preferred-appointment-continue')),
    );
  }

  Future<void> pickTomorrow(WidgetTester tester) async {
    final DateTime manila = DateTime.now().toUtc().add(
      const Duration(hours: 8),
    );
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
  }

  Future<void> pickTime(WidgetTester tester) async {
    await tester.tap(find.byKey(const Key('preferred-appointment-time')));
    await tester.pumpAndSettle();
    expect(find.byType(TimePickerDialog), findsOneWidget);
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
  }

  testWidgets(
    'the step 2 button reads Set preferred appointment and opens the sheet',
    (WidgetTester tester) async {
      await pumpShell(tester);
      await openDocumentsStep(tester);
      await addDocument(tester, 'Affidavit of Loss.pdf');
      final Finder button = find.byKey(const Key('add-documents-continue'));
      expect(
        find.descendant(
          of: button,
          matching: find.text('Set preferred appointment'),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: button,
          matching: find.byIcon(Icons.calendar_month_outlined),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(of: button, matching: find.text('Continue')),
        findsNothing,
      );
      await tester.tap(button);
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('preferred-appointment-sheet')),
        findsOneWidget,
      );
      expect(find.text('Preferred appointment'), findsOneWidget);
      expect(
        find.byKey(const Key('preferred-appointment-grid')),
        findsOneWidget,
      );
      expect(find.text('Time'), findsOneWidget);
      // Still on step 2 underneath; session mode waits for the sheet's Continue.
      expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
    },
  );

  testWidgets(
    'sheet Continue is disabled until both date and time are picked',
    (WidgetTester tester) async {
      FilledButton cont = await openSheet(tester);
      expect(cont.onPressed, isNull);
      await pickTomorrow(tester);
      cont = tester.widget<FilledButton>(
        find.byKey(const Key('preferred-appointment-continue')),
      );
      expect(cont.onPressed, isNull);
      await pickTime(tester);
      cont = tester.widget<FilledButton>(
        find.byKey(const Key('preferred-appointment-continue')),
      );
      expect(cont.onPressed, isNotNull);
    },
  );

  testWidgets('a time alone does not enable Continue', (
    WidgetTester tester,
  ) async {
    FilledButton cont = await openSheet(tester);
    await pickTime(tester);
    cont = tester.widget<FilledButton>(
      find.byKey(const Key('preferred-appointment-continue')),
    );
    expect(cont.onPressed, isNull);
  });

  testWidgets(
    'past days are disabled and the previous month cannot be opened',
    (WidgetTester tester) async {
      await openSheet(tester);
      final IconButton prev = tester.widget<IconButton>(
        find.byKey(const Key('preferred-appointment-prev')),
      );
      expect(prev.onPressed, isNull);
      final DateTime manila = DateTime.now().toUtc().add(
        const Duration(hours: 8),
      );
      if (manila.day > 1) {
        final InkWell yesterday = tester.widget<InkWell>(
          find.byKey(Key('preferred-appointment-day-${manila.day - 1}')),
        );
        expect(yesterday.onTap, isNull);
      }
    },
  );

  testWidgets('sheet Continue saves the pick in UTC and goes to details', (
    WidgetTester tester,
  ) async {
    await openSheet(tester);
    await pickTomorrow(tester);
    await pickTime(tester);
    await tester.tap(find.byKey(const Key('preferred-appointment-continue')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('preferred-appointment-sheet')), findsNothing);
    expect(find.byKey(const Key('document-details-back')), findsOneWidget);
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);

    final RequestDraft draft = await container.read(
      requestDraftControllerProvider.future,
    );
    final DateTime? saved = draft.preferredNotarizationAt;
    expect(saved, isNotNull);
    expect(saved!.isUtc, isTrue);
    final DateTime manila = DateTime.now().toUtc().add(
      const Duration(hours: 8),
    );
    final DateTime tomorrow = DateTime(
      manila.year,
      manila.month,
      manila.day + 1,
    );
    final DateTime savedManila = saved.add(const Duration(hours: 8));
    expect(savedManila.day, tomorrow.day);
    expect(savedManila.month, tomorrow.month);
  });

  testWidgets('dismissing the sheet stays on step 2', (
    WidgetTester tester,
  ) async {
    await openSheet(tester);
    await tester.tapAt(const Offset(195, 20));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('preferred-appointment-sheet')), findsNothing);
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
  });

  testWidgets('the sheet fits a small screen with the keyboard up', (
    WidgetTester tester,
  ) async {
    await openSheet(tester);
    tester.view.physicalSize = const Size(320, 568);
    tester.view.viewInsets = const FakeViewPadding(bottom: 260);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(
      find.byKey(const Key('preferred-appointment-continue')),
      findsOneWidget,
    );
  });

  test('Manila wall clock converts to UTC, and past minutes are invalid', () {
    // 17 Dec 2026 1:30 PM PHT is 05:30 UTC.
    final DateTime utc = manilaWallClockToUtc(
      DateTime(2026, 12, 17),
      const TimeOfDay(hour: 13, minute: 30),
    );
    expect(utc, DateTime.utc(2026, 12, 17, 5, 30));
    final DateTime now = DateTime.utc(2026, 12, 17, 5, 30, 40);
    expect(isPreferredAppointmentValid(utc, now: now), isTrue);
    expect(
      isPreferredAppointmentValid(DateTime.utc(2026, 12, 17, 5, 29), now: now),
      isFalse,
    );
    expect(isPreferredAppointmentValid(null, now: now), isFalse);
  });
}
