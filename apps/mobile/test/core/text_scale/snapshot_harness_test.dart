import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/snapshot_harness.dart';

/// The harness itself (SF-03, AC-A-01).
///
/// The harness is the acceptance tool every screen ticket runs before merge, so its own
/// failure modes have to be pinned. A rig that passes everything looks exactly like a
/// codebase with no layout defects, and the difference only shows up at QA-2.
void main() {
  Widget wellBehaved(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    mainAxisSize: MainAxisSize.min,
    children: <Widget>[
      Text(
        'A heading that wraps rather than clipping',
        style: Theme.of(context).textTheme.headlineSmall,
      ),
      const SizedBox(height: AppSpacing.md),
      const Text(
        'Body copy long enough to reflow at 200% font scale on the smallest supported '
        'screen, which is what the harness is for.',
      ),
      const SizedBox(height: AppSpacing.md),
      QButton.primary(label: 'Continue', onPressed: _noop),
    ],
  );

  group('a well-behaved screen passes', () {
    testWidgets('all contractual scales, plus the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-2/harness-self-check',
        builder: wellBehaved,
      );
    });

    testWidgets('and under the pseudo-locale', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'fnd-2/harness-self-check',
        builder: wellBehaved,
      );
    });
  });

  // ── Negative proofs ───────────────────────────────────────────────────────
  //
  // Each of the four checks is run against a layout built to break it. Without these the
  // harness is only known to be silent.
  group('the harness actually catches things', () {
    testWidgets('a fixed-height text container fails the DES-20 growth check', (
      WidgetTester tester,
    ) async {
      // The defect nothing else detects: the box is the same height at 100% and 200%, so
      // the text inside it is clipped without ever raising an overflow.
      await expectLater(
        () => SnapshotHarness.verify(
          tester,
          name: 'fnd-2/negative-fixed-height',
          builder: (BuildContext context) => const SizedBox(
            height: 40,
            child: ClipRect(
              child: Text('Text in a box that will not grow with the scale'),
            ),
          ),
          capture: false,
          checkGuardRail: false,
        ),
        throwsA(isA<TestFailure>()),
      );
    });

    testWidgets('truncated text fails, even though it does not overflow', (
      WidgetTester tester,
    ) async {
      await expectLater(
        () => SnapshotHarness.verify(
          tester,
          name: 'fnd-2/negative-truncated',
          builder: (BuildContext context) => const Text(
            'A single line that is far too long to fit and has been told to ellipsise '
            'itself rather than wrap, which raises no exception at all.',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
          capture: false,
          checkGuardRail: false,
        ),
        throwsA(isA<TestFailure>()),
      );
    });

    testWidgets('an overflowing row fails', (WidgetTester tester) async {
      await expectLater(
        () => SnapshotHarness.verify(
          tester,
          name: 'fnd-2/negative-overflow',
          builder: (BuildContext context) => const Row(
            children: <Widget>[
              Text('A row of unflexible text'),
              Text('beside more unflexible text'),
              Text('that cannot possibly fit across the viewport'),
            ],
          ),
          capture: false,
          checkGuardRail: false,
        ),
        throwsA(isA<TestFailure>()),
      );
    });

    testWidgets('an unlabelled control fails the SF-30 check', (
      WidgetTester tester,
    ) async {
      // FND-3 folded the accessibility guidelines into the harness so a screen ticket
      // cannot ship without them. This is the proof they are actually running: the
      // layout is otherwise perfect, and the missing label alone fails it.
      await expectLater(
        () => SnapshotHarness.verify(
          tester,
          name: 'fnd-3/negative-unlabelled',
          builder: (BuildContext context) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              const Text('A screen with one unlabelled control on it.'),
              const SizedBox(height: AppSpacing.md),
              GestureDetector(
                onTap: _noop,
                child: const SizedBox(
                  width: AppSizing.minTouchTarget,
                  height: AppSizing.minTouchTarget,
                ),
              ),
            ],
          ),
          capture: false,
          checkGuardRail: false,
        ),
        throwsA(isA<TestFailure>()),
      );
    });

    testWidgets('a control that vanishes as the text grows fails', (
      WidgetTester tester,
    ) async {
      // SF-03's "no unreachable control": the button fits at 100% and is clipped out of
      // the tree at 150%, so it stops being hit-testable. Nothing overflows — the
      // ClipRect sees to that — and no text is truncated. Only the count moves.
      await expectLater(
        () => SnapshotHarness.verify(
          tester,
          name: 'fnd-2/negative-vanishing-control',
          builder: (BuildContext context) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              const Text(
                'A heading that grows with the scale and pushes the action out of the '
                'clipped region below it.',
              ),
              SizedBox(
                height: 200 / MediaQuery.textScalerOf(context).scale(1),
                child: ClipRect(
                  child: OverflowBox(
                    maxHeight: 400,
                    alignment: Alignment.topCenter,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        const SizedBox(height: 180),
                        QButton.primary(label: 'Continue', onPressed: _noop),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
          capture: false,
          checkGuardRail: false,
        ),
        throwsA(isA<TestFailure>()),
      );
    });
  });
}

void _noop() {}
