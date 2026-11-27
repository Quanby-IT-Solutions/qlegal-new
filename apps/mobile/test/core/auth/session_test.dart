import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth.dart';

/// FR-AU-08, SEC-03, SEC-04 — what a session is, and what it must never reveal.
void main() {
  Session sessionAt(DateTime expiry) => Session(
    accessToken: 'access-token-value',
    refreshToken: 'refresh-token-value',
    expiresAt: expiry,
    accountReference: 'acct_opaque_1',
  );

  final DateTime now = DateTime.utc(2026, 8, 27, 12);

  group('AUTH1-T01 — a session never describes itself in a loggable way', () {
    test('toString reveals no token (SEC-03, SEC-04)', () {
      final String described = sessionAt(now).toString();

      expect(described, isNot(contains('access-token-value')));
      expect(described, isNot(contains('refresh-token-value')));
      expect(
        described,
        isNot(contains('acct_opaque_1')),
        reason:
            'the commonest way a token reaches a log is a toString somebody interpolated '
            'while debugging',
      );
      expect(described, contains('expiresAt'));
    });

    test('a session without an access token does not construct', () {
      expect(
        () => Session(
          accessToken: '',
          refreshToken: 'r',
          expiresAt: now,
          accountReference: 'a',
        ),
        throwsA(isA<AssertionError>()),
      );
    });
  });

  group('AUTH1-T02 — expiry is decided against a clock, not a guess', () {
    test('a future expiry is live; a past one is not', () {
      expect(
        sessionAt(now.add(const Duration(hours: 1))).isExpiredAt(now),
        isFalse,
      );
      expect(
        sessionAt(now.subtract(const Duration(seconds: 1))).isExpiredAt(now),
        isTrue,
      );
    });

    test('the exact moment of expiry counts as expired', () {
      expect(
        sessionAt(now).isExpiredAt(now),
        isTrue,
        reason:
            'a token the server will reject is not a token the app should use',
      );
    });

    test('the warning window is computed, so SF-23 can fire before expiry', () {
      final Session session = sessionAt(now.add(const Duration(minutes: 3)));
      expect(
        session.expiresWithin(const Duration(minutes: 5), now: now),
        isTrue,
      );
      expect(
        session.expiresWithin(const Duration(minutes: 1), now: now),
        isFalse,
      );
    });

    test('remaining time never goes negative', () {
      expect(
        sessionAt(now.subtract(const Duration(hours: 5))).remainingAt(now),
        Duration.zero,
      );
    });
  });

  group('AUTH1-T03 — round-trip, and what a corrupt record does', () {
    test('a session survives serialisation exactly', () {
      final Session original = sessionAt(now.add(const Duration(hours: 2)));
      expect(Session.fromJson(original.toJson()), original);
    });

    test('a record missing any field reads as no session, never a partial one', () {
      final Map<String, String> complete = sessionAt(now).toJson();
      for (final String field in complete.keys) {
        if (field == 'accountReference') continue;
        // `WN-301` — optional by design, and asserted as such below. Records written
        // before the cookie existed must still read, or upgrading the app would sign
        // out everyone holding a bearer session that is working perfectly well.
        if (field == 'sessionCookie') continue;
        final Map<String, Object?> broken = Map<String, Object?>.of(complete)
          ..remove(field);
        expect(
          Session.fromJson(broken),
          isNull,
          reason: 'missing $field must not yield a half-built session',
        );
      }
    });

    test('a record predating the cookie reads as a session without one', () {
      final Map<String, Object?> older = Map<String, Object?>.of(
        sessionAt(now).toJson(),
      )..remove('sessionCookie');

      final Session? read = Session.fromJson(older);

      expect(read, isNotNull);
      expect(read!.hasSessionCookie, isFalse);
    });

    test('an unparseable expiry is refused', () {
      final Map<String, Object?> broken = Map<String, Object?>.of(
        sessionAt(now).toJson(),
      )..['expiresAt'] = 'the day before yesterday';
      expect(Session.fromJson(broken), isNull);
    });
  });

  group(
    'MQA-5 F1 — one set of credential headers for HTTP and the sockets',
    () {
      test('a bearer-only session sends only the bearer', () {
        expect(sessionAt(now).authHeaders, <String, String>{
          'Authorization': 'Bearer access-token-value',
        });
      });

      test('a cookie session sends the cookie as well', () {
        final Session cookie = Session(
          accessToken: 'access-token-value',
          refreshToken: 'refresh-token-value',
          expiresAt: now,
          accountReference: 'acct_opaque_1',
          sessionCookie: 'better-auth.session_token=c-1',
        );
        expect(cookie.authHeaders, <String, String>{
          'Authorization': 'Bearer access-token-value',
          'Cookie': 'better-auth.session_token=c-1',
        });
      });
    },
  );
}
