
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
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
import 'package:mobile/features/documents/presentation/screens/request_detail_screen.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// VD-29 job C — the bottom nav stays hidden through the + flow, step 4's X and
/// system Back steps back, and the nav comes back on Home without moving.
class _Adapter implements HttpClientAdapter {
  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (options.path.contains('/files/')) {
      return ResponseBody.fromBytes(<int>[1, 2, 3, 4], 200);
    }
    final DateTime created = DateTime.now().toUtc();
    return ResponseBody.fromString(
      jsonEncode(<String, Object?>{
        'id': 'req-1',
        'title': 'Deed',
        'status': 'open',
        'createdAt': created.toIso8601String(),
        'offersOpenUntil': created
            .add(const Duration(hours: 24))
            .toIso8601String(),
        'files': <Object?>[
          <String, Object?>{
            'fileObjectId': 'file-0',
            'displayName': 'Document 0',
            'mimeType': 'application/pdf',
            'sizeBytes': 1000,
          },
        ],
      }),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _SubmittingClient extends UnavailableRequestClient {
  @override
  Future<SubmittedRequest> submit(RequestDraft draft) async =>
      const SubmittedRequest(id: 'req-1', status: 'open');
}

void main() {
  late ProviderContainer container;

  Future<GoRouter> pumpShell(WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final GoRouter router = GoRouter(
      initialLocation: AppRoutes.home,
      routes: <RouteBase>[
        ShellRoute(
          builder: (BuildContext context, GoRouterState state, Widget c) =>
              QAppShell(location: state.matchedLocation, child: c),
          routes: <RouteBase>[
            for (final NavDestination d in NavDestination.values)
              GoRoute(
                path: d.route,
                builder: (BuildContext context, GoRouterState state) => Scaffold(
                  body: Column(
                    children: <Widget>[
                      Text('tab ${d.route}'),
                      const Spacer(),
                      const Text('bottom marker', key: Key('bottom-marker')),
                    ],
                  ),
                ),
              ),
          ],
        ),
        GoRoute(
          path: AppRoutes.requestWizard,
          builder: (_, _) => const Scaffold(body: RequestWizardRoute()),
        ),
        GoRoute(
          path: AppRoutes.requestQuote,
          builder: (_, _) =>
              const Scaffold(body: Text('quote', key: Key('quote-page'))),
        ),
      ],
    );
    addTearDown(router.dispose);
    container = ProviderContainer(
      overrides: [
        draftSecureStorageProvider.overrideWithValue(InMemorySecureStore()),
        dioProvider.overrideWithValue(Dio()..httpClientAdapter = _Adapter()),
        requestClientProvider.overrideWithValue(_SubmittingClient()),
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

  bool navHidden(WidgetTester tester) {
    final Iterable<Visibility> vis = tester.widgetList<Visibility>(
      find.ancestor(
        of: find.byType(QClientNavBar, skipOffstage: false),
        matching: find.byType(Visibility, skipOffstage: false),
      ),
    );
    return vis.isNotEmpty && vis.every((Visibility v) => !v.visible);
  }

  Future<void> systemBack(WidgetTester tester) async {
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
  }

  Future<void> pickPreferredAppointment(WidgetTester tester) async {
    final DateTime manila = DateTime.now().toUtc().add(const Duration(hours: 8));
    final DateTime tomorrow = DateTime(manila.year, manila.month, manila.day + 1);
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

  Future<void> toStep1(WidgetTester tester) async {
    await tester.tap(find.byKey(QClientNavBar.createKey));
    await tester.pumpAndSettle();
  }

  Future<void> toStep2(WidgetTester tester) async {
    await toStep1(tester);
    await tester.tap(find.byKey(const Key('service-fan-notarize')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-card-remote')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-continue')));
    await tester.pumpAndSettle();
  }

  Future<void> addDocument(WidgetTester tester) async {
    final RequestDraft draft = await container.read(
      requestDraftControllerProvider.future,
    );
    await container
        .read(requestDraftControllerProvider.notifier)
        .record(
          draft.withDocument(
            RequestDocument(
              fileObjectIds: <String>['f-1'],
              title: 'Doc A',
              mimeType: 'application/pdf',
              sizeBytes: 1000,
            ),
          ),
        );
    await tester.pumpAndSettle();
  }

  Future<void> toStep3(WidgetTester tester) async {
    await toStep2(tester);
    await addDocument(tester);
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    await pickPreferredAppointment(tester);
  }

  void expectHomeWithNav(WidgetTester tester, GoRouter router) {
    expect(location(router), AppRoutes.home);
    expect(find.byKey(const Key('service-fan-scrim')), findsNothing);
    expect(navHidden(tester), isFalse);
  }

  testWidgets('the nav is hidden on every + flow step up to step 4', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    expect(navHidden(tester), isFalse);
    await toStep1(tester);
    // Mockup v3: the nav stays visible while the cards are open.
    expect(navHidden(tester), isFalse);
    // The mode sheet opens over step 1.
    await tester.tap(find.byKey(const Key('service-fan-notarize')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
    expect(navHidden(tester), isFalse);
    await tester.tap(find.byKey(const Key('session-mode-card-remote')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-continue')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
    expect(navHidden(tester), isTrue);
    await addDocument(tester);
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('preferred-appointment-sheet')), findsOneWidget);
    expect(navHidden(tester), isTrue);
    await pickPreferredAppointment(tester);
    expect(find.byKey(const Key('document-details-back')), findsOneWidget);
    expect(navHidden(tester), isTrue);
  });

  testWidgets("details X slides the flow up and lands on Home with the nav", (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await toStep3(tester);
    expect(find.byKey(const Key('document-details-close')), findsOneWidget);
    await tester.tap(find.byKey(const Key('document-details-close')));
    // A document is uploaded, so the X asks first; confirm "Remove & leave".
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('upload-leave-remove')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 140));
    final double mid = tester
        .widget<SlideTransition>(find.byKey(const Key('service-select-slide')))
        .position
        .value
        .dy;
    expect(mid, lessThan(0));
    await tester.pumpAndSettle();
    expectHomeWithNav(tester, router);
  });

  testWidgets('system Back on step 1 stays on step 1', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await toStep1(tester);
    await systemBack(tester);
    expect(find.byKey(const Key('service-fan-scrim')), findsOneWidget);
    expect(navHidden(tester), isFalse);
  });

  for (final (
        String name,
        Future<void> Function(WidgetTester) open,
        Key from,
        Key to,
      )
      in <(String, Future<void> Function(WidgetTester), Key, Key)>[
        (
          'step 2',
          toStep2,
          Key('add-documents-sheet'),
          Key('service-fan-scrim'),
        ),
        (
          'details',
          toStep3,
          Key('document-details-back'),
          Key('add-documents-sheet'),
        ),
      ]) {
    testWidgets('system Back on $name goes to the previous step', (
      WidgetTester tester,
    ) async {
      await pumpShell(tester);
      await open(tester);
      expect(find.byKey(from), findsOneWidget);
      await systemBack(tester);
      expect(find.byKey(from), findsNothing);
      expect(find.byKey(to), findsOneWidget);
      expect(navHidden(tester), name == 'step 2' ? isFalse : isTrue);
    });
  }

  for (final (
        String name,
        Future<void> Function(WidgetTester) open,
        Key stays,
        Offset outside,
      )
      in <(String, Future<void> Function(WidgetTester), Key, Offset)>[
        ('step 1', toStep1, Key('service-fan-scrim'), Offset(195, 120)),
        ('step 2', toStep2, Key('add-documents-sheet'), Offset(195, 2)),
        ('details', toStep3, Key('document-details-back'), Offset(195, 2)),
      ]) {
    testWidgets('tapping the background on $name', (
      WidgetTester tester,
    ) async {
      final GoRouter router = await pumpShell(tester);
      await open(tester);
      expect(find.byKey(stays), findsOneWidget);
      final String before = location(router);
      await tester.tapAt(outside);
      await tester.pumpAndSettle();
      expect(find.byKey(stays), name == 'step 1' ? findsNothing : findsOneWidget);
      expect(location(router), before);
      expect(navHidden(tester), name == 'step 1' ? isFalse : isTrue);
    });
  }

  testWidgets('tapping outside the appointment sheet only closes it', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await toStep2(tester);
    await addDocument(tester);
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('preferred-appointment-sheet')), findsOneWidget);
    await tester.tapAt(const Offset(195, 20));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('preferred-appointment-sheet')), findsNothing);
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
    expect(navHidden(tester), isTrue);
  });

  testWidgets('tapping the step 4 documents scrim only collapses the sheet', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await toStep3(tester);
    await tester.tap(find.byKey(const Key('document-details-collapsed-row')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('document-details-scrim')), findsOneWidget);
    await tester.tap(find.byKey(const Key('document-details-scrim')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('document-details-scrim')), findsNothing);
    expect(find.byKey(const Key('document-details-back')), findsOneWidget);
    expect(navHidden(tester), isTrue);
  });

  testWidgets('system Back closes the appointment sheet and stays on step 2', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester);
    await toStep2(tester);
    await addDocument(tester);
    await tester.tap(find.byKey(const Key('add-documents-continue')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('preferred-appointment-sheet')), findsOneWidget);
    await systemBack(tester);
    expect(find.byKey(const Key('preferred-appointment-sheet')), findsNothing);
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
    expect(navHidden(tester), isTrue);
  });

  testWidgets('the nav returns on Home in the same place after exiting', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    final Rect navBefore = tester.getRect(find.byType(QClientNavBar));
    final Rect markerBefore = tester.getRect(
      find.byKey(const Key('bottom-marker')),
    );
    await toStep3(tester);
    await tester.tap(find.byKey(const Key('document-details-close')));
    // A document is uploaded, so the X asks first; confirm "Remove & leave".
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('upload-leave-remove')));
    // Every frame of the exit: once the sheet is gone, the nav is already back
    // where it was, so nothing jumps.
    for (int i = 0; i < 30; i++) {
      await tester.pump(const Duration(milliseconds: 20));
      if (find.byKey(const Key('service-select-slide')).evaluate().isEmpty) {
        expect(navHidden(tester), isFalse);
        expect(tester.getRect(find.byType(QClientNavBar)), navBefore);
      }
    }
    await tester.pumpAndSettle();
    expectHomeWithNav(tester, router);
    expect(tester.getRect(find.byType(QClientNavBar)), navBefore);
    expect(tester.getRect(find.byKey(const Key('bottom-marker'))), markerBefore);
  });

  testWidgets('detail page and file page hide the nav; Back returns Home', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await pumpShell(tester);
    await toStep3(tester);
    // VD-29 fix: one press sends once every document is set.
    await tester.tap(find.byKey(const Key('document-details-primary')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('request-detail-page')), findsOneWidget);
    // On the root navigator, above the shell and its nav.
    expect(find.byType(QClientNavBar), findsNothing);

    await tester.tap(find.byKey(const Key('request-detail-view-0')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('request-file-page')), findsOneWidget);
    expect(find.byType(QClientNavBar), findsNothing);
    await systemBack(tester);
    expect(find.byKey(const Key('request-file-page')), findsNothing);
    expect(find.byKey(const Key('request-detail-page')), findsOneWidget);

    await systemBack(tester);
    expect(find.byKey(const Key('request-detail-page')), findsNothing);
    expectHomeWithNav(tester, router);
  });
}
