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

/// Upload flow: the X on Add documents and Document details asks before leaving when
/// documents have been uploaded.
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
    await tester.tap(find.byKey(const Key('service-fan-notarize')));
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

  Future<void> openDetails(WidgetTester tester) async {
    await openDocumentsStep(tester);
    await addDocument(tester, 'one.pdf');
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    await pickPreferredAppointment(tester);
    expect(find.byKey(const Key('document-details-close')), findsOneWidget);
  }

  Future<int> docCount() async => (await container.read(
    requestDraftControllerProvider.future,
  )).documents.length;

  final Finder sheet = find.byKey(const Key('upload-leave-sheet'));

  testWidgets('Add documents: X with 0 documents closes with no sheet', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    await tester.tap(find.byKey(const Key('add-documents-close')));
    await tester.pumpAndSettle();
    expect(sheet, findsNothing);
    expect(find.byKey(const Key('add-documents-close')), findsNothing);
  });

  testWidgets(
    'Add documents: X with 1 document asks with the singular message',
    (WidgetTester tester) async {
      await pumpShell(tester);
      await openDocumentsStep(tester);
      await addDocument(tester, 'one.pdf');
      await tester.tap(find.byKey(const Key('add-documents-close')));
      await tester.pumpAndSettle();
      expect(sheet, findsOneWidget);
      expect(find.text('Leave upload?'), findsOneWidget);
      expect(
        find.text('Your uploaded document will be removed if you leave.'),
        findsOneWidget,
      );
      expect(find.text('Keep uploading'), findsOneWidget);
      expect(find.text('Remove & leave'), findsOneWidget);
    },
  );

  testWidgets('Add documents: Keep uploading keeps the screen and documents', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    await addDocument(tester, 'one.pdf');
    await addDocument(tester, 'two.pdf');
    await tester.tap(find.byKey(const Key('add-documents-close')));
    await tester.pumpAndSettle();
    expect(
      find.text('Your uploaded documents will be removed if you leave.'),
      findsOneWidget,
    );
    await tester.tap(find.byKey(const Key('upload-leave-keep')));
    await tester.pumpAndSettle();
    expect(sheet, findsNothing);
    expect(find.byKey(const Key('add-documents-close')), findsOneWidget);
    expect(await docCount(), 2);
  });

  testWidgets(
    'Add documents: dismissing the sheet keeps the screen and documents',
    (WidgetTester tester) async {
      await pumpShell(tester);
      await openDocumentsStep(tester);
      await addDocument(tester, 'one.pdf');
      await tester.tap(find.byKey(const Key('add-documents-close')));
      await tester.pumpAndSettle();
      await tester.tapAt(const Offset(195, 60));
      await tester.pumpAndSettle();
      expect(sheet, findsNothing);
      expect(find.byKey(const Key('add-documents-close')), findsOneWidget);
      expect(await docCount(), 1);
    },
  );

  testWidgets('Add documents: Remove & leave clears the documents and closes', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    await addDocument(tester, 'one.pdf');
    await addDocument(tester, 'two.pdf');
    await tester.tap(find.byKey(const Key('add-documents-close')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('upload-leave-remove')));
    await tester.pumpAndSettle();
    expect(sheet, findsNothing);
    expect(find.byKey(const Key('add-documents-close')), findsNothing);
    expect(await docCount(), 0);
  });

  testWidgets(
    'Document details: X asks; Keep keeps, Remove clears and closes',
    (WidgetTester tester) async {
      await pumpShell(tester);
      await openDetails(tester);
      await tester.tap(find.byKey(const Key('document-details-close')));
      await tester.pumpAndSettle();
      expect(sheet, findsOneWidget);
      expect(
        find.text('Your uploaded document will be removed if you leave.'),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const Key('upload-leave-keep')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('document-details-close')), findsOneWidget);
      expect(await docCount(), 1);

      await tester.tap(find.byKey(const Key('document-details-close')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('upload-leave-remove')));
      await tester.pumpAndSettle();
      expect(sheet, findsNothing);
      expect(find.byKey(const Key('document-details-close')), findsNothing);
      expect(await docCount(), 0);
    },
  );
}
