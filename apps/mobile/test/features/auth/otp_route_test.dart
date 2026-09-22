import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/local_data_owner.dart';
import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/auth/mfa_challenge.dart';
import 'package:mobile/core/auth/mfa_client.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/auth/sign_out_purge.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/otp_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// A client that issues a code and accepts one.
class _Mfa implements MfaClient {
  int verified = 0;

  @override
  Future<MfaChallenge> requestCode() async => MfaChallenge(
    expiresAt: DateTime.now().add(const Duration(minutes: 5)),
    resendAvailableAt: DateTime.now().add(const Duration(minutes: 5)),
  );

  @override
  Future<MfaFailure?> verify(String code) async {
    verified++;
    return null;
  }

  @override
  Future<MfaStatus> status() => throw UnimplementedError();
  @override
  Future<bool> preference() => throw UnimplementedError();
  @override
  Future<bool> setPreference({required bool enabled}) =>
      throw UnimplementedError();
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

/// WIR-7 / `QA-AUTH-2` AC1 — "the OTP screen is presented and the original action
/// resumes on success".
///
/// The route is pumped inside a real `GoRouter` so that what is asserted is where the
/// user ends up, not which callback ran.
void main() {
  late MfaChallengeNotifier challenge;
  late _Mfa mfa;
  late SessionController session;
  late TokenStore tokens;
  late List<String> arrived;

  setUp(() {
    challenge = MfaChallengeNotifier();
    mfa = _Mfa();
    final InMemorySecureStore vault = InMemorySecureStore();
    tokens = TokenStore(vault);
    session = SessionController(
      store: tokens,
      client: _Auth(),
      purge: SignOutPurge(tokens: tokens, drafts: DraftStore(vault)),
      owner: LocalDataOwner(vault),
    );
    arrived = <String>[];
  });

  Widget app() {
    Widget landing(String label) => Builder(
      builder: (BuildContext context) {
        arrived.add(GoRouterState.of(context).uri.toString());
        return Scaffold(body: Text(label));
      },
    );
    final GoRouter router = GoRouter(
      initialLocation: AppRoutes.mfaOtp,
      routes: <RouteBase>[
        GoRoute(
          path: AppRoutes.mfaOtp,
          builder: (BuildContext context, GoRouterState state) =>
              const OtpRoute(email: 'sean@example.com'),
        ),
        GoRoute(
          path: AppRoutes.home,
          builder: (BuildContext context, GoRouterState state) =>
              landing('home'),
        ),
        GoRoute(
          path: AppRoutes.documents,
          builder: (BuildContext context, GoRouterState state) =>
              landing('documents'),
        ),
        GoRoute(
          path: AppRoutes.login,
          builder: (BuildContext context, GoRouterState state) =>
              landing('sign in'),
        ),
      ],
    );
    addTearDown(router.dispose);
    return ProviderScope(
      overrides: [
        mfaChallengeProvider.overrideWithValue(challenge),
        mfaClientProvider.overrideWithValue(mfa),
        sessionControllerProvider.overrideWithValue(session),
      ],
      child: MaterialApp.router(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        routerConfig: router,
      ),
    );
  }

  Future<void> submit(WidgetTester tester, String code) async {
    await tester.enterText(find.byType(TextField), code);
    await tester.tap(find.widgetWithText(FilledButton, 'Continue'));
    await tester.pumpAndSettle();
  }

  group('a correct code resumes the original action', () {
    testWidgets('the user is returned to where the challenge was raised', (
      WidgetTester tester,
    ) async {
      challenge.raise('${AppRoutes.documents}?status=pending');
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();
      expect(find.text('Enter your code'), findsOneWidget);

      await submit(tester, '481723');

      expect(mfa.verified, 1);
      expect(find.text('documents'), findsOneWidget);
      // The query string survives: the same list, the same filter.
      expect(arrived.last, '${AppRoutes.documents}?status=pending');
      expect(
        challenge.isPending,
        isFalse,
        reason: 'a resolved challenge left pending would redirect forever',
      );
    });

    testWidgets('a challenge raised from the sign-in screen goes Home', (
      WidgetTester tester,
    ) async {
      // Sign-in adopts the session and fetches the profile before it navigates, so a
      // 403 there is raised while the router is still on `/login`. An auth route is not
      // somewhere to go back to.
      challenge.raise(AppRoutes.login);
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      await submit(tester, '481723');

      expect(find.text('home'), findsOneWidget);
      expect(challenge.isPending, isFalse);
    });

    testWidgets('a wrong code stays on the prompt with the challenge intact', (
      WidgetTester tester,
    ) async {
      mfa = _RefusingMfa();
      challenge.raise(AppRoutes.documents);
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      await submit(tester, '000000');

      expect(find.text('Enter your code'), findsOneWidget);
      expect(challenge.isPending, isTrue);
    });
  });

  group('leaving without a code', () {
    testWidgets('ends the session like an expiry, and clears the challenge', (
      WidgetTester tester,
    ) async {
      await session.adopt(_live());
      expect(session.status, SessionStatus.active);
      challenge.raise(AppRoutes.documents);
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      await tester.tap(find.byType(QBackControl));
      await tester.pumpAndSettle();

      expect(challenge.isPending, isFalse);
      // Expired, not signed out: the token is gone, the device is not purged.
      expect(session.status, SessionStatus.expired);
      expect(await tokens.read(), isNull);
    });

    testWidgets('with nothing pending it is the plain way back to sign-in', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      await tester.tap(find.byType(QBackControl));
      await tester.pumpAndSettle();

      expect(find.text('sign in'), findsOneWidget);
      expect(session.status, SessionStatus.unknown);
    });
  });
}

class _RefusingMfa extends _Mfa {
  @override
  Future<MfaFailure?> verify(String code) async => MfaFailure.wrongCode;
}
