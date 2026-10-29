import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/shell/shell.dart';

import '../shell/in_memory_secure_store.dart';

/// FR-AU-01, FR-AU-04, FR-AU-05 — the lifecycle, both branches of every criterion.
void main() {
  late InMemorySecureStore vault;
  late TokenStore tokens;
  late DraftStore drafts;
  late _RecordingClient client;
  late DateTime now;

  final DateTime base = DateTime.utc(2026, 8, 27, 12);

  Session sessionExpiringIn(Duration d) => Session(
    accessToken: 'access',
    refreshToken: 'refresh',
    expiresAt: now.add(d),
    accountReference: 'acct_1',
  );

  SessionController controller({
    List<Future<void> Function()> extras = const <Future<void> Function()>[],
  }) => SessionController(
    store: tokens,
    client: client,
    purge: SignOutPurge(tokens: tokens, drafts: drafts, extraPurges: extras),
    owner: LocalDataOwner(vault),
    clock: () => now,
  );

  setUp(() {
    now = base;
    vault = InMemorySecureStore();
    tokens = TokenStore(vault);
    drafts = DraftStore(vault);
    client = _RecordingClient();
  });

  group('AUTH1-T07 — a valid session means the app simply opens (FR-AU-01)', () {
    test(
      'a stored, live session restores without asking for anything',
      () async {
        await tokens.write(sessionExpiringIn(const Duration(hours: 4)));

        final SessionController auth = controller();
        await auth.restore();

        expect(auth.status, SessionStatus.active);
        expect(auth.isAuthenticated, isTrue);
        expect(
          client.calls,
          isEmpty,
          reason:
              'FR-AU-01: no re-authentication is demanded of a returning user',
        );
      },
    );

    test('no stored session means signed out — the negative branch', () async {
      final SessionController auth = controller();
      await auth.restore();

      expect(auth.status, SessionStatus.signedOut);
      expect(auth.isAuthenticated, isFalse);
    });

    test(
      'a stored but expired session restores as expired, not as absent',
      () async {
        await tokens.write(sessionExpiringIn(const Duration(hours: -1)));

        final SessionController auth = controller();
        await auth.restore();

        expect(auth.status, SessionStatus.expired);
        expect(auth.isAuthenticated, isFalse);
        expect(
          await tokens.read(),
          isNotNull,
          reason:
              'the token is useless but the account is still the one to come back to; '
              'sign-out is a deliberate act and this was not one',
        );
      },
    );

    test(
      'a session near expiry is still usable, and flagged for the SF-23 warning',
      () async {
        await tokens.write(sessionExpiringIn(const Duration(seconds: 30)));

        final SessionController auth = controller();
        await auth.restore();

        expect(auth.status, SessionStatus.expiring);
        expect(auth.isAuthenticated, isTrue);
      },
    );
  });

  group('AUTH1-T08 — expiry returns the user where they were (FR-AU-04)', () {
    test('the location is remembered and survives expiry', () async {
      await tokens.write(sessionExpiringIn(const Duration(minutes: 10)));
      final SessionController auth = controller();
      await auth.restore();

      auth.markLocation(
        const ReturnPath(route: '/onboarding/email', stepId: 'onb_email'),
      );

      now = now.add(const Duration(hours: 1));
      auth.refreshStatus();

      expect(auth.status, SessionStatus.expired);
      expect(auth.returnPath?.route, '/onboarding/email');
      expect(auth.returnPath?.stepId, 'onb_email');
    });

    test('what the user typed is still there (FND-6 keeps it)', () async {
      await drafts.save('onb_email', <String, String>{
        'email': 'juan@example.ph',
      });
      await tokens.write(sessionExpiringIn(const Duration(minutes: 1)));
      final SessionController auth = controller();
      await auth.restore();

      now = now.add(const Duration(hours: 1));
      auth.refreshStatus();

      expect(auth.status, SessionStatus.expired);
      expect(
        await drafts.read('onb_email'),
        <String, String>{'email': 'juan@example.ph'},
        reason: 'FR-AU-04: in-progress data is preserved across expiry',
      );
    });

    test('adopting a fresh session keeps the return path (WN-120)', () async {
      // **This asserted the opposite, and that is what made FR-AU-04 dead.** Signing in
      // again is the *only* moment the recorded place can be used, and `adopt` discarded it
      // one instruction earlier — inside a group named "expiry returns the user where they
      // were". The criterion and its own test disagreed, and the test won for months
      // because nothing consumed the value either way.
      final SessionController auth = controller();
      await auth.restore();
      auth.markLocation(const ReturnPath(route: '/somewhere'));

      await auth.adopt(sessionExpiringIn(const Duration(hours: 1)));

      expect(auth.returnPath?.route, '/somewhere');
      expect(auth.status, SessionStatus.active);
    });

    test('and it is spent when it is used, not before', () async {
      // The invariant the old test was reaching for, in the place it actually holds: one
      // interruption buys one return.
      final SessionController auth = controller();
      await auth.restore();
      auth.markLocation(const ReturnPath(route: '/somewhere'));
      await auth.adopt(sessionExpiringIn(const Duration(hours: 1)));

      expect(auth.takeReturnPath()?.route, '/somewhere');
      expect(auth.returnPath, isNull);
    });

    test('an expired session stops recording new locations', () async {
      await tokens.write(sessionExpiringIn(const Duration(hours: -1)));
      final SessionController auth = controller();
      await auth.restore();

      auth.markLocation(const ReturnPath(route: '/late'));

      expect(
        auth.returnPath,
        isNull,
        reason:
            'a location recorded after expiry is wherever the sign-in redirect sent them, '
            'not where they were',
      );
    });
  });

  group('AUTH1-T09 — renewal, and what happens when it cannot', () {
    test('a successful renewal replaces the stored session', () async {
      await tokens.write(sessionExpiringIn(const Duration(minutes: 1)));
      final SessionController auth = controller();
      await auth.restore();

      client.nextSession = sessionExpiringIn(const Duration(hours: 8));
      expect(await auth.renew(), isTrue);

      expect(auth.status, SessionStatus.active);
      expect(
        (await tokens.read())!.expiresAt,
        now.add(const Duration(hours: 8)),
      );
    });

    test('a refused renewal expires the session rather than throwing', () async {
      await tokens.write(sessionExpiringIn(const Duration(minutes: 1)));
      final SessionController auth = controller();
      await auth.restore();

      client.shouldFail = true;

      expect(
        await auth.renew(),
        isFalse,
        reason:
            'every call site is a place where the honest outcome is "you are signed out"; '
            'an exception there becomes a crash on a background timer',
      );
      expect(auth.status, SessionStatus.expired);
    });

    test('renewing with no session at all is a no-op, not a crash', () async {
      final SessionController auth = controller();
      await auth.restore();
      expect(await auth.renew(), isFalse);
    });
  });

  group('AUTH1-T10 — sign-out clears everything (FR-AU-05, SEC-05)', () {
    test('tokens, drafts and the return path all go', () async {
      await tokens.write(sessionExpiringIn(const Duration(hours: 4)));
      await drafts.save('onb_name', <String, String>{'firstName': 'Juan'});
      final SessionController auth = controller();
      await auth.restore();
      auth.markLocation(const ReturnPath(route: '/somewhere'));

      await auth.signOut();

      expect(auth.status, SessionStatus.signedOut);
      expect(auth.session, isNull);
      expect(auth.returnPath, isNull);
      expect(await tokens.read(), isNull);
      expect(await drafts.read('onb_name'), isEmpty);
      expect(vault.values, isEmpty);
    });

    test(
      'the server is told first, while the refresh token still exists',
      () async {
        await tokens.write(sessionExpiringIn(const Duration(hours: 4)));
        final SessionController auth = controller();
        await auth.restore();

        await auth.signOut();

        expect(
          client.calls,
          contains('revoke:refresh'),
          reason:
              'purging first would throw away the token needed to revoke, leaving a live '
              'session on the server that nothing can now end',
        );
      },
    );

    test(
      'a failed revoke still clears the device — the negative branch',
      () async {
        await tokens.write(sessionExpiringIn(const Duration(hours: 4)));
        await drafts.save('step', <String, String>{'a': '1'});
        final SessionController auth = controller();
        await auth.restore();

        client.shouldFail = true;
        await auth.signOut();

        expect(auth.status, SessionStatus.signedOut);
        expect(
          await tokens.read(),
          isNull,
          reason: 'a user who asked to be signed out is signed out',
        );
        expect(await drafts.read('step'), isEmpty);
      },
    );

    test(
      'a failed purge still signs the user out — the reported defect (WN-099)',
      () async {
        // `SignOutPurge.run` attempts every step and then rethrows the first failure, so a
        // partial purge is reported rather than hidden. That contract is right; letting the
        // exception escape `signOut` was not. The session stayed set and the status stayed
        // active, so the user who had just confirmed a dialog telling them their data was
        // being cleared remained signed in.
        await tokens.write(sessionExpiringIn(const Duration(hours: 4)));
        final SessionController auth = controller(
          extras: <Future<void> Function()>[
            () async => throw StateError('a cache refused to clear'),
          ],
        );
        await auth.restore();
        expect(auth.status, SessionStatus.active);

        // Still raised, so a partial purge is never silent...
        await expectLater(auth.signOut(), throwsA(isA<StateError>()));

        // ...and still signed out, because that is what the user asked for.
        expect(auth.status, SessionStatus.signedOut);
        expect(
          await tokens.read(),
          isNull,
          reason: 'the token survived a failure in an unrelated purge step',
        );
      },
    );

    test('signing out with no session does not call the server', () async {
      final SessionController auth = controller();
      await auth.restore();
      await auth.signOut();

      expect(client.calls, isEmpty);
      expect(auth.status, SessionStatus.signedOut);
    });
  });

  group('AUTH1-T11 — the notifier tells watchers, once per change', () {
    test('a status change notifies; an unchanged status does not', () async {
      await tokens.write(sessionExpiringIn(const Duration(hours: 4)));
      final SessionController auth = controller();
      await auth.restore();

      int notifications = 0;
      auth.addListener(() => notifications++);

      auth.refreshStatus();
      expect(notifications, 0);

      now = now.add(const Duration(hours: 5));
      auth.refreshStatus();
      auth.refreshStatus();
      expect(notifications, 1);
    });
  });
}

class _RecordingClient implements AuthClient {
  final List<String> calls = <String>[];

  @override
  Future<Session> exchangeGoogleIdToken(String idToken) async {
    calls.add('exchangeGoogleIdToken');
    return _answer();
  }

  bool shouldFail = false;
  Session? nextSession;

  Session _answer() {
    if (shouldFail) throw StateError('unavailable');
    return nextSession!;
  }

  @override
  Future<Session> issue({
    required String email,
    required String password,
  }) async {
    calls.add('issue');
    return _answer();
  }

  @override
  Future<Session> refresh(String refreshToken) async {
    calls.add('refresh:$refreshToken');
    return _answer();
  }

  @override
  Future<void> revoke(String refreshToken, {bool allDevices = false}) async {
    calls.add('revoke:$refreshToken');
    if (shouldFail) throw StateError('unavailable');
  }

  @override
  Future<Session> exchangeEmailVerification(
    String verificationToken, {
    String? sessionCookie,
  }) async {
    calls.add('exchange');
    return _answer();
  }
}
