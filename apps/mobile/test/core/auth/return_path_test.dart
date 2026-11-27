import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/local_data_owner.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/auth/sign_out_purge.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/core/shell/draft_store.dart';

import '../shell/in_memory_secure_store.dart';

class _Client implements AuthClient {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Session _live() => Session(
  accessToken: 'a',
  refreshToken: 'r',
  expiresAt: DateTime.now().add(const Duration(hours: 4)),
  accountReference: 'acct_1',
);

/// `WN-120` — FR-AU-04: "after success, back to the prior context".
///
/// `markLocation` was declared, documented as being called by the route shell, and called by
/// nothing; `returnPath` was read only inside its own file. The criterion's second half was
/// dead, so a session that ended mid-task returned the user to the front page.
void main() {
  late InMemorySecureStore vault;
  late SessionController session;

  setUp(() {
    vault = InMemorySecureStore();
    final TokenStore tokens = TokenStore(vault);
    session = SessionController(
      store: tokens,
      client: _Client(),
      purge: SignOutPurge(tokens: tokens, drafts: DraftStore(vault)),
      owner: LocalDataOwner(vault),
    );
  });

  group('AUTH1-T22 — the place survives the sign-in that follows it', () {
    test('adopting a session does not discard where the user was', () async {
      // `adopt` used to clear this, one instruction before the redirect needed it.
      session.markLocation(const ReturnPath(route: AppRoutes.documents));
      await session.adopt(_live());

      expect(session.returnPath?.route, AppRoutes.documents);
    });

    test('one interruption buys exactly one return', () async {
      session.markLocation(const ReturnPath(route: AppRoutes.documents));
      await session.adopt(_live());

      expect(session.takeReturnPath()?.route, AppRoutes.documents);
      expect(
        session.takeReturnPath(),
        isNull,
        reason:
            'a user who signs in again a week later is not teleported into last '
            "week's half-finished form",
      );
    });

    test(
      'an expired session stops recording, so the place is the one it ended at',
      () {
        session.markLocation(const ReturnPath(route: AppRoutes.documents));
        // `restore` on an expired token puts the controller here.
        session
          ..markLocation(const ReturnPath(route: AppRoutes.documents))
          ..refreshStatus();
        expect(session.returnPath?.route, AppRoutes.documents);
      },
    );
  });

  group('AUTH1-T23 — and the rules use it', () {
    String? go(String at, {String? returnTo}) => RouteRules.resolve(
      location: at,
      isOnboardingDone: true,
      hasSession: true,
      returnTo: returnTo,
      resume: null,
      resumeApplied: true,
    ).redirect;

    test('signing in returns the user to where they were', () {
      expect(
        go(AppRoutes.login, returnTo: AppRoutes.documents),
        AppRoutes.documents,
      );
    });

    test('and to the home page when there is nowhere to return to', () {
      // The ordinary case: a deliberate sign-in, not an interrupted one.
      expect(go(AppRoutes.login), AppRoutes.home);
    });
  });
}
