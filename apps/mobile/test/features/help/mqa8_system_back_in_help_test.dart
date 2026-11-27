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
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/help/presentation/screens/help_topic_screen.dart';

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

/// MQA-8 (PAL-183), 2026-10-29: the system Back on a help answer closed the app.
///
/// Walked on the emulator: Help, "Can someone help me on the phone?", Android Back. The
/// launcher came up. Help draws its answers, lists, ticket form and support chat in place
/// from state rather than as routes, so there was nothing on the stack for Back to pop and
/// the tab's root gave way. The on-screen Back control worked; only the system one did not.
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
        hasValidSessionProvider.overrideWithValue(true),
        hasCompletedOnboardingProvider.overrideWithValue(true),
        currentProfileProvider.overrideWith((Ref ref) async => profile),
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

  Future<void> settle(WidgetTester tester) async {
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    await tester.pump(const Duration(seconds: 1));
  }

  testWidgets('the system Back on a help answer returns to Help', (
    WidgetTester tester,
  ) async {
    final GoRouter router = await signedInApp(tester);
    router.go(AppRoutes.help);
    await settle(tester);

    await tester.tap(find.text('What is a jurat?'));
    await settle(tester);
    expect(find.byType(HelpTopicScreen), findsOneWidget);

    final bool handled = await tester.binding.handlePopRoute();
    await settle(tester);

    expect(handled, isTrue, reason: 'not handled means the app closes');
    expect(find.byType(HelpTopicScreen), findsNothing);
    expect(find.byType(HelpScreen), findsOneWidget);
  });
}
