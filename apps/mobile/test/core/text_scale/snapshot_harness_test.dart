import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/evidence.dart';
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

  // ── The contrast guideline's own false positive (PAL-6 F3, 7a01be15) ─────────
  //
  // The SDK's `MinimumTextContrastGuideline` samples a text node's own UNCLIPPED
  // paint bounds against the rendered frame. A row whose box straddles an
  // ancestor clip — a scroll viewport's edge, here stood in for by a plain
  // `ClipRect` — is still `hitTestable` at its centre, so the guideline samples
  // part of its "background" from whatever is actually painted past the clip
  // (the dark strip below, standing in for `booking_quote_screen.dart`'s pinned
  // action area), not from the row's real white background. That corrupted
  // sample is what reported 1.10 against a required 4.5 on the VAT row.
  // `ClippedTextAwareContrastGuideline` is the fix; these pin its two required
  // properties directly, without going through a whole screen.
  group('the contrast guideline ignores ancestor clips, and the fix for it', () {
    // A thin 6-logical-pixel slice, centred on a line of black-on-white text,
    // inside a `ClipRect`. The slice deliberately straddles the text's own
    // centre so `find.text(...).hitTestable()` still finds it (hit-testing uses
    // the node's own unclipped centre point — see
    // `flutter_test/lib/src/finders.dart`, `_HitTestableWidgetFinder.filter`).
    // Almost all of the text's own (inflated) paint bounds is therefore clipped
    // away, and paints over a `0xFF999999` strip instead of the row's real white
    // background.
    //
    // **Must render with a real font**, not `flutter test`'s placeholder (a
    // solid filled square per glyph — see `ensureEvidenceFonts`'s doc comment).
    // The false positive depends on how much of the thin slice is glyph ink
    // versus background, which the placeholder's solid blocks get wrong; confirmed
    // empirically to reproduce (STOCK guideline: 2.85 against the 4.5 required)
    // only once real Roboto metrics are in play, which is what every actual
    // screen ticket renders with anyway.
    WidgetBuilder clippedRow(String? fontFamily) =>
        (BuildContext context) => SizedBox(
          height: 40,
          width: 200,
          child: Stack(
            children: <Widget>[
              const Positioned.fill(
                child: ColoredBox(color: Color(0xFF999999)),
              ),
              Positioned(
                top: 17,
                height: 6,
                left: 0,
                right: 0,
                child: ClipRect(
                  child: OverflowBox(
                    alignment: Alignment.center,
                    minHeight: 0,
                    maxHeight: double.infinity,
                    child: ColoredBox(
                      color: Colors.white,
                      child: Center(
                        child: Text(
                          'Clipped row',
                          style: TextStyle(
                            color: Colors.black,
                            fontSize: 14,
                            fontFamily: fontFamily,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        );

    testWidgets('a text row clipped by an ancestor is skipped', (
      WidgetTester tester,
    ) async {
      // `finally`, not `addTearDown` — see `SnapshotHarness.verify`'s own comment
      // on why: the framework verifies no handle is outstanding *before*
      // tear-downs run, so an `addTearDown` fails every test that uses it.
      final SemanticsHandle handle = tester.ensureSemantics();
      try {
        final String? fontFamily = await ensureEvidenceFonts(tester);
        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(body: Builder(builder: clippedRow(fontFamily))),
          ),
        );
        await tester.pumpAndSettle();

        final Evaluation result = await ClippedTextAwareContrastGuideline()
            .evaluate(tester);
        expect(result.passed, isTrue, reason: result.reason);
      } finally {
        handle.dispose();
      }
    });

    testWidgets(
      'the same row fails the STOCK guideline — proves this is a real bug, '
      'not a change in what counts as a pass',
      (WidgetTester tester) async {
        final SemanticsHandle handle = tester.ensureSemantics();
        try {
          final String? fontFamily = await ensureEvidenceFonts(tester);
          await tester.pumpWidget(
            MaterialApp(
              home: Scaffold(body: Builder(builder: clippedRow(fontFamily))),
            ),
          );
          await tester.pumpAndSettle();

          final Evaluation result = await const MinimumTextContrastGuideline()
              .evaluate(tester);
          expect(result.passed, isFalse);
        } finally {
          handle.dispose();
        }
      },
    );

    testWidgets(
      'a fully visible low-contrast text is still reported — real failures '
      'survive the fix',
      (WidgetTester tester) async {
        final SemanticsHandle handle = tester.ensureSemantics();
        try {
          final String? fontFamily = await ensureEvidenceFonts(tester);
          await tester.pumpWidget(
            MaterialApp(
              home: Scaffold(
                body: ColoredBox(
                  color: Colors.white,
                  child: Text(
                    'Fully visible low contrast',
                    style: TextStyle(
                      color: const Color(0xFFCCCCCC),
                      fontSize: 14,
                      fontFamily: fontFamily,
                    ),
                  ),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();

          final Evaluation result = await ClippedTextAwareContrastGuideline()
              .evaluate(tester);
          expect(result.passed, isFalse);
        } finally {
          handle.dispose();
        }
      },
    );

    testWidgets(
      'low-contrast text fully inside a clip, within 4px of its edge, is still '
      'reported — the inflated sampling rect is not what decides "clipped"',
      (WidgetTester tester) async {
        final SemanticsHandle handle = tester.ensureSemantics();
        try {
          final String? fontFamily = await ensureEvidenceFonts(tester);
          // The text sits 2px inside the ClipRect's top-left, so it is wholly
          // visible, but the guideline's 4px-inflated rect crosses the edge.
          await tester.pumpWidget(
            MaterialApp(
              home: Scaffold(
                body: Align(
                  alignment: Alignment.topLeft,
                  child: ClipRect(
                    child: ColoredBox(
                      color: Colors.white,
                      child: Padding(
                        padding: const EdgeInsets.all(2),
                        child: Text(
                          'Near the edge, low contrast',
                          style: TextStyle(
                            color: const Color(0xFFCCCCCC),
                            fontSize: 14,
                            fontFamily: fontFamily,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();

          final Evaluation result = await ClippedTextAwareContrastGuideline()
              .evaluate(tester);
          expect(result.passed, isFalse);
        } finally {
          handle.dispose();
        }
      },
    );
  });
}

void _noop() {}
