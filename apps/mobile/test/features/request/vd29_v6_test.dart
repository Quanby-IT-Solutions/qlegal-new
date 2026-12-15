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
import 'dart:io';

import 'package:mobile/features/documents/presentation/sheet_uploads.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// VD-29 v6 — compact cards, the outside upload row, optional purpose, the eye preview,
/// per-card progress, the nav during the + flow, and the removed add-document route.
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

  FilledButton continueButton(WidgetTester tester) => tester
      .widget<FilledButton>(find.byKey(const Key('add-documents-continue')));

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

  testWidgets(
    'cards are compact, with the eye left of the trash and a purpose field',
    (WidgetTester tester) async {
      await pumpShell(tester);
      await openDocumentsStep(tester);
      await addDocument(tester, 'Affidavit of Loss');

      final Rect card = tester.getRect(
        find.byKey(const Key('add-documents-card-0')),
      );
      expect(card.height, lessThan(150));
      final Rect eye = tester.getRect(
        find.byKey(const Key('add-documents-view-0')),
      );
      final Rect trash = tester.getRect(
        find.byKey(const Key('add-documents-remove-0')),
      );
      expect(eye.center.dx, lessThan(trash.center.dx));
      expect(find.text('Purpose of notarization (optional)'), findsOneWidget);
      final Rect field = tester.getRect(
        find.byKey(const Key('add-documents-purpose-field-0')),
      );
      expect(field.height, lessThanOrEqualTo(48));
    },
  );

  testWidgets('Upload another document is a slim row outside the sheet', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    expect(find.byKey(const Key('add-documents-upload-another')), findsNothing);
    await addDocument(tester, 'one.pdf');

    final Finder row = find.byKey(const Key('add-documents-upload-another'));
    expect(row, findsOneWidget);
    expect(find.byKey(const Key('add-documents-upload-tile')), findsNothing);
    final Rect sheet = tester.getRect(
      find.byKey(const Key('add-documents-sheet')),
    );
    final Rect rowRect = tester.getRect(row);
    final Rect cont = tester.getRect(
      find.byKey(const Key('add-documents-continue')),
    );
    expect(rowRect.top, greaterThanOrEqualTo(sheet.bottom));
    expect(rowRect.bottom, lessThanOrEqualTo(cont.top));
    expect(rowRect.height, 40);
  });

  testWidgets('the purpose is optional: Continue enables with it empty', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    expect(continueButton(tester).onPressed, isNull);
    await addDocument(tester, 'one.pdf');
    final RequestDraft draft = await container.read(
      requestDraftControllerProvider.future,
    );
    expect(draft.documents.single.hasPurpose, isFalse);
    expect(continueButton(tester).onPressed, isNotNull);
    expect(draft.isComplete(RequestStep.document), isTrue);
  });

  testWidgets('the eye opens the preview page for that document', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    await addDocument(tester, 'Affidavit of Loss', purpose: 'Deed of sale');
    await tester.tap(find.byKey(const Key('add-documents-view-0')));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));

    expect(find.byKey(const Key('document-preview-page')), findsOneWidget);
    expect(find.byKey(const Key('document-preview-back')), findsOneWidget);
    expect(find.textContaining('Deed of sale'), findsOneWidget);
    await tester.tap(find.byKey(const Key('document-preview-back')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('document-preview-page')), findsNothing);
  });

  testWidgets('an upload in flight is its own card with a progress bar', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    container
        .read(sheetUploadsProvider.notifier)
        .showPending(
          const PendingUpload(
            id: 7,
            name: 'Special Power of Attorney.docx',
            mimeType:
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            progress: 0.64,
          ),
        );
    await tester.pump();

    expect(find.byKey(const Key('add-documents-pending-7')), findsOneWidget);
    expect(find.byKey(const Key('add-documents-heading')), findsNothing);
    final LinearProgressIndicator bar = tester.widget<LinearProgressIndicator>(
      find.byKey(const Key('add-documents-progress-7')),
    );
    expect(bar.value, 0.64);
    expect(find.text('64% · Converting to PDF'), findsOneWidget);
    expect(continueButton(tester).onPressed, isNull);
  });

  testWidgets('the bottom nav is hidden while the + flow is showing', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    expect(navHidden(tester), isFalse);
    await tester.tap(find.byKey(QClientNavBar.createKey));
    await tester.pumpAndSettle();
    expect(navHidden(tester), isTrue);
    await tester.tap(find.byKey(const Key('service-select-card-notarization')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('service-select-continue')));
    await tester.pumpAndSettle();
    expect(navHidden(tester), isTrue);
    // Exiting brings the nav back on Home.
    await tester.tap(find.byKey(const Key('add-documents-close')));
    await tester.pumpAndSettle();
    expect(navHidden(tester), isFalse);
  });

  testWidgets('the hidden nav cannot be tapped from the documents step', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openDocumentsStep(tester);
    expect(navHidden(tester), isTrue);
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
    await tester.tap(
      find.descendant(
        of: find.byType(QClientNavBar, skipOffstage: false),
        matching: find.text('Requests', skipOffstage: false),
      ),
      warnIfMissed: false,
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
    expect(location(router), '/documents');
  });

  test('the old add-document route is gone', () {
    expect(
      File(
        'lib/features/documents/presentation/screens/add_document_route.dart',
      ).existsSync(),
      isFalse,
    );
    final String router = File(
      'lib/core/navigation/app_router.dart',
    ).readAsStringSync();
    expect(router, isNot(contains('AddDocumentRoute')));
    expect(router, isNot(contains('/request/new/document')));
  });
}
