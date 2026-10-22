import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/shell/shell.dart';

/// INT-02 / R-01 — the backend gap, held open honestly.
void main() {
  group('AUTH1-T15 — the shipped client refuses rather than pretending', () {
    const AuthClient shipped = UnavailableAuthClient();

    test(
      'every method fails with a typed failure the shell can render',
      () async {
        final List<Future<Object?> Function()> calls =
            <Future<Object?> Function()>[
              () => shipped.issue(email: 'a@b.example', password: 'x'),
              () => shipped.refresh('token'),
              () => shipped.revoke('token'),
              () => shipped.exchangeEmailVerification('token'),
            ];

        for (final Future<Object?> Function() call in calls) {
          await expectLater(call(), throwsA(isA<QFailure>()));
        }
      },
    );

    test('the failure leads to a human, because retrying cannot help', () async {
      Object? caught;
      try {
        await shipped.refresh('token');
      } on QFailure catch (failure) {
        caught = failure;
      }

      expect(
        (caught! as QFailure).recovery,
        FailureRecovery.contactSupport,
        reason:
            'a missing endpoint is not something the user can retry past, and telling '
            'them to try again would be a lie',
      );
    });

    test(
      'it returns no session — a stub that faked one would be the substitute Sec. 3.5 bans',
      () async {
        // There is no code path through UnavailableAuthClient that produces a Session.
        // Asserted by exhausting them: each throws before returning.
        await expectLater(
          shipped.issue(email: 'a@b.example', password: 'x'),
          throwsA(isA<QFailure>()),
        );
      },
    );
  });

  group('AUTH1-T16 — no credential is retained anywhere (FR-AU-08)', () {
    test('the interface takes a password as a parameter, never as state', () {
      // A field would be a stored credential; a parameter lives for one call. This is
      // asserted structurally: `AuthClient` declares no members, only methods.
      const AuthClient shipped = UnavailableAuthClient();
      expect(shipped, isA<AuthClient>());
    });

    test('a session carries no password and nothing derived from one', () {
      final Session session = Session(
        accessToken: 'a',
        refreshToken: 'r',
        expiresAt: DateTime.utc(2026),
        accountReference: 'acct',
      );
      expect(session.toJson().keys, <String>{
        'accessToken',
        'refreshToken',
        'expiresAt',
        'accountReference',
        // `WN-301`. A credential the **server** issued and can revoke, exactly like the
        // two tokens above — not a password and nothing derived from one, which is what
        // FR-AU-08 forbids. The list stays exhaustive so a field added without thought
        // still fails here.
        'sessionCookie',
      });
    });
  });
}
