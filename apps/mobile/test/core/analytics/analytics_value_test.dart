import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';

/// SEC-09 — "MUST NOT transmit personal data, document content or identity data".
///
/// The type system does most of this: there is no `AnalyticsValue` case that holds free
/// text, so an email address, a name or a document title cannot be constructed. What is
/// left to test is the gap a token could still slip through.
void main() {
  group('OBS1-T01 — a token is a vocabulary identifier, nothing else', () {
    test('the app\'s own step names pass', () {
      for (final String token in <String>[
        'onboarding',
        'id_capture',
        'liveness',
        'primary',
        'network_unavailable',
        'step_4',
      ]) {
        expect(
          AnalyticsValue.token(token).screenForPii(),
          isNull,
          reason: '"$token" is a legitimate vocabulary token',
        );
      }
    });

    test('personal data is refused, every shape of it', () {
      final Map<String, String> refused = <String, String>{
        'juan@example.ph': 'an email address',
        'Juan Dela Cruz': 'a person\'s name',
        'Deed of Sale.pdf': 'a document title',
        '+639171234567': 'a phone number',
        '123 Mabini St': 'an address',
        'ID_CAPTURE': 'uppercase — not a token the app chose',
        'step 4': 'a space, so it is prose',
      };
      refused.forEach((String value, String why) {
        expect(
          AnalyticsValue.token(value).screenForPii(),
          isNotNull,
          reason: '$why must never reach a payload',
        );
      });
    });

    test('a long digit run is refused even in a well-formed token', () {
      // The pattern alone would accept this: it is lowercase, snake, no punctuation. It
      // is also an OTP.
      expect(AnalyticsValue.tokenPattern.hasMatch('otp_123456'), isTrue);
      expect(
        AnalyticsValue.token('otp_123456').screenForPii(),
        contains('four or more digits'),
      );
      // Three digits is a step number or a status code, and stays legal.
      expect(AnalyticsValue.token('error_404').screenForPii(), isNull);
    });

    test('an over-long token is refused', () {
      expect(
        AnalyticsValue.token('a' * 41).screenForPii(),
        isNotNull,
        reason: 'a 41-character token is prose wearing a token\'s clothes',
      );
    });
  });

  group(
    'OBS1-T02 — numbers are bounded, so an identifier cannot pose as one',
    () {
      test('counts the app actually makes pass', () {
        for (final int value in <int>[0, 1, 4, 10, AnalyticsValue.maxCount]) {
          expect(AnalyticsValue.count(value).screenForPii(), isNull);
        }
      });

      test('an account or row id is refused', () {
        expect(AnalyticsValue.count(8123991).screenForPii(), isNotNull);
        expect(AnalyticsValue.count(-1).screenForPii(), isNotNull);
      });

      test('a duration passes; a timestamp does not', () {
        expect(AnalyticsValue.millis(12500).screenForPii(), isNull);
        expect(
          AnalyticsValue.millis(1756_000_000_000).screenForPii(),
          isNotNull,
          reason:
              'epoch milliseconds identify a moment, and a moment identifies a person',
        );
      });

      test('a flag always passes — a boolean cannot carry identity', () {
        expect(AnalyticsValue.flag(true).screenForPii(), isNull);
        expect(AnalyticsValue.flag(false).screenForPii(), isNull);
      });
    },
  );

  group('OBS1-T03 — the wire form is what the vendor would see', () {
    test('each case transmits its own value and nothing else', () {
      expect(AnalyticsValue.token('welcome').wireValue, 'welcome');
      expect(AnalyticsValue.count(3).wireValue, 3);
      expect(AnalyticsValue.millis(900).wireValue, 900);
      expect(AnalyticsValue.flag(true).wireValue, true);
    });

    test('parameter names are stable wire names, not Dart names', () {
      expect(AnalyticsParam.stepIndex.wireName, 'step_index');
      expect(AnalyticsParam.durationMillis.wireName, 'duration_millis');
      final Set<String> names = AnalyticsParam.values
          .map((AnalyticsParam p) => p.wireName)
          .toSet();
      expect(
        names.length,
        AnalyticsParam.values.length,
        reason:
            'two parameters sharing a wire name would silently overwrite each other',
      );
    });
  });

  group('OBS1-T22 — the value types compare by value', () {
    // These are `@immutable` value types held in maps and compared in assertions. A
    // sealed type whose cases compare by identity turns every payload comparison into a
    // failure nobody can read.
    test('each case equals another of the same case and value', () {
      expect(
        const AnalyticsValue.token('welcome'),
        const AnalyticsValue.token('welcome'),
      );
      expect(const AnalyticsValue.count(3), const AnalyticsValue.count(3));
      expect(
        const AnalyticsValue.millis(900),
        const AnalyticsValue.millis(900),
      );
      expect(const AnalyticsValue.flag(true), const AnalyticsValue.flag(true));
    });

    test('cases never equal across types, even at the same number', () {
      expect(
        const AnalyticsValue.count(900),
        isNot(const AnalyticsValue.millis(900)),
        reason: 'a count of 900 and 900 ms are different facts',
      );
      expect(
        const AnalyticsValue.token('a'),
        isNot(const AnalyticsValue.token('b')),
      );
    });

    test('equal values hash alike, so a map key behaves', () {
      final Map<AnalyticsValue, String> byValue = <AnalyticsValue, String>{
        const AnalyticsValue.token('welcome'): 'first',
      };
      byValue[const AnalyticsValue.token('welcome')] = 'second';
      expect(byValue, hasLength(1));
      expect(byValue.values.single, 'second');
    });
  });
}
