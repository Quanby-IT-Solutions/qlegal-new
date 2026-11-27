import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/local_data_owner.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/auth/sign_out_purge.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/shell/draft_store.dart';

import '../shell/in_memory_secure_store.dart';

class _Client implements AuthClient {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// `WN-119` — FR-AU-01: "Given a valid session, when the app reopens, then no
/// re-authentication is demanded."
///
/// `adopt` wrote the session to the Keychain and **nothing read it back**, so every launch
/// began signed out. The vault survives a restart; the controller is rebuilt, which is what
/// `restore` is for and what `main` never called.
void main() {
  late InMemorySecureStore vault;
  late TokenStore tokens;

  SessionController freshLaunch() => SessionController(
    store: tokens,
    client: _Client(),
    purge: SignOutPurge(tokens: tokens, drafts: DraftStore(vault)),
    owner: LocalDataOwner(vault),
  );

  setUp(() {
    // One vault across both controllers — a restart replaces the process, not the Keychain.
    vault = InMemorySecureStore();
    tokens = TokenStore(vault);
  });

  test('a session adopted before a restart is there after it', () async {
    await freshLaunch().adopt(
      Session(
        accessToken: 'access',
        refreshToken: 'refresh',
        expiresAt: DateTime.now().add(const Duration(hours: 4)),
        accountReference: 'acct_1',
      ),
    );

    // The restart: a new controller over the same vault, exactly as `main` builds one.
    final SessionController relaunched = freshLaunch();
    expect(
      relaunched.status,
      SessionStatus.unknown,
      reason:
          'a fresh controller has not looked yet — which is a different answer from '
          'having looked and found nobody',
    );

    await relaunched.restore();

    expect(relaunched.status, SessionStatus.active);
    expect(relaunched.session?.accessToken, 'access');
  });

  test('an expired session comes back as expired, not as signed in', () async {
    await tokens.write(
      Session(
        accessToken: 'access',
        refreshToken: 'refresh',
        expiresAt: DateTime.now().subtract(const Duration(minutes: 1)),
        accountReference: 'acct_1',
      ),
    );

    final SessionController relaunched = freshLaunch();
    await relaunched.restore();

    // FR-AU-04: expiry returns the user to sign-in with their place kept — it is not the
    // same answer as never having signed in, and the session is deliberately not deleted.
    expect(relaunched.status, SessionStatus.expired);
  });

  test('an empty vault restores to signed out, without throwing', () async {
    final SessionController relaunched = freshLaunch();
    await relaunched.restore();

    expect(relaunched.status, SessionStatus.signedOut);
  });
}
