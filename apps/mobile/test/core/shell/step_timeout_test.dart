import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/shell.dart';

import 'in_memory_secure_store.dart';

/// SF-23 and AC-A-09 — warn before expiry, extend in one tap, keep the data either way.
void main() {
  group('FND6-T08 — the five-minute floor is refused, not documented', () {
    test('anything shorter than five minutes does not construct', () {
      for (final Duration tooShort in <Duration>[
        Duration.zero,
        const Duration(seconds: 30),
        const Duration(minutes: 2),
        const Duration(minutes: 4, seconds: 59),
      ]) {
        expect(
          () => StepTimeout(duration: tooShort),
          throwsA(isA<AssertionError>()),
          reason: '$tooShort violates SF-23',
        );
      }
    });

    test('exactly five minutes is allowed — the floor is inclusive', () {
      expect(
        () => StepTimeout(duration: kMinimumStepTimeout).dispose(),
        returnsNormally,
      );
    });

    test('a warning at or after expiry is refused — that is not a warning', () {
      expect(
        () => StepTimeout(
          duration: const Duration(minutes: 10),
          warnAfter: const Duration(minutes: 10),
        ),
        throwsA(isA<AssertionError>()),
      );
      expect(
        () => StepTimeout(
          duration: const Duration(minutes: 10),
          warnAfter: const Duration(minutes: 20),
        ),
        throwsA(isA<AssertionError>()),
      );
    });
  });

  group(
    'FND6-T09 — the warning arrives before expiry, and extending resets it',
    () {
      test(
        'running → warning → expired, in that order and at those moments',
        () {
          fakeAsync((FakeAsync async) {
            final StepTimeout timeout = StepTimeout(
              duration: const Duration(minutes: 10),
              warnAfter: const Duration(minutes: 1),
            )..start();

            expect(timeout.phase, StepTimeoutPhase.running);

            async.elapse(const Duration(minutes: 8, seconds: 59));
            expect(timeout.phase, StepTimeoutPhase.running);

            async.elapse(const Duration(seconds: 2));
            expect(timeout.phase, StepTimeoutPhase.warning);

            async.elapse(const Duration(minutes: 1));
            expect(timeout.phase, StepTimeoutPhase.expired);

            timeout.dispose();
          });
        },
      );

      test('one tap buys the full duration again', () {
        fakeAsync((FakeAsync async) {
          final StepTimeout timeout = StepTimeout(
            duration: const Duration(minutes: 10),
            warnAfter: const Duration(minutes: 1),
          )..start();

          async.elapse(const Duration(minutes: 9, seconds: 30));
          expect(timeout.phase, StepTimeoutPhase.warning);

          expect(timeout.extend(), isTrue);
          expect(timeout.phase, StepTimeoutPhase.running);
          expect(timeout.extensionCount, 1);

          // The original expiry moment passes with nothing happening.
          async.elapse(const Duration(minutes: 1));
          expect(timeout.phase, StepTimeoutPhase.running);

          async.elapse(const Duration(minutes: 8));
          expect(timeout.phase, StepTimeoutPhase.warning);

          timeout.dispose();
        });
      });

      test('extending an expired step is refused, not silently revived', () {
        fakeAsync((FakeAsync async) {
          final StepTimeout timeout = StepTimeout(
            duration: const Duration(minutes: 5),
          )..start();

          async.elapse(const Duration(minutes: 6));
          expect(timeout.isExpired, isTrue);

          expect(
            timeout.extend(),
            isFalse,
            reason:
                'reviving here would leave the screen and the session disagreeing about '
                'whether the user is still authenticated',
          );
          expect(timeout.phase, StepTimeoutPhase.expired);

          timeout.dispose();
        });
      });

      test('there is no cap on extensions — reading slowly is not a fault', () {
        fakeAsync((FakeAsync async) {
          final StepTimeout timeout = StepTimeout(
            duration: const Duration(minutes: 5),
          )..start();

          for (int i = 0; i < 20; i++) {
            async.elapse(const Duration(minutes: 4));
            expect(timeout.extend(), isTrue);
          }
          expect(timeout.extensionCount, 20);
          expect(timeout.isExpired, isFalse);

          timeout.dispose();
        });
      });

      test('completing in time stops the clock', () {
        fakeAsync((FakeAsync async) {
          final StepTimeout timeout = StepTimeout(
            duration: const Duration(minutes: 5),
          )..start();

          timeout.complete();
          async.elapse(const Duration(hours: 1));

          expect(timeout.phase, StepTimeoutPhase.running);
          timeout.dispose();
        });
      });

      test(
        'disposing cancels the timers rather than firing into a dead object',
        () {
          fakeAsync((FakeAsync async) {
            StepTimeout(duration: const Duration(minutes: 5))
              ..start()
              ..dispose();
            async.elapse(const Duration(hours: 1));
            // No exception: notifyListeners on a disposed ChangeNotifier throws, so reaching
            // here is the assertion.
          });
        },
      );
    },
  );

  group('FND6-T10 — entered data survives expiry (AC-A-09)', () {
    test('the draft is still readable after the step has expired', () async {
      final DraftStore drafts = DraftStore(InMemorySecureStore());

      await drafts.save('onb_name', <String, String>{
        'firstName': 'Juan',
        'lastName': 'Dela Cruz',
      });

      fakeAsync((FakeAsync async) {
        final StepTimeout timeout = StepTimeout(
          duration: const Duration(minutes: 5),
        )..start();
        async.elapse(const Duration(minutes: 6));
        expect(timeout.isExpired, isTrue);
        timeout.dispose();
      });

      expect(await drafts.read('onb_name'), <String, String>{
        'firstName': 'Juan',
        'lastName': 'Dela Cruz',
      });
    });
  });
}
