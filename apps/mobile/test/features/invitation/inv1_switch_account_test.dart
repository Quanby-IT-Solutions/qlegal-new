import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/invitation/data/invitation_client.dart';
import 'package:mobile/features/invitation/domain/invitation_resolution.dart';
import 'package:mobile/features/invitation/presentation/screens/invitation_route.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _Auth implements AuthClient {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// Resolves to whatever [result] says, regardless of the token asked for — the fixed
/// answer a fake stands in for the proposed INT-07 endpoint.
class _FixedInvitationClient implements InvitationClient {
  const _FixedInvitationClient(this.result);
  final ResolvedInvitation result;

  @override
  Future<ResolvedInvitation> resolve(String token) async => result;
}

Session _wrongAccount() => Session(
  accessToken: 'a',
  refreshToken: 'r',
  expiresAt: DateTime.now().add(const Duration(hours: 4)),
  accountReference: 'acct_juan',
);

const String _token = 'abcd1234efgh';

const ResolvedInvitation _mismatch = ResolvedInvitation(
  outcome: InvitationOutcome.emailMismatch,
  senderName: 'Maria Santos',
  documentTitle: 'Deed of Sale',
  invitedEmail: 'maria@example.com',
);

/// The invitation screen's "Sign in as {invitedEmail}" control (FR-INV-06).
///
/// **The bug it replaces:** `onSwitchAccount` used to be a bare `context.go(AppRoutes
/// .login)`. `emailMismatch` only exists while the user is signed in, so that left them
/// signed in on `/login` — and rule 4 in `route_decision.dart` evicts a signed-in user
/// from every sign-in screen, straight to Home. The button appeared to do nothing more
/// than send the user home.
///
/// The route is pumped inside a real `GoRouter` — same shape as `otp_route_test.dart` —
/// so what is asserted is where the user ends up and what the session actually recorded,
/// not which callback ran.
void main() {
  late SessionController session;
  late TokenStore tokens;
  late List<String> arrived;
  late InMemorySecureStore progressVault;
  late SharedPreferences prefs;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
    final InMemorySecureStore authVault = InMemorySecureStore();
    progressVault = InMemorySecureStore();
    tokens = TokenStore(authVault);
    session = SessionController(
      store: tokens,
      client: _Auth(),
      purge: SignOutPurge(tokens: tokens, drafts: DraftStore(authVault)),
      owner: LocalDataOwner(authVault),
    );
    await session.adopt(_wrongAccount());
    arrived = <String>[];
  });

  Widget app({ResolvedInvitation invitation = _mismatch}) {
    Widget landing(String label) => Builder(
      builder: (BuildContext context) {
        arrived.add(GoRouterState.of(context).uri.toString());
        return Scaffold(body: Text(label));
      },
    );
    final GoRouter router = GoRouter(
      initialLocation: AppRoutes.invitationFor(_token),
      routes: <RouteBase>[
        GoRoute(
          path: AppRoutes.invitationWithToken,
          builder: (BuildContext context, GoRouterState state) =>
              InvitationRoute(token: state.pathParameters['token'] ?? ''),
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
        sessionControllerProvider.overrideWithValue(session),
        sharedPreferencesProvider.overrideWithValue(prefs),
        onboardingProgressStorageProvider.overrideWithValue(progressVault),
        invitationClientProvider.overrideWithValue(
          _FixedInvitationClient(invitation),
        ),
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

  group('INV1-T07 — switching accounts signs out first', () {
    testWidgets('tapping the switch button shows the sign-out confirmation', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();
      expect(find.text('Sign in as maria@example.com'), findsOneWidget);

      await tester.tap(find.text('Sign in as maria@example.com'));
      await tester.pumpAndSettle();

      expect(find.byType(QConfirmationDialog), findsOneWidget);
      expect(find.text('Sign out of QLegal?'), findsOneWidget);
      // Confirmed nothing happened yet — the dialog only asks.
      expect(session.status, SessionStatus.active);
    });

    testWidgets('confirming signs out and sends the user to sign-in carrying this '
        'invitation as the return path', (WidgetTester tester) async {
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      await tester.tap(find.text('Sign in as maria@example.com'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sign out'));
      await tester.pumpAndSettle();

      expect(
        session.status,
        SessionStatus.signedOut,
        reason: 'the wrong account is cleared before sign-in is offered',
      );
      expect(await tokens.read(), isNull);

      // The concrete value, not just "some navigation happened": the token this
      // screen was opened with is what comes back once the invited account signs
      // in — `AppRoutes.invitationFor` is the same builder `onSwitchAccount` uses.
      expect(session.returnPath?.route, AppRoutes.invitationFor(_token));

      expect(find.text('sign in'), findsOneWidget);
      expect(arrived.last, AppRoutes.login);
    });

    testWidgets('cancel leaves the user exactly where they were', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      await tester.tap(find.text('Sign in as maria@example.com'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();

      expect(find.byType(QConfirmationDialog), findsNothing);
      expect(
        session.status,
        SessionStatus.active,
        reason: 'cancelling must not sign anyone out',
      );
      expect(session.returnPath, isNull);
      // Still on the mismatch screen, not bounced anywhere.
      expect(find.text('Sign in as maria@example.com'), findsOneWidget);
      expect(arrived, isEmpty);
    });
  });
}
