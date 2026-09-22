import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/app.dart';
import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/local_data_owner.dart';
import 'package:mobile/core/auth/mfa_challenge.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/auth/session_expiry.dart';
import 'package:mobile/core/auth/sign_out_purge.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../shell/in_memory_secure_store.dart';

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

/// The backend as an MFA-enabled user sees it right after signing in: every guarded
/// route answers the Nest MFA 403, and the MFA request route hands out a challenge.
class _MfaBackend implements HttpClientAdapter {
  final List<String> paths = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    paths.add(options.path);
    final Map<String, List<String>> json = <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    };
    if (options.path.contains('/email/mfa/request')) {
      final String later = DateTime.now()
          .add(const Duration(minutes: 5))
          .toUtc()
          .toIso8601String();
      return ResponseBody.fromString(
        '{"expiresAt":"$later","resendAvailableAt":"$later"}',
        200,
        headers: json,
      );
    }
    return ResponseBody.fromString(
      '{"success":false,"error":{"code":"ForbiddenException",'
      '"message":"MFA required","details":{"code":"MFA_REQUIRED"}}}',
      403,
      headers: json,
    );
  }
}

class _Auth implements AuthClient {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Session _live() => Session(
  accessToken: 'a',
  refreshToken: 'r',
  expiresAt: DateTime.now().add(const Duration(hours: 4)),
  accountReference: 'acct_1',
);

/// WIR-7 / `QA-AUTH-2` AC1, end to end: the real app, the real router, the real
/// interceptor chain as `main.dart` builds it, over a backend that refuses with the MFA
/// 403. The unit tests prove each wire; this proves they are connected.
void main() {
  testWidgets(
    'a guarded 403 on Home puts the code screen up and remembers Home',
    (WidgetTester tester) async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      final _MfaBackend backend = _MfaBackend();
      final Dio dio = Dio()..httpClientAdapter = backend;
      dio.interceptors.add(
        ShellInterceptor(
          policy: const NetworkPolicy(),
          connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
          client: dio,
          sleep: (Duration _) async {},
        ),
      );
      final InMemorySecureStore vault = InMemorySecureStore();
      final TokenStore tokens = TokenStore(vault);
      final SessionController session = SessionController(
        store: tokens,
        client: _Auth(),
        purge: SignOutPurge(tokens: tokens, drafts: DraftStore(vault)),
        owner: LocalDataOwner(vault),
      );
      await session.adopt(_live());

      final ProviderContainer container = ProviderContainer(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
          hasCompletedOnboardingProvider.overrideWithValue(true),
          connectivityProbeProvider.overrideWithValue(const _AlwaysOnline()),
          dioProvider.overrideWithValue(dio),
          sessionControllerProvider.overrideWithValue(session),
          documentCacheStorageProvider.overrideWithValue(InMemorySecureStore()),
        ],
      );
      addTearDown(container.dispose);
      // Exactly main.dart's wiring, in main.dart's order.
      dio.interceptors.add(
        SessionExpiryInterceptor(
          onExpired: () => container.read(sessionControllerProvider).expire(),
        ),
      );
      dio.interceptors.add(
        MfaChallengeInterceptor(
          notifier: container.read(mfaChallengeProvider),
          currentLocation: () => container
              .read(appRouterProvider)
              .routerDelegate
              .currentConfiguration
              .uri
              .toString(),
        ),
      );

      await tester.pumpWidget(
        UncontrolledProviderScope(container: container, child: const App()),
      );
      // Not pumpAndSettle: the code screen runs a countdown ticker that never settles.
      for (int i = 0; i < 30; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }

      expect(
        backend.paths.where((String p) => !p.contains('/email/mfa/')),
        isNotEmpty,
        reason:
            'Home never asked the server for anything, so nothing could refuse',
      );
      expect(container.read(mfaChallengeProvider).returnTo, AppRoutes.home);
      final GoRouter router = container.read(appRouterProvider);
      expect(
        router.routerDelegate.currentConfiguration.uri.path,
        AppRoutes.mfaOtp,
      );
      expect(find.text('Enter your code'), findsOneWidget);
      expect(
        backend.paths.where((String p) => p.contains('/email/mfa/request')),
        hasLength(1),
        reason: 'the code screen asks for a code once, on arrival',
      );

      // Dispose the ticker so the test ends with no timer pending.
      await tester.pumpWidget(const SizedBox());
    },
  );
}
