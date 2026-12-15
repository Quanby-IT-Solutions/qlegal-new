import 'package:flutter/material.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// VD-29 A/B — the notarization "Add your documents" step inside the top sheet, and the
/// upload options sheet.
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

  /// FLOW-5: each notarization document needs a purpose before Continue.
  Future<void> addPurpose(WidgetTester tester, int index, String text) async {
    final RequestDraft draft = await container.read(
      requestDraftControllerProvider.future,
    );
    final List<RequestDocument> documents = <RequestDocument>[
      ...draft.documents,
    ];
    documents[index] = documents[index].withPurpose(text);
    await container
        .read(requestDraftControllerProvider.notifier)
        .record(draft.copyWith(documents: documents));
    await tester.pumpAndSettle();
  }

  FilledButton continueButton(WidgetTester tester) => tester
      .widget<FilledButton>(find.byKey(const Key('add-documents-continue')));

  double sheetHeight(WidgetTester tester) =>
      tester.getSize(find.byKey(const Key('add-documents-sheet'))).height;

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

  testWidgets(
    'Notarization Continue morphs the sheet into the empty documents step',
    (WidgetTester tester) async {
      final GoRouter router = await pumpShell(tester);
      await openDocumentsStep(tester);

      expect(location(router), '/documents');
      expect(find.byKey(const Key('service-fan-scrim')), findsNothing);
      expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
      expect(find.text('Add your'), findsOneWidget);
      expect(find.text('documents'), findsOneWidget);
      expect(
        find.text('PDF, Word or photos. Up to $uploadLimitBaseMb MB each.'),
        findsOneWidget,
      );
      expect(find.text('Upload document'), findsOneWidget);
      // The upload tile is inside the sheet.
      final Rect sheet = tester.getRect(
        find.byKey(const Key('add-documents-sheet')),
      );
      final Rect tile = tester.getRect(
        find.byKey(const Key('add-documents-upload-tile')),
      );
      expect(sheet.contains(tile.topLeft), isTrue);
      expect(sheet.contains(tile.bottomRight - const Offset(1, 1)), isTrue);
      expect(sheet.height, closeTo(844 * 0.63, 1));
      expect(continueButton(tester).onPressed, isNull);
      expect(navHidden(tester), isTrue);
    },
  );

  testWidgets('after an upload the heading goes and the cards show', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    await addDocument(tester, 'contract.docx');

    expect(find.byKey(const Key('add-documents-heading')), findsNothing);
    expect(find.byKey(const Key('add-documents-subline')), findsNothing);
    expect(find.byKey(const Key('add-documents-card-0')), findsOneWidget);
    expect(find.text('contract.docx'), findsOneWidget);
    expect(find.textContaining('Converted to PDF'), findsOneWidget);
    expect(find.text('Upload another document'), findsOneWidget);
    // v6: the purpose is optional, so Continue is ready with it empty.
    expect(continueButton(tester).onPressed, isNotNull);

    expect(
      find.byKey(
        const Key('add-documents-purpose-field-0'),
        skipOffstage: false,
      ),
      findsOneWidget,
    );
    await addPurpose(tester, 0, 'Sale of land');
    expect(continueButton(tester).onPressed, isNotNull);
  });

  testWidgets(
    'the sheet hugs its cards, grows with them, caps at 75%',
    (WidgetTester tester) async {
      await pumpShell(tester);
      await openDocumentsStep(tester);

      await addDocument(tester, 'one.pdf', purpose: 'a');
      expect(sheetHeight(tester), lessThan(844 * 0.63));

      await addDocument(tester, 'two.pdf', purpose: 'b');
      final double two = sheetHeight(tester);
      await addDocument(tester, 'three.pdf', purpose: 'c');
      final double three = sheetHeight(tester);
      expect(three, greaterThanOrEqualTo(two));

      for (int i = 4; i <= 7; i++) {
        await addDocument(tester, 'doc\$i.pdf', purpose: 'p');
      }
      expect(sheetHeight(tester), lessThanOrEqualTo(844 * 0.75 + 1));
    },
  );

  testWidgets('the trash button removes its document', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    await addDocument(tester, 'one.pdf', purpose: 'a');
    await tester.tap(find.byKey(const Key('add-documents-remove-0')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('add-documents-heading')), findsOneWidget);
  });

  testWidgets('Continue goes on to Document details after the appointment', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await openDocumentsStep(tester);
    await addDocument(tester, 'one.pdf', purpose: 'a');
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    await pickPreferredAppointment(tester);

    // VD-29: the session mode was chosen before documents, so details follow.
    expect(location(router), '/documents');
    expect(find.byKey(const Key('document-details-back')), findsOneWidget);
    expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
    expect(find.byKey(const Key('add-documents-sheet')), findsNothing);
  });

  testWidgets(
    'X on the documents step slides the sheet up, then lands on Home',
    (WidgetTester tester) async {
      final GoRouter router = await pumpShell(tester);
      await openDocumentsStep(tester);
      await tester.tap(find.byKey(const Key('add-documents-close')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 140));
      expect(
        tester
            .widget<SlideTransition>(
              find.byKey(const Key('service-select-slide')),
            )
            .position
            .value
            .dy,
        lessThan(0),
      );
      await tester.pumpAndSettle();
      expect(location(router), AppRoutes.home);
      expect(container.read(serviceSelectSheetVisibilityProvider), isFalse);
    },
  );


  testWidgets('the documents step paints an opaque white background behind the '
      'top sheet', (WidgetTester tester) async {
    await pumpShell(tester);
    await openDocumentsStep(tester);
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
    final Finder bg = find.byKey(const Key('service-flow-background'));
    expect(bg, findsOneWidget);
    final ColoredBox box = tester.widget<ColoredBox>(bg);
    expect(box.color, AppPalette.white);
    expect(box.color.a, 1.0);
    // It covers the whole screen, including the area below the top sheet.
    final Size screen = tester.view.physicalSize / tester.view.devicePixelRatio;
    expect(tester.getRect(bg), Offset.zero & screen);
    final Rect sheet = tester.getRect(
      find.byKey(const Key('add-documents-sheet')),
    );
    expect(sheet.bottom, lessThan(screen.height));
  });
}
