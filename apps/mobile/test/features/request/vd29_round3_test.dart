import 'dart:async';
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
import 'package:mobile/core/support/support_scope.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/presentation/screens/request_detail_screen.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// VD-29 round 3 — shorter step 1 cards, the documents back button, no floating
/// Get help on the request detail page, live approval and quote, pull-to-refresh
/// and polling that stops.
final DateTime _now = DateTime.utc(2026, 12, 15, 2, 15);

Map<String, Object?> _request({
  String status = 'open',
  String? enpName,
  String? enpId,
  int files = 2,
}) {
  final DateTime created = _now.subtract(const Duration(hours: 2));
  return <String, Object?>{
    'id': 'req-1',
    'title': 'Deed of Sale',
    'status': status,
    'createdAt': created.toIso8601String(),
    'offersOpenUntil': status == 'open'
        ? created.add(const Duration(hours: 24)).toIso8601String()
        : null,
    'enpName': enpName,
    'enpId': enpId,
    'files': <Object?>[
      for (int i = 0; i < files; i++)
        <String, Object?>{
          'fileObjectId': 'file-$i',
          'displayName': 'Document $i',
          'mimeType': 'application/pdf',
          'sizeBytes': 1258291,
        },
    ],
  };
}

class _Adapter implements HttpClientAdapter {
  _Adapter(this.body);
  Map<String, Object?> body;
  final List<String> calls = <String>[];

  int get detailGets =>
      calls.where((String c) => c == 'GET detail').length;

  @override
  void close({bool force = false}) {}

  ResponseBody _json(Map<String, Object?> b) => ResponseBody.fromString(
    jsonEncode(b),
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (options.path.contains('/public-profile/')) {
      calls.add('${options.method} profile');
      return _json(<String, Object?>{
        'id': 'enp-7',
        'displayName': 'Atty. Maria Santos',
        'kind': 'enp',
        'photoUrl': null,
        'city': 'Makati City',
        'bionote': null,
        'offers': <String, Object?>{'notarization': true, 'consultation': true},
        'commission': <String, Object?>{'validUntil': '2027-12-31T00:00:00.000Z'},
        'isOnline': true,
      });
    }
    if (options.path.contains('/files/')) {
      calls.add('${options.method} file');
      return ResponseBody.fromBytes(<int>[1, 2, 3, 4], 200);
    }
    if (options.path.endsWith('/document-review-requests/req-1')) {
      calls.add('${options.method} detail');
      return _json(body);
    }
    calls.add('${options.method} ${options.path}');
    return _json(<String, Object?>{});
  }
}

void main() {
  Future<_Adapter> pumpDetail(
    WidgetTester tester,
    Map<String, Object?> body, {
    Stream<int>? events,
    bool support = false,
    Size size = const Size(390, 844),
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final _Adapter adapter = _Adapter(body);
    final Dio dio = Dio()..httpClientAdapter = adapter;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(dio),
          requestDetailClockProvider.overrideWithValue(() => _now),
          enpAppointmentEventsProvider.overrideWith(
            (Ref ref) => events ?? const Stream<int>.empty(),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: support
              ? (BuildContext context, Widget? child) =>
                    SupportScope(child: child ?? const SizedBox.shrink())
              : null,
          home: const RequestDetailScreen(requestId: 'req-1'),
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 100));
    return adapter;
  }

  Future<void> leavePage(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  }

  testWidgets('no floating Get help on the detail page, and the action bar sits '
      'at the bottom safe area', (WidgetTester tester) async {
    await pumpDetail(tester, _request(), support: true);
    expect(find.byKey(const Key('request-detail-page')), findsOneWidget);
    expect(find.bySemanticsLabel('Get help'), findsNothing);
    expect(find.text('Get help'), findsNothing);
    final double screenBottom = tester.getSize(find.byType(MaterialApp)).height;
    final double cancelBottom = tester
        .getRect(find.byKey(const Key('request-detail-cancel')))
        .bottom;
    // Only the bar's own 12 dp padding below the button (no help gutter).
    expect(screenBottom - cancelBottom, lessThanOrEqualTo(12.5));
    await leavePage(tester);
  });

  testWidgets('a socket event switches waiting to approved live, with the ENP '
      'details', (WidgetTester tester) async {
    final StreamController<int> events = StreamController<int>.broadcast();
    addTearDown(events.close);
    final _Adapter adapter = await pumpDetail(
      tester,
      _request(),
      events: events.stream,
    );
    expect(find.byKey(const Key('request-detail-timer-card')), findsOneWidget);
    expect(find.text('Approved by notary'), findsNothing);

    adapter.body = _request(
      status: 'pending',
      enpName: 'Maria Santos',
      enpId: 'enp-7',
    );
    events.add(1);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.byKey(const Key('request-detail-timer-card')), findsNothing);
    expect(find.text('Approved by notary'), findsOneWidget);
    // VD-29 approved v2: no document name, the notary's name on the notary card.
    expect(find.byKey(const Key('request-detail-title')), findsNothing);
    expect(find.text('Deed of Sale'), findsNothing);
    expect(find.text('Atty. Maria Santos'), findsOneWidget);
    expect(find.byKey(const Key('request-detail-enp')), findsOneWidget);
    expect(find.byKey(const Key('request-detail-enp-avatar')), findsOneWidget);
    expect(find.text('Makati City'), findsOneWidget);
    expect(find.textContaining('Commission valid until'), findsOneWidget);
    expect(adapter.calls, contains('GET profile'));
    // VD-29: the lock note is gone; the documents offer Replace after approval.
    expect(
      find.text("Documents can't be removed after approval."),
      findsNothing,
    );
    await leavePage(tester);
  });

  testWidgets('Review quote enables live when the quote arrives', (
    WidgetTester tester,
  ) async {
    final StreamController<int> events = StreamController<int>.broadcast();
    addTearDown(events.close);
    final _Adapter adapter = await pumpDetail(
      tester,
      _request(status: 'pending', enpName: 'Maria Santos', enpId: 'enp-7'),
      events: events.stream,
    );
    FilledButton quote() => tester.widget<FilledButton>(
      find.byKey(const Key('request-detail-review-quote')),
    );
    expect(quote().onPressed, isNull);

    adapter.body = _request(
      status: 'quote_sent',
      enpName: 'Maria Santos',
      enpId: 'enp-7',
    );
    events.add(1);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(quote().onPressed, isNotNull);
    expect(find.byKey(const Key('request-detail-quote-helper')), findsNothing);
    await leavePage(tester);
  });

  testWidgets('polling picks up the approval without an event, and stops when '
      'backgrounded and on dispose', (WidgetTester tester) async {
    final _Adapter adapter = await pumpDetail(tester, _request());
    final int first = adapter.detailGets;
    expect(first, 1);
    await tester.pump(const Duration(seconds: 10));
    await tester.pump(const Duration(milliseconds: 100));
    expect(adapter.detailGets, 2);

    adapter.body = _request(status: 'pending', enpName: 'Maria Santos');
    await tester.pump(const Duration(seconds: 10));
    await tester.pump(const Duration(milliseconds: 100));
    expect(adapter.detailGets, 3);
    expect(find.text('Approved by notary'), findsOneWidget);

    // Backgrounded: no polling.
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    final int paused = adapter.detailGets;
    await tester.pump(const Duration(seconds: 35));
    expect(adapter.detailGets, paused);

    // Resumed: catches up and polls again.
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump(const Duration(milliseconds: 100));
    expect(adapter.detailGets, paused + 1);
    await tester.pump(const Duration(seconds: 10));
    await tester.pump(const Duration(milliseconds: 100));
    expect(adapter.detailGets, paused + 2);

    // Disposed: nothing more.
    final int before = adapter.detailGets;
    await leavePage(tester);
    await tester.pump(const Duration(seconds: 35));
    expect(adapter.detailGets, before);
  });

  testWidgets('pull-to-refresh reloads the request', (
    WidgetTester tester,
  ) async {
    final _Adapter adapter = await pumpDetail(tester, _request());
    expect(adapter.detailGets, 1);
    adapter.body = _request(status: 'quote_sent', enpName: 'Maria Santos');
    await tester.fling(
      find.byKey(const Key('request-detail-status-card')),
      const Offset(0, 400),
      1000,
    );
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
    expect(adapter.detailGets, greaterThanOrEqualTo(2));
    final FilledButton quote = tester.widget<FilledButton>(
      find.byKey(const Key('request-detail-review-quote')),
    );
    expect(quote.onPressed, isNotNull);
    await leavePage(tester);
  });

  // ---- the + flow ----

  late ProviderContainer container;

  Future<GoRouter> pumpShell(
    WidgetTester tester, {
    Size size = const Size(390, 844),
  }) async {
    tester.view.physicalSize = size;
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
          builder: (BuildContext context, Widget? child) =>
              SupportScope(child: child ?? const SizedBox.shrink()),
          routerConfig: router,
        ),
      ),
    );
    await tester.pumpAndSettle();
    return router;
  }

  Future<void> openStep1(WidgetTester tester) async {
    await tester.tap(find.byKey(QClientNavBar.createKey));
    await tester.pumpAndSettle();
  }

  Future<void> openDocumentsStep(WidgetTester tester) async {
    await openStep1(tester);
    await tester.tap(find.byKey(const Key('service-select-card-notarization')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-card-remote')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-continue')));
    await tester.pumpAndSettle();
  }

  testWidgets('step 1 cards are short, centred, and names stay on one line on '
      'a narrow phone', (WidgetTester tester) async {
    await pumpShell(tester, size: const Size(320, 640));
    await openStep1(tester);
    for (final String name in <String>['notarization', 'consultation']) {
      final Finder card = find.byKey(Key('service-select-card-$name'));
      final Rect cardRect = tester.getRect(card);
      expect(cardRect.height, lessThanOrEqualTo(120));
      final Rect icon = tester.getRect(
        find.descendant(of: card, matching: find.byType(Icon)).first,
      );
      final Finder labelFinder = find.byKey(Key('service-select-label-$name'));
      final Rect label = tester.getRect(labelFinder);
      expect((icon.center.dx - cardRect.center.dx).abs(), lessThan(1.5));
      expect((label.center.dx - cardRect.center.dx).abs(), lessThan(1.5));
      final Text text = tester.widget<Text>(labelFinder);
      expect(text.maxLines, 1);
      final TextPainter painter = TextPainter(
        text: TextSpan(text: text.data, style: text.style),
        textDirection: TextDirection.ltr,
        maxLines: 1,
      )..layout();
      expect(painter.didExceedMaxLines, isFalse);
      expect(label.right, lessThanOrEqualTo(cardRect.right));
      expect(label.left, greaterThanOrEqualTo(cardRect.left));
    }
  });

  testWidgets('the documents back button returns to step 1 inside the flow; '
      'the X still exits', (WidgetTester tester) async {
    final GoRouter router = await pumpShell(tester);
    await openDocumentsStep(tester);
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
    expect(find.byKey(const Key('add-documents-back')), findsOneWidget);
    // Back is on the left, the X on the right, same size.
    final Rect back = tester.getRect(
      find.byKey(const Key('add-documents-back')),
    );
    final Rect close = tester.getRect(
      find.byKey(const Key('add-documents-close')),
    );
    expect(back.left, lessThan(close.left));
    expect(back.size, close.size);

    await tester.tap(find.byKey(const Key('add-documents-back')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('add-documents-sheet')), findsNothing);
    expect(find.byKey(const Key('service-select-sheet')), findsOneWidget);
    expect(container.read(serviceSelectSheetVisibilityProvider), isTrue);

    // System back from documents still goes to step 1.
    await tester.tap(find.byKey(const Key('service-select-card-notarization')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-card-remote')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-continue')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('add-documents-sheet')), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('service-select-sheet')), findsOneWidget);

    // The X on documents exits the flow.
    await tester.tap(find.byKey(const Key('service-select-card-notarization')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-card-remote')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-mode-continue')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('add-documents-close')));
    await tester.pumpAndSettle();
    expect(container.read(serviceSelectSheetVisibilityProvider), isFalse);
    expect(find.byKey(const Key('add-documents-sheet')), findsNothing);
    expect(router.routerDelegate.currentConfiguration.uri.path, AppRoutes.home);
  });
}
