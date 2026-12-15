import 'package:flutter/foundation.dart';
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
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// VD-29 keyboard fix — no overflow on the documents or session mode step while the
/// purpose keyboard is open or closing.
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

  Future<void> openModeStep(WidgetTester tester) async {
    await openDocumentsStep(tester);
    await addDocument(tester, 'one.pdf');
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    await pickPreferredAppointment(tester);
  }

  /// VD-29 keyboard fix: collect every layout error Flutter reports.
  List<String> watchErrors() {
    final List<String> errors = <String>[];
    final FlutterExceptionHandler? old = FlutterError.onError;
    FlutterError.onError = (FlutterErrorDetails d) {
      errors.add(d.exceptionAsString());
    };
    addTearDown(() => FlutterError.onError = old);
    return errors;
  }

  Future<void> setInset(WidgetTester tester, double inset) async {
    tester.view.viewInsets = FakeViewPadding(bottom: inset);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
  }

  for (final double inset in <double>[0, 150, 300, 450]) {
    testWidgets(
      'documents step does not overflow with the keyboard at $inset',
      (WidgetTester tester) async {
        final List<String> errors = watchErrors();
        await pumpShell(tester);
        await openDocumentsStep(tester);
        await addDocument(tester, 'Affidavit of Loss.pdf');
        await tester.enterText(
          find.byKey(const Key('add-documents-purpose-field-0')),
          'Bank requirement',
        );
        await setInset(tester, inset);
        expect(errors, isEmpty);
        expect(tester.takeException(), isNull);
        // Several documents, so the sheet is at its tallest.
        for (int n = 0; n < 4; n++) {
          await addDocument(tester, 'doc$n.pdf');
        }
        await tester.pump();
        expect(errors, isEmpty);
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'session mode step does not overflow with the keyboard at $inset',
      (WidgetTester tester) async {
        final List<String> errors = watchErrors();
        await pumpShell(tester);
        await openModeStep(tester);
        await setInset(tester, inset);
        expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
        expect(errors, isEmpty);
        expect(tester.takeException(), isNull);
        final Rect sheet = tester.getRect(
          find.byKey(const Key('session-mode-sheet')),
        );
        final Rect cont = tester.getRect(
          find.byKey(const Key('session-mode-continue')),
        );
        expect(cont.bottom, lessThanOrEqualTo(844 - inset));
        expect(sheet.bottom, lessThanOrEqualTo(cont.top));
        if (inset == 0) expect(sheet.height, closeTo(844 * 0.63, 1));
      },
    );
  }

  testWidgets(
    'Continue with the purpose keyboard open, closing during the mode step',
    (WidgetTester tester) async {
      final List<String> errors = watchErrors();
      await pumpShell(tester);
      await openDocumentsStep(tester);
      await addDocument(tester, 'Affidavit of Loss.pdf');
      final Finder field = find.byKey(
        const Key('add-documents-purpose-field-0'),
      );
      await tester.enterText(field, 'Bank requirement');
      await setInset(tester, 300);
      expect(tester.testTextInput.isVisible, isTrue);

      await tester.tap(find.byKey(const Key('add-documents-continue')));
      await tester.pump();
      // VD-29: the button opens the preferred appointment sheet first.
      expect(
        find.byKey(const Key('preferred-appointment-sheet')),
        findsOneWidget,
      );
      // The purpose field lost focus, so the keyboard closes.
      expect(tester.testTextInput.isVisible, isFalse);
      for (double inset = 300; inset >= 0; inset -= 25) {
        tester.view.viewInsets = FakeViewPadding(bottom: inset);
        await tester.pump(const Duration(milliseconds: 30));
        expect(errors, isEmpty, reason: 'inset $inset');
      }
      await tester.pumpAndSettle();
      await pickPreferredAppointment(tester);
      expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
      expect(errors, isEmpty);
      expect(tester.takeException(), isNull);
      final Rect sheet = tester.getRect(
        find.byKey(const Key('session-mode-sheet')),
      );
      expect(sheet.height, closeTo(844 * 0.63, 1));

      // Back to the documents step while the keyboard is up again.
      await setInset(tester, 300);
      await tester.tap(find.byKey(const Key('session-mode-back')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 150));
      for (double inset = 300; inset >= 0; inset -= 25) {
        tester.view.viewInsets = FakeViewPadding(bottom: inset);
        await tester.pump(const Duration(milliseconds: 30));
        expect(errors, isEmpty, reason: 'back inset $inset');
      }
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
      expect(errors, isEmpty);
      expect(tester.takeException(), isNull);
    },
  );
}
