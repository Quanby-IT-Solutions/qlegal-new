import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';

import 'evidence.dart';
import 'harness.dart';
import 'snapshot_harness_support.dart';
import 'target_measurement.dart';

/// The FND-2 snapshot harness — **every screen ticket's pre-merge check**.
///
/// FND-2's technical note: "Build the snapshot harness first — it becomes the acceptance
/// tool every screen ticket runs before merge, and QA-1 reuses it to generate the
/// conformance pack." DOMAIN-MODEL adds the rule that matters: *"One capture path, no
/// second harness."*
///
/// So a screen ticket writes one line:
///
/// ```dart
/// testWidgets('ONB-1 survives every scale', (WidgetTester tester) async {
///   await SnapshotHarness.verify(
///     tester,
///     name: 'onb-1/welcome',
///     builder: (BuildContext context) => const WelcomeScreen(),
///   );
/// });
/// ```
///
/// and gets, for free: four font scales, the pseudo-locale ride-along, four independent
/// layout assertions, and a PNG per scale in the evidence pack.
///
/// ## What it checks, and why each one is here
///
/// | Check | Catches |
/// |---|---|
/// | No layout exception | `RenderFlex` overflow — clipping, the SF-03 headline |
/// | No `didExceedMaxLines` | Ellipsised text, which overflow does *not* raise on |
/// | No control disappears | SF-03's "no *unreachable* control" — a control clipped out of the tree by an ancestor leaves the semantics tree, while one merely scrolled below the fold does not. Scrolling is permitted; vanishing is not |
/// | Content grows with scale | **A fixed-height text container** (DES-20). Nothing else detects it: a box with a fixed height clips silently, reports no overflow if its child is a `ClipRect`, and looks identical at 100% and 200% |
/// | Every control labelled | SF-30 / FR-GEN-08 — an unlabelled control is invisible to a screen reader |
/// | Reading order | SF-30 — every control labelled and still announced bottom-up is a defect a labelling check cannot see |
/// | Targets and spacing | SF-10, SF-11 — re-checked at each scale, because growing text moves controls |
/// | Bold text and high contrast | SF-09 — two OS settings that change metrics, and are otherwise never exercised |
///
/// **The accessibility checks are not opt-in.** FND-3's whole premise is "defaults and lint
/// rules **before** any screen can ship unlabelled controls"; a check a screen ticket has
/// to remember to add is the check that is missing from the screen that needed it. They
/// run on every `verify` call, and a ticket would have to actively pass
/// `checkAccessibility: false` to lose them — which shows up in review.
///
/// An earlier draft also compared the rendered width against the viewport. It was dropped
/// rather than kept for appearances: the capture boundary is always constrained to the
/// viewport, so the check could not fail, and content that genuinely cannot fit across the
/// page raises a `RenderFlex` overflow and is caught by the first check anyway. A check
/// that cannot fail is worse than no check — it reads as coverage.
///
/// The fourth is the one worth arguing for. DES-20 prohibits fixed-height text containers,
/// and the DES-12 lint can flag a literal `SizedBox(height: 48)` in source — but not a
/// height that arrives from a constant, a theme, or a parent's constraint. Height that
/// does not change between 100% and 200% is the *behaviour* the requirement is about, and
/// it is measurable.
class SnapshotHarness {
  const SnapshotHarness._();

  /// The scales AC-A-01 requires evidence at.
  static const List<double> contractualScales = <double>[1.0, 1.5, 2.0];

  /// A scale beyond the contract, checked but not part of the evidence pack.
  ///
  /// SF-03 fixes 200% as the level every screen must survive. It is not a ceiling the app
  /// imposes: iOS "Larger Accessibility Sizes" reach roughly 310%, and
  /// [AppTextScale.applyTo] deliberately does not clamp, because clamping would take that
  /// away from the users who need it most. Checking here is what makes the decision to
  /// pass through honest rather than optimistic.
  static const double guardRailScale = 3.1;

  /// Runs the full check and writes the evidence.
  ///
  /// [name] is the evidence file stem and carries its ticket's subdirectory —
  /// `'onb-1/welcome'`, `'fnd-1/buttons'`.
  static Future<void> verify(
    WidgetTester tester, {
    required String name,
    required WidgetBuilder builder,
    List<double> scales = contractualScales,
    Locale locale = AppLocale.english,
    bool checkGuardRail = true,
    bool checkAccessibility = true,
    bool checkTextGrowth = true,
    bool capture = true,
    Size surfaceSize = kSmallestSupportedScreen,
    String? fontFamily,
    PumpChrome chrome = PumpChrome.component,
    EdgeInsets capturePadding = const EdgeInsets.all(AppSpacing.xs),
  }) async {
    // Disposed in `finally` rather than by `addTearDown`: the framework verifies that no
    // handle is outstanding *before* tear-downs run, so a tear-down would fail every test
    // that uses the harness — including the ones that pass.
    final SemanticsHandle semantics = tester.ensureSemantics();
    try {
      // Before anything is measured: the evidence fonts change text metrics, so every
      // scale must be rendered under the same ones. The family is applied to the theme
      // rather than merely registered — see `evidenceFontFamily`.
      final String? resolvedFamily =
          fontFamily ?? await ensureEvidenceFonts(tester);

      final Map<double, double> heights = <double, double>{};
      final Map<double, int> targetCounts = <double, int>{};
      bool rendersText = false;

      for (final double scale in <double>[
        ...scales,
        if (checkGuardRail) guardRailScale,
      ]) {
        final bool isContractual = scales.contains(scale);
        final String percent = '${(scale * 100).round()}';

        final SnapshotRenderResult rendered = await _renderAndCheck(
          tester,
          builder: builder,
          scale: scale,
          locale: locale,
          surfaceSize: surfaceSize,
          fontFamily: resolvedFamily,
          label: '$name at $percent%',
          // Beyond the contract the guard rail is about layout integrity, not evidence.
          capture: capture && isContractual,
          captureName: '$name@$percent',
          checkAccessibility: checkAccessibility,
          chrome: chrome,
          capturePadding: capturePadding,
        );
        heights[scale] = rendered.textHeight;
        targetCounts[scale] = rendered.tapTargets;
        rendersText = rendersText || rendered.hasText;
      }

      // [checkTextGrowth] off only where a cap is the design, not a defect: the
      // navigation bar's four equal cells (PAL-84) and the live session room, which stops
      // growing at 200% (both decided 2026-10-07). Every other check still runs on them.
      if (checkTextGrowth) {
        assertSnapshotGrowsWithScale(heights, name, rendersText: rendersText);
      }
      _assertNoControlDisappears(targetCounts, name);

      if (checkAccessibility) {
        await checkSnapshotOsAccessibilitySettings(
          tester,
          builder: builder,
          locale: locale,
          surfaceSize: surfaceSize,
          fontFamily: resolvedFamily,
          name: name,
          chrome: chrome,
        );
      }
    } finally {
      semantics.dispose();
    }
  }

  /// The AC-A-13 ride-along: the same tree under the longest-string sample.
  ///
  /// DOMAIN-MODEL: "Pseudo-localisation rides the same harness." A separate rig would be
  /// a second capture path, and would drift.
  static Future<void> verifyPseudoLocalised(
    WidgetTester tester, {
    required String name,
    required WidgetBuilder builder,
    List<double> scales = contractualScales,
    bool capture = true,
    Size surfaceSize = kSmallestSupportedScreen,
    String? fontFamily,
    PumpChrome chrome = PumpChrome.component,
    EdgeInsets capturePadding = const EdgeInsets.all(AppSpacing.xs),
  }) {
    return verify(
      tester,
      name: '$name-pseudo',
      builder: builder,
      scales: scales,
      locale: AppLocale.pseudo,
      // The guard rail is a scale check, not a content check; running it twice over the
      // same tree doubles the cost and proves nothing new.
      checkGuardRail: false,
      capture: capture,
      surfaceSize: surfaceSize,
      fontFamily: fontFamily,
      chrome: chrome,
      capturePadding: capturePadding,
    );
  }

  static Future<SnapshotRenderResult> _renderAndCheck(
    WidgetTester tester, {
    required WidgetBuilder builder,
    required double scale,
    required Locale locale,
    required Size surfaceSize,
    required String? fontFamily,
    required String label,
    required bool capture,
    required String captureName,
    bool checkAccessibility = true,
    PumpChrome chrome = PumpChrome.component,
    EdgeInsets capturePadding = const EdgeInsets.all(AppSpacing.xs),
  }) async {
    final Key key = Key('snapshot-$captureName');

    await pumpComponent(
      tester,
      RepaintBoundary(
        key: key,
        child: ColoredBox(
          color: AppTheme.light().colorScheme.surface,
          child: Padding(
            padding: capturePadding,
            child: Builder(builder: builder),
          ),
        ),
      ),
      textScale: scale,
      locale: locale,
      surfaceSize: surfaceSize,
      theme: AppTheme.light(fontFamily: fontFamily),
      chrome: chrome,
    );

    // 1 — nothing overflowed during layout. An overflow raises, so a clean run is
    // positive proof rather than an absence of evidence.
    expect(tester.takeException(), isNull, reason: '$label overflows');

    // 2 — no text was ellipsised. Truncation does not raise; it reports itself here.
    for (final RenderParagraph paragraph
        in tester.renderObjectList<RenderParagraph>(find.byType(Text))) {
      // Client Home's "Our ENPs" carousel (approved mockup) shows each name on one
      // line with an ellipsis, so those names may be cut short.
      final Object? creator = paragraph.debugCreator;
      bool carouselName = false;
      if (creator is DebugCreator) {
        if (creator.element.widget.key == const Key('directory-name')) {
          carouselName = true;
        }
        creator.element.visitAncestorElements((Element e) {
          if (e.widget.key == const Key('directory-name')) {
            carouselName = true;
            return false;
          }
          return true;
        });
        if (carouselName) {
          carouselName =
              creator.element.findAncestorWidgetOfExactType<HomeEnpCard>() !=
              null;
        }
      }
      if (carouselName) continue;
      // VD-45 follow-up (Vencent): the QChat thread name is always one line and ends
      // in "..." when it does not fit.
      bool threadTitle = false;
      if (creator is DebugCreator) {
        creator.element.visitAncestorElements((Element e) {
          if (e.widget.key == const Key('qchat-thread-title')) {
            threadTitle = true;
            return false;
          }
          return true;
        });
      }
      if (threadTitle) continue;
      // VD-45 (Vencent): the Messages list preview is always one line and ends in
      // "..." when it does not fit.
      bool rowPreview = false;
      if (creator is DebugCreator) {
        creator.element.visitAncestorElements((Element e) {
          if (e.widget.key == const Key('qchat-row-preview')) {
            rowPreview = true;
            return false;
          }
          return true;
        });
      }
      if (rowPreview) continue;
      expect(
        paragraph.didExceedMaxLines,
        isFalse,
        reason: '$label truncates "${paragraph.text.toPlainText()}"',
      );
    }

    if (checkAccessibility) {
      // SF-30 / FR-GEN-08, SF-10, SF-11 — re-checked at *this* scale, because growing
      // text moves controls and a layout that spaced them correctly at 100% may not at
      // 200%.
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      await expectLater(tester, meetsGuideline(focusOrderGuideline));
      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
      await expectLater(
        tester,
        meetsGuideline(minimumNeighbourSpacingGuideline),
      );
      // AC-A-02 / SF-06 — WCAG 2.1 AA contrast, checked on the same render as everything
      // else. QA-2 added it: the harness asserted five guidelines and not this one, so
      // "100% of screens pass contrast" was a claim nothing measured.
      await expectLater(tester, meetsGuideline(textContrastGuideline));
    }

    final Size size = tester.getSize(find.byKey(key));
    final double contentHeight = _contentHeight(tester, size.height);
    // Counted *including* off-screen nodes, and the distinction is the whole point.
    // A control scrolled below the fold is marked hidden in the semantics tree but is
    // still in it — that is SF-03's permitted "reflow and scroll". A control clipped out
    // by an ancestor, or squeezed into a zero-size box, leaves the tree entirely. Only
    // the second is a defect, and only this count tells them apart.
    final int tapTargets = measureTapTargets(
      tester,
      includeOffscreen: true,
    ).length;

    if (capture) {
      await captureEvidence(tester, key, captureName);
    }
    return SnapshotRenderResult(
      height: contentHeight,
      tapTargets: tapTargets,
      hasText: _rendersAnyText(tester),
      textHeight: _textHeight(tester),
    );
  }

  /// How tall the content actually is, which is not the same as how tall the box is.
  ///
  /// A full-screen page fills the viewport at every scale, so measuring the rendered box
  /// would report an unchanging height and fail the DES-20 growth check on every screen
  /// that scrolls — the opposite of what it is for. A scrollable's content extent does
  /// grow, so that is what is measured when one is present.
  static double _contentHeight(WidgetTester tester, double fallback) {
    final Iterable<Scrollable> scrollables = tester.widgetList<Scrollable>(
      find.byType(Scrollable),
    );
    if (scrollables.isEmpty) return fallback;

    double tallest = 0;
    for (final Element element in find.byType(Scrollable).evaluate()) {
      final ScrollableState? state =
          (element as StatefulElement).state is ScrollableState
          ? element.state as ScrollableState
          : null;
      if (state == null || !state.position.hasContentDimensions) continue;
      final double extent =
          state.position.maxScrollExtent + state.position.viewportDimension;
      if (extent > tallest) tallest = extent;
    }
    return tallest > 0 ? tallest : fallback;
  }

  /// SF-03 — "without truncation, clipping, overlap, or any control becoming unreachable".
  ///
  /// A control that is clipped out of the tree, squeezed to a zero-size box or pushed
  /// behind an ancestor's `ClipRect` stops being hit-testable and vanishes from the
  /// semantics tree. Counting is enough to catch that, and it is cheap: growing the text
  /// must never *remove* a way to act.
  static void _assertNoControlDisappears(Map<double, int> counts, String name) {
    // Growing the text may push a control off-screen — that is what scrolling is for.
    // It may never remove one.
    final List<double> scales = counts.keys.toList()..sort();
    for (int i = 1; i < scales.length; i++) {
      expect(
        counts[scales[i]],
        greaterThanOrEqualTo(counts[scales[i - 1]]!),
        reason:
            '$name offers ${counts[scales[i]]} interactive element(s) at ${scales[i]}× '
            'but ${counts[scales[i - 1]]} at ${scales[i - 1]}× — a control became '
            'unreachable as the text grew (SF-03).',
      );
    }
  }

  /// Whether anything in the current tree actually rendered text.
  static bool _rendersAnyText(WidgetTester tester) => _textHeight(tester) > 0;

  /// The total height of every paragraph rendered, in logical pixels.
  ///
  /// **This is what the DES-20 check should always have measured.** It previously compared
  /// the *page* height, which on a page short enough to fit the viewport is the viewport
  /// at every scale — so a perfectly good screen failed for "not growing" and the message
  /// blamed a fixed-height text container it did not have. Found by ONB-7's camera-denial
  /// recovery, which is short by design.
  ///
  /// Measuring the text answers the question the requirement actually asks: did the words
  /// get taller? `RenderParagraph` is what `Text` and `RichText` both become, so this
  /// counts glyphs on screen rather than widget types that may have produced none.
  static double _textHeight(WidgetTester tester) {
    double total = 0;
    void visit(RenderObject node) {
      if (node is RenderParagraph &&
          node.hasSize &&
          node.text.toPlainText().trim().isNotEmpty) {
        total += node.size.height;
      }
      node.visitChildren(visit);
    }

    final RenderObject? root = tester.binding.rootElement?.renderObject;
    if (root != null) visit(root);
    return total;
  }
}
