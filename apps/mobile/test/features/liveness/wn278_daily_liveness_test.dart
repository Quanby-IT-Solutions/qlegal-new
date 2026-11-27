import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/liveness/data/daily_liveness_prompt_store.dart';
import 'package:mobile/features/liveness/data/hosted_check_opener.dart';
import 'package:mobile/features/liveness/data/pending_daily_liveness_store.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/liveness/presentation/widgets/daily_liveness_tile.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// `WN-278` — the once-per-day liveness check, which mobile did not have.
///
/// **The platform has required it all along and nothing on a phone could satisfy it.**
/// `UserProfileSchema` carries `dailyLivenessRequired`, `dailyLivenessComplete` and
/// `dailyLivenessValidForDate`; mobile read none of the three. `lobbyCheck` refuses an
/// authenticated ENP or client without a pass in `daily_liveness_validations` for today's
/// Asia/Manila date, naming "your Profile" as the remedy — and there was no such thing in
/// this app. The lobby's own check wrote the appointment-scoped table instead, so a user
/// took a selfie, watched the row turn green, and was refused anyway.
///
/// Web has had all three surfaces since: `DailyLivenessCard` on the profile,
/// `DailyLivenessNotice` in the site chrome, `DailyLivenessSessionGate` in the lobby.
/// These assertions cover the mobile equivalents over a fake network.
///
/// **`runAsync` around the controller calls, not `await` alone.** `testWidgets` runs the
/// body under `FakeAsync`, whose clock only moves when the tester pumps — so awaiting a
/// real HTTP round trip straight from the test body parks forever on a timer that never
/// fires. The widget cases get away with a bare `pumpAndSettle` because the pumping *is*
/// what advances the work; a notifier method called directly does not.
class _Routes implements HttpClientAdapter {
  _Routes({this.verified = false, this.completeFails = false});

  final bool verified;

  /// The provider has not finished, so `complete` answers with an error rather than a
  /// verdict — what a user who glances back at the app mid-check actually produces.
  final bool completeFails;

  final List<String> called = <String>[];
  final List<Object?> completed = <Object?>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    called.add(options.path);
    if (options.path.endsWith('/sessions/liveness/daily/complete')) {
      completed.add(options.data);
      if (completeFails) {
        return ResponseBody.fromString(
          '{"message":"Transaction is still in progress"}',
          409,
          headers: <String, List<String>>{
            Headers.contentTypeHeader: <String>[Headers.jsonContentType],
          },
        );
      }
    }
    final String body = switch (options.path) {
      final String p when p.endsWith('/sessions/liveness/daily/status') =>
        '{"isVerified":$verified,"verifiedAt":null,"transactionId":null}',
      final String p when p.endsWith('/sessions/liveness/daily/start') =>
        '{"redirectUrl":"https://provider.example/check","transactionId":"tx-1",'
            '"workflowId":"workflow_liveness"}',
      final String p when p.endsWith('/sessions/liveness/daily/complete') =>
        '{"transactionId":"tx-1","status":"VERIFIED","decision":{"isLive":true,'
            '"actionPassed":true,"isApproved":true,"message":"","qualityIssues":[],'
            '"liveFaceValue":"yes","summaryAction":"pass"}}',
      _ => '{}',
    };
    return ResponseBody.fromString(
      body,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

void main() {
  late SharedPreferences prefs;

  final List<Uri> opened = <Uri>[];
  Future<bool> openHostedCheck(
    Uri uri, {
    LaunchMode mode = LaunchMode.platformDefault,
  }) async {
    opened.add(uri);
    return true;
  }

  const UserProfile owing = UserProfile(
    id: 'u1',
    name: 'Maria Santos',
    email: 'maria@example.ph',
    identityStatus: IdentityStatus.verified,
    dailyLivenessRequired: true,
    dailyLivenessComplete: false,
  );

  setUp(() async {
    opened.clear();
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  /// The Settings card, which drives the same controller the prompt and the lobby use.
  Widget card(_Routes routes, {UserProfile? profile = owing}) {
    final Dio dio = Dio()..httpClientAdapter = routes;
    return ProviderScope(
      overrides: [
        dioProvider.overrideWithValue(dio),
        sharedPreferencesProvider.overrideWithValue(prefs),
        hostedCheckOpenerProvider.overrideWithValue(openHostedCheck),
        currentProfileProvider.overrideWith((Ref ref) async => profile),
      ],
      child: MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: const Scaffold(body: DailyLivenessTile()),
      ),
    );
  }

  group('WN278-T01 — the profile fields are read', () {
    test('all three arrive off `/profile/me`', () {
      final UserProfile? parsed = UserProfile.fromJson(<String, Object?>{
        'id': 'u1',
        'name': 'Maria Santos',
        'email': 'maria@example.ph',
        'identityStatus': 'verified',
        'dailyLivenessRequired': true,
        'dailyLivenessComplete': false,
        'dailyLivenessValidForDate': '2026-10-01',
      });

      expect(parsed?.dailyLivenessRequired, isTrue);
      expect(parsed?.dailyLivenessComplete, isFalse);
      expect(parsed?.dailyLivenessValidForDate, '2026-10-01');
      expect(parsed?.isDailyLivenessOutstanding, isTrue);
    });

    test('absent fields mean "not required", never "required and unmet"', () {
      // An older server, or a body that failed to carry them. Prompting for a check the
      // platform is not asking for is its own defect, and the `lobbyCheck` refusal is
      // what proves the rule applies.
      final UserProfile? parsed = UserProfile.fromJson(<String, Object?>{
        'id': 'u1',
        'name': 'Maria Santos',
        'email': 'maria@example.ph',
      });

      expect(parsed?.dailyLivenessRequired, isFalse);
      expect(parsed?.dailyLivenessComplete, isTrue);
      expect(parsed?.isDailyLivenessOutstanding, isFalse);
    });

    test('required alone is not outstanding once today is satisfied', () {
      const UserProfile done = UserProfile(
        id: 'u1',
        name: 'Maria Santos',
        email: 'maria@example.ph',
        dailyLivenessRequired: true,
        dailyLivenessValidForDate: '2026-10-01',
      );
      expect(done.isDailyLivenessOutstanding, isFalse);
    });
  });

  group('WN278-T02 — the card asks, and offers the check', () {
    testWidgets('the daily endpoint is called, not the per-appointment one', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes();
      await tester.pumpWidget(card(routes));
      await tester.pumpAndSettle();

      expect(
        routes.called.any(
          (String p) => p.endsWith('/sessions/liveness/daily/status'),
        ),
        isTrue,
      );
    });

    testWidgets('an account the rule does not touch sees nothing', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes();
      await tester.pumpWidget(
        card(
          routes,
          profile: const UserProfile(
            id: 'u2',
            name: 'Visitor',
            email: 'v@example.ph',
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('daily-liveness-start')), findsNothing);
      expect(
        routes.called.any((String p) => p.contains('/liveness/')),
        isFalse,
        reason: 'nothing is asked of a server about a rule that does not apply',
      );
    });

    testWidgets('a passed check offers no busywork', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(card(_Routes(verified: true)));
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('daily-liveness-start')),
        findsNothing,
        reason: 'a check already passed is not a task to hand back to the user',
      );
    });

    testWidgets("the live status outranks a stale profile's `complete`", (
      WidgetTester tester,
    ) async {
      // The divergence from web, and the reason for it: `currentProfileProvider` is
      // `keepAlive` with the session as its only reactive input, so a profile fetched
      // yesterday evening still says "complete" after midnight in Manila. Trusting it
      // would hide the check on exactly the morning it is owed.
      await tester.pumpWidget(
        card(
          _Routes(),
          profile: const UserProfile(
            id: 'u1',
            name: 'Maria Santos',
            email: 'maria@example.ph',
            identityStatus: IdentityStatus.verified,
            dailyLivenessRequired: true,
            dailyLivenessValidForDate: '2026-09-30',
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('daily-liveness-start')), findsOneWidget);
    });
  });

  group('WN278-T03 — an attempt outlives the browser', () {
    testWidgets('starting the check records it where a restart can find it', (
      WidgetTester tester,
    ) async {
      // The hosted check runs in a browser over a backgrounded app that Android is free to
      // kill, and only `complete` promotes the server's pending row to a pass. Held in
      // memory, the id dies with the process — and the user's successful selfie with it.
      await tester.pumpWidget(card(_Routes()));
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('daily-liveness-start')));
      await tester.pumpAndSettle();

      expect(opened, hasLength(1), reason: 'the provider must actually open');
      expect(PrefsPendingDailyLivenessStore(prefs).read(), 'tx-1');
    });

    testWidgets('a settled attempt is cleared, so it is not completed twice', (
      WidgetTester tester,
    ) async {
      await PrefsPendingDailyLivenessStore(prefs).write('tx-1');
      final _Routes routes = _Routes();
      await tester.pumpWidget(card(routes));
      await tester.pumpAndSettle();

      final ProviderContainer container = ProviderScope.containerOf(
        tester.element(find.byType(DailyLivenessTile)),
      );
      await tester.runAsync(
        () => container.read(dailyLivenessControllerProvider.notifier).finish(),
      );
      await tester.pumpAndSettle();

      expect(routes.completed, hasLength(1));
      expect(routes.completed.single, containsPair('transactionId', 'tx-1'));
      expect(PrefsPendingDailyLivenessStore(prefs).read(), isNull);
    });

    testWidgets('an attempt still in flight is kept, not thrown away', (
      WidgetTester tester,
    ) async {
      // A user who glances back at the app mid-check must not discard their own result:
      // the provider is still working, and the real return moments later needs the id.
      await PrefsPendingDailyLivenessStore(prefs).write('tx-1');
      await tester.pumpWidget(card(_Routes(completeFails: true)));
      await tester.pumpAndSettle();

      final ProviderContainer container = ProviderScope.containerOf(
        tester.element(find.byType(DailyLivenessTile)),
      );
      await tester.runAsync(
        () => container.read(dailyLivenessControllerProvider.notifier).finish(),
      );
      await tester.pumpAndSettle();

      expect(
        PrefsPendingDailyLivenessStore(prefs).read(),
        'tx-1',
        reason: 'the provider is still working; the attempt is not over',
      );
    });
  });

  group('WN278-T04 — the prompt asks once, and says so', () {
    test('"remind me later" holds for 24 hours, then lets go', () async {
      final PrefsDailyLivenessPromptStore store = PrefsDailyLivenessPromptStore(
        prefs,
      );
      // The real clock, because isSnoozed reads it: a fixed date expired at 09:00 on
      // 2026-10-02 and the test has failed for everyone since.
      final DateTime now = DateTime.now();

      expect(store.isSnoozed('u1'), isFalse);
      await store.snooze('u1', now: now);
      expect(store.isSnoozed('u1'), isTrue);

      // Written as "23 hours ago", so the stored deadline is an hour out.
      await store.snooze(
        'u1',
        now: DateTime.now().subtract(const Duration(hours: 23)),
      );
      expect(store.isSnoozed('u1'), isTrue);

      await store.snooze(
        'u1',
        now: DateTime.now().subtract(const Duration(hours: 25)),
      );
      expect(
        store.isSnoozed('u1'),
        isFalse,
        reason: 'a dismissal is for a day, not for good',
      );
    });

    test('the dismissal belongs to one account', () async {
      // A shared phone must not carry one user's dismissal into the next user's session.
      final PrefsDailyLivenessPromptStore store = PrefsDailyLivenessPromptStore(
        prefs,
      );
      await store.snooze('u1', now: DateTime.now());

      expect(store.isSnoozed('u1'), isTrue);
      expect(store.isSnoozed('u2'), isFalse);
    });

    testWidgets('a pass forgets the dismissal, so tomorrow starts clean', (
      WidgetTester tester,
    ) async {
      // The deliberate divergence from web, which *writes* a 24-hour snooze at the moment
      // the pass is granted — so a user who signs in less than a day later meets a new
      // day's requirement with the prompt already suppressed by yesterday's dismissal.
      final PrefsDailyLivenessPromptStore store = PrefsDailyLivenessPromptStore(
        prefs,
      );
      await store.snooze('u1', now: DateTime.now());
      expect(store.isSnoozed('u1'), isTrue);

      await tester.pumpWidget(card(_Routes(verified: true)));
      await tester.pumpAndSettle();

      expect(store.isSnoozed('u1'), isFalse);
    });
  });
}
