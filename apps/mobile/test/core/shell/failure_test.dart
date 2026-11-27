import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/shell.dart';

/// FR-GEN-05 and SF-26 — no raw codes, no provider messages, no dead ends.
void main() {
  _nestedEnvelopeCodes();
  RequestOptions request([String method = 'GET']) =>
      RequestOptions(path: '/x', method: method);

  group('FND6-T01 — every failure carries a way out (SF-26)', () {
    test('every kind maps to a recovery — none is left without one', () {
      for (final FailureKind kind in FailureKind.values) {
        final QFailure failure = FailureMapper.of(kind);
        expect(
          FailureRecovery.values.contains(failure.recovery),
          isTrue,
          reason: '${kind.name} has no forward path',
        );
      }
    });

    test('a failure cannot be built without a support code', () {
      expect(
        () => QFailure(
          kind: FailureKind.server,
          recovery: FailureRecovery.retry,
          supportCode: '',
        ),
        throwsA(isA<AssertionError>()),
      );
    });

    test(
      'a conflict never says "retry" — a retried duplicate is a second duplicate',
      () {
        expect(
          FailureMapper.of(FailureKind.conflict).recovery,
          FailureRecovery.alternative,
        );
      },
    );

    test(
      'an expired session sends the user to sign in, not to a phone call',
      () {
        expect(
          FailureMapper.of(FailureKind.unauthorized).recovery,
          FailureRecovery.alternative,
        );
      },
    );

    test('support codes are unique, short and quotable over a phone line', () {
      final Set<String> codes = FailureMapper.supportCodes.values.toSet();
      expect(codes.length, FailureKind.values.length);
      for (final String code in codes) {
        expect(RegExp(r'^QL\d{2}$').hasMatch(code), isTrue, reason: code);
      }
    });
  });

  group('FND6-T02 — the mapper is total, and never leaks a provider message', () {
    test('statuses map to the kinds the contract implies', () {
      expect(FailureMapper.fromStatus(401).kind, FailureKind.unauthorized);
      expect(FailureMapper.fromStatus(403).kind, FailureKind.forbidden);
      expect(FailureMapper.fromStatus(404).kind, FailureKind.notFound);
      expect(FailureMapper.fromStatus(409).kind, FailureKind.conflict);
      expect(FailureMapper.fromStatus(422).kind, FailureKind.validation);
      expect(FailureMapper.fromStatus(500).kind, FailureKind.server);
      expect(FailureMapper.fromStatus(503).kind, FailureKind.server);
      expect(FailureMapper.fromStatus(null).kind, FailureKind.unknown);
    });

    test('timeouts and connection errors are distinguished', () {
      expect(
        FailureMapper.map(
          DioException(
            requestOptions: request(),
            type: DioExceptionType.receiveTimeout,
          ),
        ).kind,
        FailureKind.timeout,
      );
      expect(
        FailureMapper.map(
          DioException(
            requestOptions: request(),
            type: DioExceptionType.connectionError,
          ),
        ).kind,
        FailureKind.offline,
      );
    });

    test('a rejected certificate is not something to retry past (SEC-01)', () {
      expect(
        FailureMapper.map(
          DioException(
            requestOptions: request(),
            type: DioExceptionType.badCertificate,
          ),
        ).kind,
        FailureKind.forbidden,
      );
    });

    test(
      'an arbitrary object still yields a failure — the mapper never throws',
      () {
        expect(FailureMapper.map(Object()).kind, FailureKind.unknown);
        expect(FailureMapper.map('a string').kind, FailureKind.unknown);
        expect(FailureMapper.map(42).kind, FailureKind.unknown);
      },
    );

    test('a failure passed back through the mapper is unchanged', () {
      final QFailure original = FailureMapper.of(FailureKind.conflict);
      expect(FailureMapper.map(original), same(original));
    });

    test('Retry-After is honoured when the server sends one', () {
      final QFailure failure = FailureMapper.fromStatus(
        503,
        headers: Headers.fromMap(<String, List<String>>{
          'retry-after': <String>['30'],
        }),
      );
      expect(failure.retryAfter, const Duration(seconds: 30));
    });

    test('a nonsense Retry-After is ignored rather than trusted', () {
      for (final String raw in <String>['soon', '-5', '']) {
        final QFailure failure = FailureMapper.fromStatus(
          503,
          headers: Headers.fromMap(<String, List<String>>{
            'retry-after': <String>[raw],
          }),
        );
        expect(failure.retryAfter, isNull, reason: raw);
      }
    });

    /// **Better Auth sends `x-retry-after`, and nothing else** (`QA-AUTH-1`).
    ///
    /// Verified against the running backend: a 429 from `/sign-in/email` carries
    /// `x-retry-after: 10` and no `Retry-After` at all. Reading only the un-prefixed
    /// name left `retryAfter` null on every throttle the app can actually be sent, and
    /// `retryAfter != null` is the *only* thing separating "we are busy" from "we are
    /// broken" — so `signInThrottledTitle` and `recoveryErrorThrottled` were both
    /// unreachable, and `NetworkPolicy` ignored the delay the server had asked for.
    ///
    /// The existing tests above could not catch this: they pass a ready-made `Duration`
    /// to the screen, which proves the branch renders and never exercises the header.
    test("Better Auth's x-retry-after is honoured too", () {
      final QFailure failure = FailureMapper.fromStatus(
        429,
        headers: Headers.fromMap(<String, List<String>>{
          'x-retry-after': <String>['10'],
        }),
      );
      expect(failure.retryAfter, const Duration(seconds: 10));
    });

    /// The RFC name wins, so a server that grows a standard header is believed over the
    /// vendor one rather than the app silently preferring the older spelling.
    test('the standard name still wins when a server sends both', () {
      final QFailure failure = FailureMapper.fromStatus(
        429,
        headers: Headers.fromMap(<String, List<String>>{
          'retry-after': <String>['30'],
          'x-retry-after': <String>['10'],
        }),
      );
      expect(failure.retryAfter, const Duration(seconds: 30));
    });
  });

  group('FND6-T03 — field errors are tokens, never server sentences', () {
    test('a known reason survives; an unknown one degrades', () {
      final QFailure failure = FailureMapper.fromStatus(
        422,
        body: <String, Object?>{
          'details': <String, Object?>{
            'email': 'already_taken',
            'firstName': 'Please enter something more sensible, human.',
          },
        },
      );

      expect(failure.fieldErrors['email'], 'already_taken');
      expect(
        failure.fieldErrors['firstName'],
        FailureMapper.genericReason,
        reason:
            'FR-GEN-05: a provider sentence must never reach the user, and the '
            'unrecognised shape is exactly when one would slip through',
      );
    });

    test(
      'an unrecognised body yields no field errors rather than a stringified one',
      () {
        expect(
          FailureMapper.fromStatus(422, body: 'boom').fieldErrors,
          isEmpty,
        );
        expect(
          FailureMapper.fromStatus(422, body: <int>[1, 2]).fieldErrors,
          isEmpty,
        );
        expect(FailureMapper.fromStatus(422).fieldErrors, isEmpty);
      },
    );
  });

  group('FND6-T04 — failures report to OBS-1 as tokens', () {
    test('every kind has a vocabulary token the analytics screen accepts', () {
      for (final FailureKind kind in FailureKind.values) {
        final String reason = FailureMapper.of(kind).analyticsReason;
        expect(
          RegExp(r'^[a-z][a-z0-9_]{0,39}$').hasMatch(reason),
          isTrue,
          reason: '${kind.name} → "$reason"',
        );
      }
    });

    test('the tokens are distinct, so the funnel can tell failures apart', () {
      final Set<String> reasons = <String>{
        for (final FailureKind kind in FailureKind.values)
          FailureMapper.of(kind).analyticsReason,
      };
      expect(reasons.length, FailureKind.values.length);
    });
  });

  group(
    'FND6-T27 — a failure is a value, so two of the same compare equal',
    () {
      test(
        'equality covers every field a dashboard or a test would compare',
        () {
          final QFailure a = FailureMapper.of(FailureKind.server);
          final QFailure b = FailureMapper.of(FailureKind.server);
          expect(a, b);
          expect(a.hashCode, b.hashCode);
          expect(a, isNot(FailureMapper.of(FailureKind.timeout)));
          expect(
            a,
            isNot(
              FailureMapper.of(
                FailureKind.server,
                retryAfter: const Duration(seconds: 5),
              ),
            ),
          );
        },
      );

      test('it describes itself without leaking anything', () {
        final String described = FailureMapper.of(
          FailureKind.conflict,
        ).toString();
        expect(described, contains('conflict'));
        expect(described, contains('QL41'));
      });

      test(
        'validation failures with different fields are different failures',
        () {
          final QFailure withEmail = FailureMapper.fromStatus(
            422,
            body: <String, Object?>{
              'details': <String, Object?>{'email': 'already_taken'},
            },
          );
          expect(withEmail, isNot(FailureMapper.of(FailureKind.validation)));
        },
      );
    },
  );
}

/// `QA-AUTH-2` F2 — the Nest envelope carries its reason code two levels down.
void _nestedEnvelopeCodes() {
  group('FND6-T05 — a server code reaches the app from a Nest route', () {
    test('the flat Better Auth shape is still read first', () {
      expect(
        FailureMapper.readServerCode(<String, Object?>{
          'code': 'INVALID_EMAIL_OR_PASSWORD',
        }),
        'INVALID_EMAIL_OR_PASSWORD',
      );
    });

    test("an oRPC route's own reason wins over the transport's status (SET-2)", () {
      // Reported from staging: `PUT /profile/me` answered this body, the app read only
      // the envelope's `UNAUTHORIZED` and ended a session that was alive — the 401 is
      // raised after the credential was accepted, and means the server's own platform
      // context was missing.
      expect(
        FailureMapper.readServerCode(<String, Object?>{
          'code': 'UNAUTHORIZED',
          'message': 'Authentication required for this platform',
          'data': <String, Object?>{'code': 'PLATFORM_CONTEXT_MISSING'},
        }),
        'PLATFORM_CONTEXT_MISSING',
      );
    });

    test('an oRPC error with no reason still reads as its status', () {
      expect(
        FailureMapper.readServerCode(<String, Object?>{
          'code': 'UNAUTHORIZED',
          'message': 'Authentication required',
        }),
        'UNAUTHORIZED',
      );
    });

    test('the reason code under error.details wins over the class name', () {
      expect(
        FailureMapper.readServerCode(<String, Object?>{
          'success': false,
          'error': <String, Object?>{
            'code': 'ForbiddenException',
            'message': 'MFA required',
            'details': <String, Object?>{'code': 'MFA_REQUIRED'},
          },
        }),
        'MFA_REQUIRED',
      );
    });

    test('without a reason the class name is what there is', () {
      expect(
        FailureMapper.readServerCode(<String, Object?>{
          'success': false,
          'error': <String, Object?>{
            'code': 'ForbiddenException',
            'message': 'You may not open this document',
          },
        }),
        'ForbiddenException',
      );
    });

    test('prose under error.message is never a code', () {
      expect(
        FailureMapper.readServerCode(<String, Object?>{
          'error': <String, Object?>{'message': 'MFA required for Sean'},
        }),
        isNull,
      );
    });
  });
}
