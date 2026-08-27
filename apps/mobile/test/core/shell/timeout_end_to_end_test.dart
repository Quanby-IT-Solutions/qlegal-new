import 'package:fake_async/fake_async.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';

import 'in_memory_secure_store.dart';

/// The Definition of Done's own sentence: "timed-step extension demonstrated end-to-end".
///
/// Not the service in isolation and not the dialog in isolation — a step that runs, warns
/// through the shell's own dialog, is extended by one tap, and whose typing survives the
/// expiry that happens when nobody taps anything.
void main() {
  Widget app(Widget child) => ProviderScope(
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(body: child),
    ),
  );

  group('FND6-T25 — the SF-23 journey, end to end', () {
    testWidgets('warn → one tap → more time, with the clock actually reset', (
      WidgetTester tester,
    ) async {
      late StepTimeout timeout;
      await tester.pumpWidget(
        app(_TimedStep(onCreated: (StepTimeout value) => timeout = value)),
      );
      await tester.pump();

      expect(timeout.phase, StepTimeoutPhase.running);
      expect(find.text('Do you need more time?'), findsNothing);

      // Nine minutes in: the warning is due, and the shell shows it.
      await tester.pump(const Duration(minutes: 9));
      await tester.pumpAndSettle();

      expect(timeout.phase, StepTimeoutPhase.warning);
      expect(find.text('Do you need more time?'), findsOneWidget);
      expect(find.text('I need more time'), findsOneWidget);

      // One tap. SF-23 asks for exactly this much effort.
      await tester.tap(find.text('I need more time'));
      await tester.pumpAndSettle();

      expect(find.text('Do you need more time?'), findsNothing);
      expect(timeout.phase, StepTimeoutPhase.running);
      expect(timeout.extensionCount, 1);

      // The moment the step would originally have expired passes uneventfully.
      await tester.pump(const Duration(minutes: 2));
      expect(timeout.phase, StepTimeoutPhase.running);

      await tester.pumpWidget(app(const SizedBox.shrink()));
      await tester.pumpAndSettle();
    });

    testWidgets(
      'dismissing the warning also buys time — no button costs anything',
      (WidgetTester tester) async {
        late StepTimeout timeout;
        await tester.pumpWidget(
          app(_TimedStep(onCreated: (StepTimeout value) => timeout = value)),
        );
        await tester.pump();
        await tester.pump(const Duration(minutes: 9));
        await tester.pumpAndSettle();

        await tester.tap(find.text("I'm still here"));
        await tester.pumpAndSettle();

        expect(timeout.phase, StepTimeoutPhase.running);
        expect(
          timeout.extensionCount,
          1,
          reason:
              'a warning whose second button loses the form turns a moment of inattention '
              'into a lost form',
        );

        await tester.pumpWidget(app(const SizedBox.shrink()));
        await tester.pumpAndSettle();
      },
    );
  });

  group('FND6-T26 — if nobody taps, the typing still survives (AC-A-09)', () {
    test(
      'the draft outlives the expiry, and the copy that promises it is true',
      () async {
        final InMemorySecureStore storage = InMemorySecureStore();
        final DraftStore drafts = DraftStore(storage);

        await drafts.save('onb_name', <String, String>{
          'firstName': 'Juan',
          'lastName': 'Dela Cruz',
        });

        fakeAsync((FakeAsync async) {
          final StepTimeout timeout = StepTimeout(
            duration: const Duration(minutes: 10),
          )..start();
          // Nobody is looking at the phone.
          async.elapse(const Duration(minutes: 30));
          expect(timeout.isExpired, isTrue);
          timeout.dispose();
        });

        expect(
          await drafts.read('onb_name'),
          <String, String>{'firstName': 'Juan', 'lastName': 'Dela Cruz'},
          reason:
              'the expired-state copy says "Everything you entered is still here"; a '
              'message the store cannot back up is worse than no message',
        );
      },
    );
  });
}

/// A screen with a timed step, wired the way a real one would be.
class _TimedStep extends StatefulWidget {
  const _TimedStep({required this.onCreated});

  final void Function(StepTimeout) onCreated;

  @override
  State<_TimedStep> createState() => _TimedStepState();
}

class _TimedStepState extends State<_TimedStep> {
  late final StepTimeout _timeout;
  bool _showing = false;

  @override
  void initState() {
    super.initState();
    _timeout = StepTimeout(
      duration: const Duration(minutes: 10),
      warnAfter: const Duration(minutes: 1),
    );
    _timeout.addListener(_onPhase);
    widget.onCreated(_timeout);
    _timeout.start();
  }

  void _onPhase() {
    if (_timeout.phase != StepTimeoutPhase.warning || _showing) return;
    _showing = true;
    QTimeoutWarning.show(
      context,
      onExtend: () => _timeout.extend(),
    ).whenComplete(() => _showing = false);
  }

  @override
  void dispose() {
    _timeout.removeListener(_onPhase);
    _timeout.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => const SizedBox.expand();
}
