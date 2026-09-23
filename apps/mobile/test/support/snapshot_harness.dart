import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';

import 'evidence.dart';
import 'harness.dart';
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
    bool capture = true,
    Size surfaceSize = kSmallestSupportedScreen,
    String? fontFamily,
    PumpChrome chrome = PumpChrome.component,
    Future<void> Function(WidgetTester tester)? beforeCapture,
    String? shellLocation,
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

        final _Rendered rendered = await _renderAndCheck(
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
          beforeCapture: beforeCapture,
          shellLocation: shellLocation,
        );
        heights[scale] = rendered.textHeight;
        targetCounts[scale] = rendered.tapTargets;
        rendersText = rendersText || rendered.hasText;
      }

      _assertGrowsWithScale(heights, name, rendersText: rendersText);
      _assertNoControlDisappears(targetCounts, name);

      if (checkAccessibility) {
        await _checkOsAccessibilitySettings(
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
    Future<void> Function(WidgetTester tester)? beforeCapture,
    String? shellLocation,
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
      beforeCapture: beforeCapture,
      shellLocation: shellLocation,
    );
  }

  static Future<_Rendered> _renderAndCheck(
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
    Future<void> Function(WidgetTester tester)? beforeCapture,
    String? shellLocation,
  }) async {
    final Key key = Key('snapshot-$captureName');

    await pumpComponent(
      tester,
      RepaintBoundary(
        key: key,
        child: ColoredBox(
          color: AppTheme.light().colorScheme.surface,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.xs),
            child: Builder(builder: builder),
          ),
        ),
      ),
      textScale: scale,
      locale: locale,
      surfaceSize: surfaceSize,
      theme: AppTheme.light(fontFamily: fontFamily),
      chrome: chrome,
      shellLocation: shellLocation,
    );

    // 1 — nothing overflowed during layout. An overflow raises, so a clean run is
    // positive proof rather than an absence of evidence.
    expect(tester.takeException(), isNull, reason: '$label overflows');

    // 2 — no text was ellipsised. Truncation does not raise; it reports itself here.
    for (final RenderParagraph paragraph
        in tester.renderObjectList<RenderParagraph>(find.byType(Text))) {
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
      //
      // Not the SDK's bare `textContrastGuideline`: see [ClippedTextAwareContrastGuideline]
      // for why a fresh instance runs here instead.
      await expectLater(
        tester,
        meetsGuideline(ClippedTextAwareContrastGuideline()),
      );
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
      // **Runs after every check and only when capturing**, so a scrolled capture cannot
      // change what was verified: overflow, truncation and the tap-target count are all
      // taken from the untouched first layout above.
      //
      // Needed because the capture is now the viewport (`kViewportBoundaryKey`), so
      // anything below the fold is evidenced by scrolling to it rather than by rendering
      // the whole scroll extent into one very tall strip.
      if (beforeCapture != null) await beforeCapture(tester);
      // The viewport, not the inner measuring boundary — see `kViewportBoundaryKey`.
      await captureEvidence(tester, kViewportBoundaryKey, captureName);
    }
    return _Rendered(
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

  /// DES-20 — no fixed-height text containers, measured rather than linted.
  ///
  /// Content that renders at the same height at 100% and 200% is content whose height
  /// does not come from its text. That is either a fixed-height container or clipped
  /// text, and both are defects.
  ///
  /// **Skipped when the tree renders no text**, which is not a loophole but the
  /// requirement read correctly: DES-20 is about text containers, and a brand mark or a
  /// divider that grew with the user's font preference would be a defect of its own — at
  /// 200% a scaling logo steals the room the copy needs. This was previously documented
  /// as a caveat ("the harness is a screen-level tool"), which put the burden on every
  /// future caller of an image-only component to know to disable the check. Detecting it
  /// is the same rule with nobody to remember it.
  static void _assertGrowsWithScale(
    Map<double, double> heights,
    String name, {
    required bool rendersText,
  }) {
    if (!rendersText) return;
    final List<double> scales = heights.keys.toList()..sort();
    for (int i = 1; i < scales.length; i++) {
      final double smaller = heights[scales[i - 1]]!;
      final double larger = heights[scales[i]]!;
      expect(
        larger,
        greaterThan(smaller),
        reason:
            '$name renders ${larger.toStringAsFixed(1)}dp of text at ${scales[i]}× and '
            '${smaller.toStringAsFixed(1)}dp at ${scales[i - 1]}× — it did not grow with '
            'the text, which means a fixed-height text container or clipped text (DES-20).',
      );
    }
  }
}

/// SF-09 — the OS bold-text and increased-contrast settings.
///
/// Both change text metrics, and neither is exercised by any other pass. Bold text is the
/// one that bites: it makes every glyph wider without changing the font size, so a line
/// that fitted at 200% can stop fitting with no scale change at all.
///
/// Checked at 200%, where the margin is thinnest, rather than at every scale — the
/// failure mode is width, and 200% is where width is scarcest.
Future<void> _checkOsAccessibilitySettings(
  WidgetTester tester, {
  required WidgetBuilder builder,
  required Locale locale,
  required Size surfaceSize,
  required String? fontFamily,
  required String name,
  required PumpChrome chrome,
}) async {
  for (final ({String label, bool boldText, bool highContrast}) setting
      in <({String label, bool boldText, bool highContrast})>[
        (label: 'bold text', boldText: true, highContrast: false),
        (label: 'high contrast', boldText: false, highContrast: true),
      ]) {
    await pumpComponent(
      tester,
      Builder(builder: builder),
      textScale: 2.0,
      locale: locale,
      surfaceSize: surfaceSize,
      theme: AppTheme.light(fontFamily: fontFamily),
      boldText: setting.boldText,
      highContrast: setting.highContrast,
      chrome: chrome,
    );

    expect(
      tester.takeException(),
      isNull,
      reason: '$name overflows at 200% with ${setting.label} enabled (SF-09)',
    );
    for (final RenderParagraph paragraph
        in tester.renderObjectList<RenderParagraph>(find.byType(Text))) {
      expect(
        paragraph.didExceedMaxLines,
        isFalse,
        reason:
            '$name truncates "${paragraph.text.toPlainText()}" at 200% with '
            '${setting.label} enabled (SF-09)',
      );
    }
  }
}

/// What one render of a screen tells the harness.
class _Rendered {
  const _Rendered({
    required this.height,
    required this.tapTargets,
    required this.hasText,
    required this.textHeight,
  });

  final double height;
  final int tapTargets;

  /// Total rendered paragraph height — what the DES-20 growth check compares.
  final double textHeight;

  /// Whether the tree rendered any text at all. Decides whether the DES-20 growth
  /// assertion applies — see [SnapshotHarness._assertGrowsWithScale].
  final bool hasText;
}

/// [MinimumTextContrastGuideline], but a text node clipped by an ancestor is treated
/// as off-screen — the same way a node scrolled past the window edge already is.
///
/// ## The false positive this closes
///
/// The SDK guideline (`flutter_test/lib/src/accessibility.dart`,
/// `MinimumTextContrastGuideline._evaluateElement`) samples background pixels from a
/// text node's own **unclipped** paint bounds:
///
/// ```dart
/// final Matrix4 globalTransform = renderBox.getTransformTo(null);
/// paintBoundsWithOffset = MatrixUtils.transformRect(
///   globalTransform,
///   renderBox.paintBounds.inflate(4.0),
/// );
/// ...
/// if (isNodeOffScreen(paintBoundsWithOffset, renderView.flutterView)) {
///   return const Evaluation.pass();
/// }
/// final Map<Color, int> colorHistogram = _colorsWithinRect(
///   byteData, paintBoundsWithOffset, image.width, image.height,
/// );
/// ```
///
/// [isNodeOffScreen] only culls a node once that rect is entirely outside the
/// *window*:
///
/// ```dart
/// bool isNodeOffScreen(Rect paintBounds, ui.FlutterView window) {
///   final Size windowPhysicalSize = window.physicalSize * window.devicePixelRatio;
///   return paintBounds.top < -50.0 || paintBounds.left < -50.0 ||
///       paintBounds.bottom > windowPhysicalSize.height + 50.0 ||
///       paintBounds.right > windowPhysicalSize.width + 50.0;
/// }
/// ```
///
/// It never asks whether an ancestor — a `SingleChildScrollView`'s viewport, a
/// `ClipRect` — clipped part of that rect away. So a text row whose own box
/// straddles a clip edge (visible enough at its centre to stay `hitTestable` and
/// reach `_evaluateElement`, but with part of its rect painted behind whatever
/// sits past the clip) gets its "background" sampled from what is *actually*
/// painted at those clipped-away pixels — a pinned control below a scroll area,
/// say — not from the row's real background. `booking_quote_screen.dart`'s VAT
/// row inside `QFormLayout` hits exactly this: reported 1.10 against the required
/// 4.5 (`7a01be15`, PAL-6 F3), although the row reads perfectly fine on screen.
///
/// ## The fix
///
/// [isNodeOffScreen] is public and called virtually from the private
/// `_evaluateElement` above, so overriding it here reaches every call site without
/// touching the SDK's pixel-sampling code. [evaluate] walks the render tree once,
/// before delegating to `super.evaluate`, and for every [RenderParagraph] and
/// [RenderEditable] — what a `Text` element and an `EditableText` element resolve
/// to, matching the `widget is Text` / `widget is EditableText` branch right above
/// the code quoted above — computes the SAME rect the guideline computes
/// (`getTransformTo(null)`, then `.inflate(4.0)`), alongside its VISIBLE rect after
/// intersecting every ancestor's [RenderObject.describeApproximatePaintClip] (also
/// carried to the same coordinate space via that ancestor's own
/// `getTransformTo(null)` — `describeApproximatePaintClip` returns its rect in the
/// *ancestor's own* local coordinates, per its doc comment). A node whose visible
/// rect differs from its full rect by more than [_tolerance] is recorded as
/// clipped, keyed by its full (guideline-shaped) rect.
///
/// [isNodeOffScreen] then returns true — skip, exactly like today's off-window
/// case — for any `paintBounds` that matches one of those recorded rects, within
/// the same tolerance (they are computed by identical arithmetic moments apart, so
/// this only absorbs floating-point noise). Anything else defers to `super`, so a
/// fully visible low-contrast text node is still caught exactly as before — this
/// only ever *skips* nodes, it never invents a pass for one `super` would fail.
class ClippedTextAwareContrastGuideline extends MinimumTextContrastGuideline {
  /// Creates a guideline instance for one [evaluate] call.
  ///
  /// Not `const` — [_clippedRects] is rebuilt at the start of every [evaluate],
  /// so a fresh instance per check (as [SnapshotHarness] uses) never carries
  /// state between calls; there is no reason to share one.
  ClippedTextAwareContrastGuideline();

  /// Rects recorded as ancestor-clipped by the current [evaluate] call, in the
  /// same coordinate space the SDK passes to [isNodeOffScreen] — see the class
  /// doc for why that is `getTransformTo(null)` space, not physical pixels.
  final List<Rect> _clippedRects = <Rect>[];

  /// How close a `paintBounds` must be to a recorded rect to count as the same
  /// node, and how far a visible rect may differ from its full rect before it
  /// counts as clipped at all. Both computations use identical arithmetic a few
  /// microtasks apart, so this only absorbs floating-point noise, not real
  /// layout difference.
  static const double _tolerance = 0.5;

  @override
  Future<Evaluation> evaluate(WidgetTester tester) {
    _recordClips(tester);
    return super.evaluate(tester);
  }

  @override
  bool isNodeOffScreen(Rect paintBounds, ui.FlutterView window) {
    for (final Rect clipped in _clippedRects) {
      if (_rectsMatch(clipped, paintBounds)) return true;
    }
    return super.isNodeOffScreen(paintBounds, window);
  }

  void _recordClips(WidgetTester tester) {
    _clippedRects.clear();
    final RenderObject? root = tester.binding.rootElement?.renderObject;
    if (root == null) return;
    void visit(RenderObject node) {
      if (node is RenderParagraph) _recordIfClipped(node);
      if (node is RenderEditable) _recordIfClipped(node);
      node.visitChildren(visit);
    }

    visit(root);
  }

  void _recordIfClipped(RenderBox renderBox) {
    if (!renderBox.attached || !renderBox.hasSize) return;

    // Mirrors the guideline's own `paintBoundsWithOffset` exactly — see the
    // class doc's quoted SDK source. Any drift here would make the rects this
    // records fail to match what `isNodeOffScreen` is actually called with.
    final Matrix4 transform = renderBox.getTransformTo(null);
    final Rect fullRect = MatrixUtils.transformRect(
      transform,
      renderBox.paintBounds.inflate(4.0),
    );

    // Walk from the node to the root, intersecting every ancestor's paint clip
    // (transformed into global space) to find what is actually visible. The
    // text's own bounds are tested, NOT `fullRect`: the guideline's 4px
    // inflation would otherwise cross the clip edge of a row that sits fully
    // visible within 4px of it, and that row would be skipped unchecked.
    // `fullRect` stays the key recorded below, because it is what
    // `isNodeOffScreen` receives.
    final Rect textRect = MatrixUtils.transformRect(
      transform,
      renderBox.paintBounds,
    );
    Rect visibleRect = textRect;
    RenderObject child = renderBox;
    RenderObject? parent = child.parent;
    while (parent != null) {
      final Rect? localClip = parent.describeApproximatePaintClip(child);
      if (localClip != null) {
        final Rect globalClip = MatrixUtils.transformRect(
          parent.getTransformTo(null),
          localClip,
        );
        visibleRect = visibleRect.intersect(globalClip);
      }
      child = parent;
      parent = child.parent;
    }

    if (!_rectsMatch(textRect, visibleRect)) {
      _clippedRects.add(fullRect);
    }
  }

  static bool _rectsMatch(Rect a, Rect b) {
    return (a.left - b.left).abs() <= _tolerance &&
        (a.top - b.top).abs() <= _tolerance &&
        (a.right - b.right).abs() <= _tolerance &&
        (a.bottom - b.bottom).abs() <= _tolerance;
  }
}
