import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';

/// NFR-REL-06 (the dictionary) and SEC-09 (what it may carry).
///
/// `scripts/mobile/analytics-gate.mjs` holds the enum and
/// `docs/design/obs-1-event-dictionary.md` in step. What is asserted here is what the
/// document cannot: that every declared event can actually be emitted, and that emitting
/// it produces a payload nobody has to review by eye.
void main() {
  group('OBS1-T16 — the dictionary is well-formed', () {
    test('wire names are unique — a collision merges two funnel columns', () {
      final Set<String> names = AnalyticsEvent.values
          .map((AnalyticsEvent e) => e.wireName)
          .toSet();
      expect(names.length, AnalyticsEvent.values.length);
    });

    test('wire names are snake_case, so no dashboard has to guess', () {
      final RegExp shape = RegExp(r'^[a-z][a-z0-9_]*$');
      for (final AnalyticsEvent event in AnalyticsEvent.values) {
        expect(shape.hasMatch(event.wireName), isTrue, reason: event.wireName);
      }
    });

    test('the six funnel events the criterion names all exist', () {
      // "step view, step complete, drop-off, resume, retry, help invocation".
      const List<AnalyticsEvent> funnel = <AnalyticsEvent>[
        AnalyticsEvent.stepViewed,
        AnalyticsEvent.stepCompleted,
        AnalyticsEvent.stepAbandoned,
        AnalyticsEvent.flowResumed,
        AnalyticsEvent.stepRetried,
        AnalyticsEvent.helpInvoked,
      ];
      for (final AnalyticsEvent event in funnel) {
        expect(
          event.category,
          AnalyticsCategory.essential,
          reason:
              '${event.wireName} carries no identifier, so it is measurable from first '
              'launch — before any account exists to consent with',
        );
      }
    });

    test(
      'the transaction events for later waves are declared, not improvised',
      () {
        const List<AnalyticsEvent> transactions = <AnalyticsEvent>[
          AnalyticsEvent.documentSubmitted,
          AnalyticsEvent.requestSubmitted,
          AnalyticsEvent.appointmentBooked,
          AnalyticsEvent.paymentInitiated,
          AnalyticsEvent.paymentSucceeded,
          AnalyticsEvent.paymentFailed,
          AnalyticsEvent.sessionJoined,
          AnalyticsEvent.signatureApplied,
          AnalyticsEvent.documentDelivered,
          AnalyticsEvent.invitationAccepted,
        ];
        for (final AnalyticsEvent event in transactions) {
          expect(
            event.category,
            AnalyticsCategory.attributable,
            reason:
                '${event.wireName} happens inside an authenticated session, so consent '
                'gates it',
          );
        }
      },
    );
  });

  group('OBS1-T17 — SEC-09 sweep: every event, every parameter', () {
    /// Everything the app has to say, at once. Nothing here is a person.
    const Map<AnalyticsParam, AnalyticsValue> everything =
        <AnalyticsParam, AnalyticsValue>{
          AnalyticsParam.flow: AnalyticsValue.token('onboarding'),
          AnalyticsParam.step: AnalyticsValue.token('id_capture'),
          AnalyticsParam.stepIndex: AnalyticsValue.count(8),
          AnalyticsParam.stepCount: AnalyticsValue.count(10),
          AnalyticsParam.role: AnalyticsValue.token('primary'),
          AnalyticsParam.action: AnalyticsValue.token('resend_code'),
          AnalyticsParam.outcome: AnalyticsValue.token('failed'),
          AnalyticsParam.reason: AnalyticsValue.token('network_unavailable'),
          AnalyticsParam.attemptCount: AnalyticsValue.count(2),
          AnalyticsParam.durationMillis: AnalyticsValue.millis(4200),
          AnalyticsParam.offline: AnalyticsValue.flag(true),
          AnalyticsParam.surface: AnalyticsValue.token('persistent_button'),
          AnalyticsParam.errorType: AnalyticsValue.token('format_exception'),
          AnalyticsParam.errorLibrary: AnalyticsValue.token('widgets_library'),
          AnalyticsParam.fatal: AnalyticsValue.flag(false),
        };

    test('the sweep covers every declared parameter', () {
      expect(
        everything.keys.toSet(),
        AnalyticsParam.values.toSet(),
        reason:
            'a parameter added without a sweep entry is a parameter nothing checks — so '
            'the sweep must fail until it is added here',
      );
    });

    test(
      'every event emits, and no payload holds anything but tokens and numbers',
      () async {
        final RecordingAnalyticsSink sink = RecordingAnalyticsSink();
        final AnalyticsService service = AnalyticsService(
          sink: sink,
          consent: AnalyticsConsent.granted,
          releaseTag: const ReleaseTag(
            version: '1.0.0',
            build: '1',
            environment: 'test',
          ),
        );

        for (final AnalyticsEvent event in AnalyticsEvent.values) {
          await service.log(event, parameters: everything);
        }

        expect(sink.records, hasLength(AnalyticsEvent.values.length));

        for (final Map<String, Object> payload in sink.payloads) {
          for (final MapEntry<String, Object> entry in payload.entries) {
            if (entry.key == 'event' || entry.key == 'release') continue;
            final Object value = entry.value;
            if (value is int || value is bool) continue;
            expect(
              AnalyticsValue.tokenPattern.hasMatch(value as String),
              isTrue,
              reason: '${entry.key} = "$value" is not a vocabulary token',
            );
          }
        }
      },
    );

    test('no payload contains anything PII-shaped', () async {
      final RecordingAnalyticsSink sink = RecordingAnalyticsSink();
      final AnalyticsService service = AnalyticsService(
        sink: sink,
        consent: AnalyticsConsent.granted,
      );
      for (final AnalyticsEvent event in AnalyticsEvent.values) {
        await service.log(event, parameters: everything);
      }

      // Deliberately crude and deliberately broad: an `@`, a capital letter, a space, a
      // dot or a long digit run in a *text* value is either PII or the shape PII arrives
      // in. Numbers are exempt because they are bounded at construction — a duration of
      // 4200 ms is four digits and is not a phone number — and `AnalyticsValue.count`
      // already refuses anything large enough to be an identifier (OBS1-T02).
      final RegExp suspicious = RegExp(r'[@A-Z .]|\d{4,}');
      for (final Map<String, Object> payload in sink.payloads) {
        for (final MapEntry<String, Object> entry in payload.entries) {
          if (entry.key == 'release') continue;
          final Object value = entry.value;
          if (value is! String) continue;
          expect(
            suspicious.hasMatch(value),
            isFalse,
            reason: '${entry.key} = "$value" in $payload',
          );
        }
      }
    });
  });
}
