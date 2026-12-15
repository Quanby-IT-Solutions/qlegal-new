import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/liveness/data/daily_liveness_prompt_store.dart';
import 'package:mobile/features/liveness/data/hosted_check_opener.dart';
import 'package:mobile/features/liveness/data/pending_daily_liveness_store.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_gate.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// The gate is mounted in `MaterialApp.builder`, above the Navigator, exactly as
/// `app.dart` mounts it. Raising the prompt from its own context threw there, and left it
/// believing a prompt was up until the app restarted.
class _Server implements HttpClientAdapter {
  bool verified = false;
  bool startFails = false;

  /// What `complete` answers: `PENDING` is a 200 with no decision.
  String completion = 'PENDING';

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    int status = 200;
    String body = '{}';
    if (options.path.endsWith('/daily/status')) {
      body = '{"isVerified":$verified}';
    } else if (options.path.endsWith('/daily/start')) {
      if (startFails) status = 500;
      body =
          '{"redirectUrl":"https://provider.example/c","transactionId":"tx-1"}';
    } else if (options.path.endsWith('/daily/complete')) {
      if (completion == 'VERIFIED') verified = true;
      body = '{"transactionId":"tx-1","status":"$completion","decision":null}';
    }
    return ResponseBody.fromString(
      body,
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

void main() {
  late SharedPreferences prefs;
  late _Server server;
  late GoRouter router;

  const Key prompt = Key('daily-liveness-prompt');
  const Key start = Key('daily-liveness-prompt-start');

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
    server = _Server();
  });

  Future<void> pump(WidgetTester tester, {String at = '/'}) async {
    Widget page(BuildContext context, GoRouterState state) =>
        Scaffold(body: Text(state.uri.path));
    router = GoRouter(
      initialLocation: at,
      routes: <RouteBase>[
        GoRoute(path: '/', builder: page),
        GoRoute(path: '/documents', builder: page),
        GoRoute(path: AppRoutes.settings, builder: page),
      ],
    );
    addTearDown(router.dispose);
    Future<bool> open(
      Uri uri, {
      LaunchMode mode = LaunchMode.platformDefault,
    }) async => true;

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appRouterProvider.overrideWithValue(router),
          dioProvider.overrideWithValue(Dio()..httpClientAdapter = server),
          sharedPreferencesProvider.overrideWithValue(prefs),
          hostedCheckOpenerProvider.overrideWithValue(open),
          currentProfileProvider.overrideWith(
            (Ref ref) async => const UserProfile(
              id: 'u1',
              name: 'Maria Santos',
              email: 'maria@example.ph',
              dailyLivenessRequired: true,
              dailyLivenessComplete: false,
            ),
          ),
        ],
        child: MaterialApp.router(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          routerConfig: router,
          builder: (BuildContext context, Widget? child) =>
              DailyLivenessGate(child: child!),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> resume(WidgetTester tester) async {
    tester.binding
      ..handleAppLifecycleStateChanged(AppLifecycleState.paused)
      ..handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpAndSettle();
  }

  bool snoozed() => PrefsDailyLivenessPromptStore(prefs).isSnoozed('u1');

  testWidgets('the prompt is raised inside the Navigator', (
    WidgetTester tester,
  ) async {
    await pump(tester);

    expect(tester.takeException(), isNull);
    expect(find.byKey(prompt), findsOneWidget);
  });

  testWidgets('a passed check raises nothing', (WidgetTester tester) async {
    server.verified = true;
    await pump(tester);

    expect(find.byKey(prompt), findsNothing);
  });

  testWidgets('"later" closes it and holds it for the day', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await tester.tap(find.byKey(const Key('daily-liveness-prompt-later')));
    await tester.pumpAndSettle();
    router.go('/documents');
    await tester.pumpAndSettle();
    await resume(tester);

    expect(find.byKey(prompt), findsNothing);
    expect(snoozed(), isTrue);
  });

  testWidgets('a back gesture is "later"', (WidgetTester tester) async {
    await pump(tester);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    expect(find.byKey(prompt), findsNothing);
    expect(snoozed(), isTrue);
  });

  testWidgets('a tap outside is "later"', (WidgetTester tester) async {
    await pump(tester);
    await tester.tapAt(const Offset(5, 5));
    await tester.pumpAndSettle();

    expect(find.byKey(prompt), findsNothing);
    expect(snoozed(), isTrue);
  });

  testWidgets('held back on Settings, raised on leaving it', (
    WidgetTester tester,
  ) async {
    await pump(tester, at: AppRoutes.settings);
    expect(find.byKey(prompt), findsNothing);

    router.go('/');
    await tester.pumpAndSettle();

    expect(find.byKey(prompt), findsOneWidget);
  });

  testWidgets('a redirect that takes it down declines nothing', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    router.go('/documents');
    await tester.pumpAndSettle();

    expect(snoozed(), isFalse);
    expect(find.byKey(prompt), findsOneWidget);
  });

  testWidgets('"open settings" navigates there', (WidgetTester tester) async {
    await pump(tester);
    await tester.tap(find.byKey(const Key('daily-liveness-prompt-settings')));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text(AppRoutes.settings), findsOneWidget);
    expect(find.byKey(prompt), findsNothing);
  });

  testWidgets('a start that fails says so and can be retried', (
    WidgetTester tester,
  ) async {
    server.startFails = true;
    await pump(tester);
    await tester.tap(find.byKey(start));
    await tester.pumpAndSettle();

    expect(
      find.byKey(const Key('daily-liveness-prompt-error')),
      findsOneWidget,
    );

    server.startFails = false;
    await tester.tap(find.byKey(start));
    await tester.pumpAndSettle();

    expect(find.byKey(prompt), findsNothing);
    expect(PrefsPendingDailyLivenessStore(prefs).read(), 'tx-1');
  });

  testWidgets('back from an unfinished check, it asks again', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await tester.tap(find.byKey(start));
    await tester.pumpAndSettle();
    expect(find.byKey(prompt), findsNothing);
    expect(snoozed(), isFalse);

    await resume(tester);

    expect(find.byKey(prompt), findsOneWidget);
    expect(
      PrefsPendingDailyLivenessStore(prefs).read(),
      'tx-1',
      reason: 'PENDING is not an answer',
    );
  });

  testWidgets('back from a passed check, it says so and stays away', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await tester.tap(find.byKey(start));
    await tester.pumpAndSettle();
    server.completion = 'VERIFIED';

    await resume(tester);

    expect(find.byKey(prompt), findsNothing);
    expect(find.text("Today's check is complete."), findsOneWidget);
    expect(PrefsPendingDailyLivenessStore(prefs).read(), isNull);
  });

  testWidgets('back from a refused check, it shows why', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await tester.tap(find.byKey(start));
    await tester.pumpAndSettle();
    server.completion = 'REJECTED';

    await resume(tester);

    expect(find.byKey(prompt), findsOneWidget);
    expect(PrefsPendingDailyLivenessStore(prefs).read(), isNull);
  });

  testWidgets('a resume re-reads the check, so a new day asks', (
    WidgetTester tester,
  ) async {
    server.verified = true;
    await pump(tester);
    server.verified = false;

    await resume(tester);

    expect(find.byKey(prompt), findsOneWidget);
  });

  testWidgets('a pass recorded elsewhere closes it on resume', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    server.verified = true;

    await resume(tester);

    expect(find.byKey(prompt), findsNothing);
    expect(snoozed(), isFalse);
  });
}
