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

/// VD-29 step 4 — Document details after the session mode step.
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

  Future<void> openDetails(WidgetTester tester, int docs) async {
    await openDocumentsStep(tester);
    for (int n = 0; n < docs; n++) {
      await addDocument(tester, 'Doc ' + String.fromCharCode(65 + n) + '.pdf');
    }
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    await pickPreferredAppointment(tester);
  }

  String countText(WidgetTester tester) => tester
      .widget<Text>(find.byKey(const Key('document-details-count')))
      .data!;

  String primaryLabel(WidgetTester tester) => tester
      .widget<Text>(
        find.descendant(
          of: find.byKey(const Key('document-details-primary')),
          matching: find.byType(Text),
        ),
      )
      .data!;

  Future<RequestDraft> draftOf() =>
      container.read(requestDraftControllerProvider.future);

  testWidgets('the page shows the signer stepper and no removed fields', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDetails(tester, 2);
    expect(find.text('Document details'), findsOneWidget);
    expect(find.text('Number of signers'), findsOneWidget);
    expect(
      find.text('Count yourself and everyone else who signs this document.'),
      findsOneWidget,
    );
    expect(countText(tester), '1');
    expect(find.text('Document 1 of 2'), findsOneWidget);
    expect(find.textContaining('How will you meet'), findsNothing);
    expect(find.textContaining('Preferred notarization'), findsNothing);
    expect(find.textContaining('Session duration'), findsNothing);
    expect(primaryLabel(tester), 'Next document');
    // VD-29 job C: the bottom nav is hidden on Document details.
    expect(navHidden(tester), isTrue);
  });

  testWidgets(
    '"I am not a signer" shows only at 2+ signers and clears below 2',
    (WidgetTester tester) async {
      await pumpShell(tester);
      await openDetails(tester, 1);
      final Finder card = find.byKey(const Key('document-details-not-signer'));
      expect(card, findsNothing);
      await tester.tap(find.byKey(const Key('document-details-plus')));
      await tester.pumpAndSettle();
      expect(countText(tester), '2');
      expect(card, findsOneWidget);
      expect(find.text("I'm not a signer of this document"), findsOneWidget);
      await tester.tap(card);
      await tester.pumpAndSettle();
      expect((await draftOf()).documents.single.requesterNotSigner, isTrue);
      await tester.tap(find.byKey(const Key('document-details-minus')));
      await tester.pumpAndSettle();
      expect(countText(tester), '1');
      expect(card, findsNothing);
      expect((await draftOf()).documents.single.requesterNotSigner, isFalse);
      // Back up to 2: the tick stays cleared.
      await tester.tap(find.byKey(const Key('document-details-plus')));
      await tester.pumpAndSettle();
      expect(tester.widget<Checkbox>(find.byType(Checkbox)).value, isFalse);
    },
  );

  testWidgets('the radio picks which document the page edits', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDetails(tester, 3);
    await tester.tap(find.byKey(const Key('document-details-plus')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('document-details-plus')));
    await tester.pumpAndSettle();
    expect(countText(tester), '3');

    await tester.tap(find.byKey(const Key('document-details-collapsed-row')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('document-details-scrim')), findsOneWidget);
    expect(find.text('Documents'), findsOneWidget);
    expect(find.text('0 of 3 set'), findsOneWidget);
    expect(find.text('Not set yet'), findsNWidgets(3));

    await tester.tap(find.byKey(const Key('document-details-radio-1')));
    await tester.pumpAndSettle();
    // The second document still has the default of 1 signer.
    expect(countText(tester), '1');
    final RequestDraft draft = await draftOf();
    expect(draft.documents[0].effectiveSignerCount, 3);
    expect(draft.documents[1].effectiveSignerCount, 1);

    await tester.tap(find.byKey(const Key('document-details-scrim')));
    await tester.pumpAndSettle();
    expect(find.text('Doc B.pdf'), findsOneWidget);
  });

  testWidgets('1 document: the primary says "Send request" from the start', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDetails(tester, 1);
    expect(find.text('Document 1 of 1'), findsOneWidget);
    expect(primaryLabel(tester), 'Send request');
    expect(find.text('Next document'), findsNothing);
  });

  testWidgets(
    '2+ documents: "Next document" until only the current one is left',
    (WidgetTester tester) async {
      await pumpShell(tester);
      await openDetails(tester, 3);
      expect(primaryLabel(tester), 'Next document');
      await tester.tap(find.byKey(const Key('document-details-primary')));
      await tester.pumpAndSettle();
      RequestDraft draft = await draftOf();
      expect(draft.documents[0].detailsSet, isTrue);
      expect(draft.documents[1].detailsSet, isFalse);
      expect(find.text('Document 2 of 3'), findsOneWidget);
      expect(primaryLabel(tester), 'Next document');

      await tester.tap(find.byKey(const Key('document-details-primary')));
      await tester.pumpAndSettle();
      draft = await draftOf();
      expect(draft.documents[1].detailsSet, isTrue);
      expect(find.text('Document 3 of 3'), findsOneWidget);
      // The last unset document is the one on screen: this press sends.
      expect(primaryLabel(tester), 'Send request');

      await tester.tap(find.byKey(const Key('document-details-collapsed-row')));
      await tester.pumpAndSettle();
      expect(find.text('2 of 3 set'), findsOneWidget);
    },
  );

  testWidgets(
    '2 documents: the second one shows "Send request" once the first is set',
    (WidgetTester tester) async {
      await pumpShell(tester);
      await openDetails(tester, 2);
      expect(primaryLabel(tester), 'Next document');
      await tester.tap(find.byKey(const Key('document-details-primary')));
      await tester.pumpAndSettle();
      expect(find.text('Document 2 of 2'), findsOneWidget);
      expect(primaryLabel(tester), 'Send request');
    },
  );

  testWidgets('delete asks first, and deleting the last goes to documents', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await openDetails(tester, 2);
    await tester.tap(find.byKey(const Key('document-details-collapsed-row')));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('document-details-delete-0')));
    await tester.pumpAndSettle();
    expect(
      find.byKey(const Key('document-details-delete-dialog')),
      findsOneWidget,
    );
    await tester.tap(find.byKey(const Key('document-details-delete-cancel')));
    await tester.pumpAndSettle();
    expect((await draftOf()).documents.length, 2);

    await tester.tap(find.byKey(const Key('document-details-delete-0')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('document-details-delete-confirm')));
    await tester.pumpAndSettle();
    RequestDraft draft = await draftOf();
    expect(draft.documents.single.title, 'Doc B.pdf');
    expect(find.byKey(const Key('document-details-row-0')), findsOneWidget);
    expect(find.byKey(const Key('document-details-row-1')), findsNothing);
    expect(find.text('Doc B.pdf'), findsWidgets);

    await tester.tap(find.byKey(const Key('document-details-delete-0')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('document-details-delete-confirm')));
    await tester.pumpAndSettle();
    draft = await draftOf();
    expect(draft.documents, isEmpty);
    expect(find.text('Document details'), findsNothing);
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
  });

  test('per-document signers survive the saved draft', () {
    const RequestDocument d = RequestDocument(
      fileObjectIds: <String>['f1'],
      title: 'a.pdf',
    );
    final RequestDocument changed = d.withSigners(
      signerCount: 3,
      requesterNotSigner: true,
      detailsSet: true,
    );
    final RequestDocument? back = RequestDocument.fromJson(changed.toJson());
    expect(back, changed);
    expect(back!.effectiveSignerCount, 3);
    expect(back.requesterNotSigner, isTrue);
    expect(changed.withSigners(signerCount: 1).requesterNotSigner, isFalse);
  });

  testWidgets('VD-29: the sticky button sits at the bottom, safe-area inset '
      'only, and can be tapped there', (WidgetTester tester) async {
    await pumpShell(tester);
    tester.view.padding = const FakeViewPadding(bottom: 34);
    tester.view.viewPadding = const FakeViewPadding(bottom: 34);
    await openDetails(tester, 1);
    final Finder primary = find.byKey(const Key('document-details-primary'));
    final Rect button = tester.getRect(primary);
    expect(844 - button.bottom, closeTo(34, 0.5));
    await tester.tap(primary);
    await tester.pumpAndSettle();
    final RequestDraft draft = await container.read(
      requestDraftControllerProvider.future,
    );
    expect(draft.documents.single.detailsSet, isTrue);
  });

  testWidgets(
    'redesign: header, stepper, non-signer card with info, selector row',
    (WidgetTester tester) async {
      await pumpShell(tester);
      await openDetails(tester, 2);

      // Top bar and header.
      expect(find.text('Document details'), findsOneWidget);
      expect(find.byKey(const Key('document-details-back')), findsOneWidget);
      expect(find.byKey(const Key('document-details-close')), findsOneWidget);
      expect(
        find.byKey(const Key('document-details-illustration')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('document-details-backdrop')),
        findsOneWidget,
      );
      expect(find.text('Number of signers'), findsOneWidget);

      // Stepper + and -.
      expect(find.byKey(const Key('document-details-stepper')), findsOneWidget);
      expect(countText(tester), '1');
      await tester.tap(find.byKey(const Key('document-details-plus')));
      await tester.pumpAndSettle();
      expect(countText(tester), '2');
      await tester.tap(find.byKey(const Key('document-details-minus')));
      await tester.pumpAndSettle();
      expect(countText(tester), '1');
      await tester.tap(find.byKey(const Key('document-details-plus')));
      await tester.pumpAndSettle();

      // Non-signer toggle and its info sheet.
      final Finder card = find.byKey(const Key('document-details-not-signer'));
      expect(card, findsOneWidget);
      expect(find.text("I'm not a signer of this document"), findsOneWidget);
      expect(
        find.text('Select this if you are not one of the signers.'),
        findsOneWidget,
      );
      expect(tester.widget<Checkbox>(find.byType(Checkbox)).value, isFalse);
      await tester.tap(card);
      await tester.pumpAndSettle();
      expect(tester.widget<Checkbox>(find.byType(Checkbox)).value, isTrue);
      await tester.tap(
        find.byKey(const Key('document-details-not-signer-info')),
      );
      await tester.pumpAndSettle();
      final Finder info = find.byKey(
        const Key('document-details-not-signer-info-sheet'),
      );
      expect(info, findsOneWidget);
      // The info tap did not toggle the checkbox.
      expect((await draftOf()).documents[0].requesterNotSigner, isTrue);
      await tester.tapAt(const Offset(10, 10));
      await tester.pumpAndSettle();
      expect(info, findsNothing);

      // Selector row and CTA label: "Next document", then the final "Send request".
      final Finder row = find.byKey(
        const Key('document-details-collapsed-row'),
      );
      expect(
        find.descendant(of: row, matching: find.text('Doc A.pdf')),
        findsOneWidget,
      );
      expect(
        find.descendant(of: row, matching: find.text('Document 1 of 2')),
        findsOneWidget,
      );
      expect(primaryLabel(tester), 'Next document');
      expect(
        find.descendant(
          of: find.byKey(const Key('document-details-primary')),
          matching: find.byIcon(Icons.chevron_right),
        ),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const Key('document-details-primary')));
      await tester.pumpAndSettle();
      expect(
        find.descendant(of: row, matching: find.text('Document 2 of 2')),
        findsOneWidget,
      );
      expect(primaryLabel(tester), 'Send request');

      // The chevron row opens the document list.
      await tester.tap(row);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('document-details-scrim')), findsOneWidget);
      expect(find.byKey(const Key('document-details-row-1')), findsOneWidget);
    },
  );
}
