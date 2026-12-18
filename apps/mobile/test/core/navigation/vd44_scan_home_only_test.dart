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
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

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

/// VD-44: the scan button in the header stays on Home only.
void main() {
  const UserProfile profile = UserProfile(
    id: 'u-1',
    name: 'Maria Ibarra',
    email: 'maria@example.ph',
  );

  Future<void> settle(WidgetTester tester) async {
    for (int i = 0; i < 4; i++) {
      await tester.pump(const Duration(seconds: 1));
    }
  }

  testWidgets('the scan button is on Home and on no other tab', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 844));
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
    await settle(tester);
    final GoRouter router = container.read(appRouterProvider);

    expect(
      find.byKey(const Key('home-scan-action')).hitTestable(),
      findsOneWidget,
    );

    Future<void> goTab(String path) async {
      router.go(path);
      await settle(tester);
      expect(
        find.byKey(const Key('home-scan-action')).hitTestable(),
        findsNothing,
        reason: path,
      );
      expect(
        find.byIcon(Icons.qr_code_scanner).hitTestable(),
        findsNothing,
        reason: path,
      );
    }

    await goTab(AppRoutes.documents);
    expect(find.byKey(const Key('requests-search')), findsOneWidget);
    expect(find.byKey(const Key('requests-filter-button')), findsOneWidget);
    expect(
      find.byKey(const Key('client-top-bar-title')).hitTestable(),
      findsNothing,
    );
    expect(
      find.byKey(const Key('home-notifications')).hitTestable(),
      findsNothing,
    );
    await goTab(AppRoutes.messages);
    await goTab(AppRoutes.others);
    await goTab(AppRoutes.notifications);
    await goTab(AppRoutes.help);

    router.go(AppRoutes.home);
    await settle(tester);
    expect(
      find.byKey(const Key('home-scan-action')).hitTestable(),
      findsOneWidget,
    );
  });
}
