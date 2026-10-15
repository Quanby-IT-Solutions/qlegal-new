import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/app.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

/// Home is built behind Settings and is not what these tests are about.
///
/// **An empty answer rather than a refusal.** A 503 puts every provider behind it into
/// error, and Riverpod retries an errored provider on a timer — which outlives the widget
/// tree and fails the test on a pending timer rather than on anything navigational.
class _AnswersEmpty implements HttpClientAdapter {
  const _AnswersEmpty();
  @override
  void close({bool force = false}) {}
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    '{}',
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}

/// Back out of Settings returns to the screen Settings was opened from.
///
/// **Driven through the real router.** `page_transitions_test` counts `_leave` call sites
/// in the source, which is what catches a route wired with a bare `context.go` — but a
/// count cannot say where Back actually lands. These navigate the app the way the report
/// did: open Settings from the Help tab's avatar, press Back, and read the location.
void main() {
  const UserProfile profile = UserProfile(
    id: 'u-1',
    name: 'Maria Ibarra',
    email: 'maria@example.ph',
  );

  Future<GoRouter> signedInApp(WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(390, 1200));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final Dio dio = Dio()..httpClientAdapter = const _AnswersEmpty();

    final ProviderContainer container = ProviderContainer(
      overrides: <Override>[
        sharedPreferencesProvider.overrideWithValue(prefs),
        dioProvider.overrideWithValue(dio),
        connectivityMonitorProvider.overrideWithValue(
          ConnectivityMonitor(probe: const _AlwaysOnline()),
        ),
        // Signed in and past onboarding, so the redirect leaves the tabs alone.
        hasValidSessionProvider.overrideWithValue(true),
        hasCompletedOnboardingProvider.overrideWithValue(true),
        // The avatar is drawn from this, and is the control under test.
        currentProfileProvider.overrideWith((Ref ref) async => profile),
        // Nobody on chat: the Help screen draws without its chat card, which is
        // irrelevant here and keeps the roster off the network.
        supportPeersProvider.overrideWith((Ref ref) async => const <DmPeer>[]),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(container: container, child: const App()),
    );
    await tester.pumpAndSettle();
    return container.read(appRouterProvider);
  }

  /// `pumpAndSettle` is unusable here: Documents and Notifications hold a progress
  /// indicator while their first fetch is in flight, and a spinner never settles. Two
  /// pumps past the longest route transition is what "the navigation has happened" means.
  Future<void> settle(WidgetTester tester) async {
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    await tester.pump(const Duration(seconds: 1));
  }

  /// Which tab is in front.
  ///
  /// **Not the router's location** — an imperative `push` leaves `currentConfiguration.uri`
  /// reporting the branch underneath, so a pushed Settings reads as `/help`. The shell's
  /// own index is what the user sees, and it is the thing the report was about: Back from
  /// Settings put Home in front instead of the tab they started on.
  int frontTab(WidgetTester tester) =>
      tester.widget<QBranchSlider>(find.byType(QBranchSlider)).currentIndex;

  String location(GoRouter router) =>
      router.routerDelegate.currentConfiguration.uri.toString();

  /// The avatar inside the Help screen, not the identical one the documents list and the
  /// notification centre draw in their own kept-alive branches.
  Finder helpAvatar() => find.descendant(
    of: find.byType(HelpScreen),
    matching: find.text('MI'),
  );

  /// The branch order the shell declares: Home, Documents, Notifications, Help.
  const int homeTab = 0;
  const int documentsTab = 1;
  const int helpTab = 3;

  testWidgets(
    'Help → the avatar → Settings → Back comes back to Help, not Home',
    (WidgetTester tester) async {
      final GoRouter router = await signedInApp(tester);

      router.go(AppRoutes.help);
      await settle(tester);
      expect(location(router), AppRoutes.help);
      expect(frontTab(tester), helpTab);
      expect(find.byType(HelpScreen), findsOneWidget);

      await tester.tap(helpAvatar());
      await settle(tester);
      expect(find.byType(SettingsScreen), findsOneWidget);

      await tester.tap(find.text('Back'));
      await settle(tester);

      // The defect: `onBack: () => context.go(AppRoutes.home)` threw away the stack the
      // avatar had pushed onto, so Back landed on Home however Settings was reached.
      expect(find.byType(SettingsScreen), findsNothing);
      expect(
        frontTab(tester),
        helpTab,
        reason: 'Back must return to the tab the avatar was tapped on',
      );
      expect(location(router), AppRoutes.help);
    },
  );

  testWidgets('and the same from the Documents tab', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await signedInApp(tester);

    router.go(AppRoutes.documents);
    await settle(tester);
    expect(frontTab(tester), documentsTab);

    // Pushed, exactly as the documents list's own avatar pushes it.
    router.push(AppRoutes.settings);
    await settle(tester);
    expect(find.byType(SettingsScreen), findsOneWidget);

    await tester.tap(find.text('Back'));
    await settle(tester);
    expect(find.byType(SettingsScreen), findsNothing);
    expect(frontTab(tester), documentsTab);
    expect(location(router), AppRoutes.documents);
  });

  testWidgets(
    'Settings reached cold still has a way out — Back falls back to Home',
    (WidgetTester tester) async {
      final GoRouter router = await signedInApp(tester);

      // `go`, not `push`: a deep link or the daily-liveness gate arrives with nothing
      // beneath it, which is the case the fallback exists for (SF-26).
      router.go(AppRoutes.settings);
      await settle(tester);
      expect(find.byType(SettingsScreen), findsOneWidget);

      await tester.tap(find.text('Back'));
      await settle(tester);
      expect(find.byType(SettingsScreen), findsNothing);
      expect(location(router), AppRoutes.home);
      expect(frontTab(tester), homeTab);
    },
  );
}
