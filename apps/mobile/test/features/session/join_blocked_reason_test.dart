import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';

/// PAL-17 (QA-SESS-1) F2 — the disabled Join action names the cause that is actually
/// blocking it.
///
/// **What these guard.** `canJoin` is false for four different reasons and the screen used
/// to give one sentence for all four: *"Confirm you can be seen and heard before joining."*
/// So a user whose camera permission was denied, and who had already ticked both
/// confirmations, was told to do the thing they had just done. Observed live on the iOS
/// Simulator on 2026-09-21 with a failed identity check beside two ticked boxes.
///
/// The existing suite could not catch it. `vid1_test.dart` asserts that the control is
/// **disabled** and that the confirmation copy appears while the confirmations are missing
/// — both of which were true the whole time. What was wrong was the sentence shown in a
/// state that suite never constructed: blocked *and* confirmed.
void main() {
  SessionReadiness readiness({
    required List<CheckResult> results,
    bool selfView = true,
    bool audio = true,
  }) => SessionReadiness(
    results: results,
    hasConfirmedSelfView: selfView,
    hasConfirmedAudio: audio,
  );

  const List<CheckResult> allPassing = <CheckResult>[
    CheckResult.passed(ReadinessCheck.camera),
    CheckResult.passed(ReadinessCheck.microphone),
    CheckResult.passed(ReadinessCheck.connection),
    CheckResult.passed(ReadinessCheck.battery),
  ];

  List<CheckResult> withFailure(ReadinessCheck check, CheckFailure failure) =>
      <CheckResult>[
        for (final CheckResult r in allPassing)
          if (r.check == check)
            CheckResult(check: check, state: CheckState.failed, failure: failure)
          else
            r,
        if (allPassing.every((CheckResult r) => r.check != check))
          CheckResult(check: check, state: CheckState.failed, failure: failure),
      ];

  late AppL10n l10n;

  setUpAll(() async {
    l10n = await AppL10n.delegate.load(AppLocale.english);
  });

  group('SESS1-F2 — a blocked Join says what is actually wrong', () {
    test('JBR-01 an available Join gives no reason at all', () {
      expect(readiness(results: allPassing).joinBlockedReasonOf(l10n), isNull);
    });

    test('JBR-02 a denied camera names the camera, not the confirmations', () {
      final String? reason = readiness(
        results: withFailure(
          ReadinessCheck.camera,
          CheckFailure.permissionDenied,
        ),
      ).joinBlockedReasonOf(l10n);

      expect(reason, l10n.vidReadinessBlockedBy(l10n.vidCheckCamera));
      expect(
        reason,
        isNot(l10n.vidReadinessPending),
        reason: 'this is the defect: both boxes are ticked, so asking for them is a lie',
      );
    });

    test('JBR-03 a denied microphone names the microphone', () {
      expect(
        readiness(
          results: withFailure(
            ReadinessCheck.microphone,
            CheckFailure.permissionDenied,
          ),
        ).joinBlockedReasonOf(l10n),
        l10n.vidReadinessBlockedBy(l10n.vidCheckMicrophone),
      );
    });

    test('JBR-04 being offline names the connection', () {
      expect(
        readiness(
          results: withFailure(
            ReadinessCheck.connection,
            CheckFailure.offline,
          ),
        ).joinBlockedReasonOf(l10n),
        l10n.vidReadinessBlockedBy(l10n.vidCheckConnection),
      );
    });

    test('JBR-05 a refused identity check names the identity check', () {
      expect(
        readiness(
          results: withFailure(
            ReadinessCheck.liveness,
            CheckFailure.livenessRefused,
          ),
        ).joinBlockedReasonOf(l10n),
        l10n.vidReadinessBlockedBy(l10n.vidCheckLiveness),
      );
    });

    test(
      'JBR-06 the confirmation sentence survives for the case it describes',
      () {
        expect(
          readiness(
            results: allPassing,
            selfView: false,
          ).joinBlockedReasonOf(l10n),
          l10n.vidReadinessPending,
        );
        expect(
          readiness(
            results: allPassing,
            audio: false,
          ).joinBlockedReasonOf(l10n),
          l10n.vidReadinessPending,
        );
      },
    );

    test('JBR-07 while the checks are still running, nothing is named', () {
      // Naming a failure that may not survive the next probe is worse than the general
      // line, so `isChecking` deliberately keeps the confirmation sentence.
      expect(
        readiness(
          results: const <CheckResult>[
            CheckResult(
              check: ReadinessCheck.camera,
              state: CheckState.checking,
            ),
          ],
        ).joinBlockedReasonOf(l10n),
        l10n.vidReadinessPending,
      );
      expect(
        readiness(results: const <CheckResult>[]).joinBlockedReasonOf(l10n),
        l10n.vidReadinessPending,
      );
    });

    test('JBR-08 with two blockers, the cheapest fix is named first', () {
      // A denied permission is one tap away; liveness is a whole flow. Ordering is by what
      // the user can act on, not by which probe finished first — so the list is built
      // liveness-first here deliberately, to prove the order is not incidental.
      final SessionReadiness both = readiness(
        results: <CheckResult>[
          const CheckResult(
            check: ReadinessCheck.liveness,
            state: CheckState.failed,
            failure: CheckFailure.livenessRefused,
          ),
          const CheckResult(
            check: ReadinessCheck.camera,
            state: CheckState.failed,
            failure: CheckFailure.permissionDenied,
          ),
          const CheckResult.passed(ReadinessCheck.microphone),
          const CheckResult.passed(ReadinessCheck.connection),
        ],
      );

      expect(both.blockingFailure?.check, ReadinessCheck.camera);
      expect(
        both.joinBlockedReasonOf(l10n),
        l10n.vidReadinessBlockedBy(l10n.vidCheckCamera),
      );
    });

    test('JBR-09 a warning is not a blocker and never becomes the reason', () {
      // Low battery warns; it must not block, and it must not be mistaken for the cause
      // when the real cause is the confirmations.
      final SessionReadiness lowBattery = readiness(
        results: <CheckResult>[
          const CheckResult.passed(ReadinessCheck.camera),
          const CheckResult.passed(ReadinessCheck.microphone),
          const CheckResult.passed(ReadinessCheck.connection),
          const CheckResult(
            check: ReadinessCheck.battery,
            state: CheckState.failed,
            failure: CheckFailure.batteryLow,
          ),
        ],
        selfView: false,
      );

      expect(lowBattery.blockingFailure, isNull);
      expect(lowBattery.joinBlockedReasonOf(l10n), l10n.vidReadinessPending);
    });
  });
}
