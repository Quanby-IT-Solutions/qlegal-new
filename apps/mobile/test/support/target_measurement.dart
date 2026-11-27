import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_button.dart';

/// The FR-GEN-11 automated measurement check.
///
/// FR-GEN-11 requires the layout rules that apply everywhere to be "verified by an
/// automated measurement/lint check, not by inspection alone", and AC-A-04 asks for
/// "100% of interactive elements … evidenced by measurement audit". This file is that
/// measurement. It walks the rendered semantics tree — what the user's finger and the
/// screen reader actually meet — rather than the widget tree, because a control can look
/// 48 dp in source and render smaller after a parent constrains it.
///
/// Three rules, one per requirement:
///
/// * **SF-10** — Flutter's own `androidTapTargetGuideline` (48 dp) and
///   `iOSTapTargetGuideline` (44 pt). Both are run: shipping to one floor and failing the
///   other is the exact defect [AppSizing.minTouchTarget] exists to prevent.
/// * **SF-11** — [minimumNeighbourSpacingGuideline], below. Flutter has no equivalent.
/// * **DES-28** — [singlePrimaryActionGuideline]: at most one primary button per screen.

/// One measured interactive element.
@immutable
class MeasuredTarget {
  const MeasuredTarget({required this.label, required this.rect});

  /// What the screen reader would announce, used to name a failure usefully.
  final String label;

  /// The element's rectangle in global (screen) coordinates.
  final Rect rect;

  @override
  String toString() =>
      '"$label" ${rect.width.toStringAsFixed(1)}×${rect.height.toStringAsFixed(1)} at '
      '${rect.left.toStringAsFixed(1)},${rect.top.toStringAsFixed(1)}';
}

/// Every element the user can tap, in global **logical** coordinates.
///
/// Semantics are enabled by the caller (`tester.ensureSemantics()`); nodes that are
/// hidden, merged away or purely decorative do not appear, which is correct — SF-10 is
/// about what can be tapped.
///
/// The semantics tree carries rectangles in *physical* pixels — the root node's transform
/// includes the device pixel ratio — while SF-10 and SF-11 are stated in logical dp/pt.
/// Comparing the two directly would silently pass a 16 dp target on a 3× device, so the
/// result is divided back to logical pixels here, the same conversion Flutter's own tap
/// target guidelines perform.
List<MeasuredTarget> measureTapTargets(
  WidgetTester tester, {
  bool includeOffscreen = false,
}) {
  // Reached through the root pipeline owner's children rather than through the
  // deprecated `binding.pipelineOwner`: each view owns its own semantics tree, and the
  // test surface is the first (and only) view.
  SemanticsNode? root;
  tester.binding.rootPipelineOwner.visitChildren((PipelineOwner child) {
    root ??= child.semanticsOwner?.rootSemanticsNode;
  });
  if (root == null) return const <MeasuredTarget>[];

  final double ratio = tester.view.devicePixelRatio;
  final List<MeasuredTarget> targets = <MeasuredTarget>[];

  void visit(SemanticsNode node, Matrix4 inherited) {
    final Matrix4 transform = node.transform == null
        ? inherited
        : (inherited.clone()..multiply(node.transform!));

    final SemanticsData data = node.getSemanticsData();
    // **A node merged into its parent is not a target** (SET-2). `MergeSemantics` leaves
    // the child in the tree marked `merged up`, and a screen reader never reaches it: the
    // parent is the one control. Counting it as its own target measured the same control
    // twice — once as the row and once as the switch inside it — and because a parent's
    // own `rect` does not have to contain its children's, the two were sometimes reported
    // as *neighbours* 0 dp apart rather than as a nest to skip. Settings passed SF-11 on
    // the coincidence that the row's box happened to cover its switch, until eight points
    // of layout moved somewhere else on the screen.
    final bool isReachable = !node.isMergedIntoParent;
    final bool isTappable =
        isReachable &&
        data.hasAction(SemanticsAction.tap) &&
        (includeOffscreen || !data.flagsCollection.isHidden) &&
        !data.flagsCollection.isTextField;

    if (isTappable && !node.rect.isEmpty) {
      final Rect physical = MatrixUtils.transformRect(transform, node.rect);
      targets.add(
        MeasuredTarget(
          label: data.label.isEmpty ? '<unlabelled>' : data.label,
          rect: Rect.fromLTRB(
            physical.left / ratio,
            physical.top / ratio,
            physical.right / ratio,
            physical.bottom / ratio,
          ),
        ),
      );
    }

    node.visitChildren((SemanticsNode child) {
      visit(child, transform);
      return true;
    });
  }

  visit(root!, Matrix4.identity());
  return targets;
}

/// SF-11: adjacent interactive elements are separated by non-interactive space.
///
/// "Adjacent" is read as *overlapping on the other axis* — two buttons stacked in a
/// column are adjacent vertically, two chips in a row are adjacent horizontally. Elements
/// that share no axis overlap are not neighbours and are not compared, because the gap
/// between diagonally-placed controls is not a mis-tap risk.
///
/// Nested targets are skipped: a tappable row containing a tappable chevron reports two
/// overlapping rectangles, and "spacing" between a control and its own child is not a
/// thing SF-11 is about.
class MinimumNeighbourSpacingGuideline extends AccessibilityGuideline {
  const MinimumNeighbourSpacingGuideline({
    this.minimumSpacing = AppSizing.minNeighbourSpacing,
  });

  final double minimumSpacing;

  @override
  String get description =>
      'Adjacent interactive elements are at least ${minimumSpacing}dp apart (SF-11)';

  @override
  Future<Evaluation> evaluate(WidgetTester tester) async {
    final List<MeasuredTarget> targets = measureTapTargets(tester);
    Evaluation result = const Evaluation.pass();

    for (int i = 0; i < targets.length; i++) {
      for (int j = i + 1; j < targets.length; j++) {
        final Rect a = targets[i].rect;
        final Rect b = targets[j].rect;
        if (a.contains(b.center) || b.contains(a.center)) continue;

        final double horizontalOverlap =
            math.min(a.right, b.right) - math.max(a.left, b.left);
        final double verticalOverlap =
            math.min(a.bottom, b.bottom) - math.max(a.top, b.top);

        double? gap;
        if (horizontalOverlap > 0) {
          gap = math.max(a.top, b.top) - math.min(a.bottom, b.bottom);
        } else if (verticalOverlap > 0) {
          gap = math.max(a.left, b.left) - math.min(a.right, b.right);
        }
        if (gap == null) continue;

        // A tolerance of a tenth of a pixel: sub-pixel layout rounding is not a
        // requirements failure, and a gate that fires on it gets switched off.
        if (gap < minimumSpacing - 0.1) {
          result += Evaluation.fail(
            'SF-11: ${targets[i]} and ${targets[j]} are '
            '${gap.toStringAsFixed(1)}dp apart; the minimum is ${minimumSpacing}dp.\n',
          );
        }
      }
    }
    return result;
  }
}

/// SF-11's stricter clause: ≥ 16 dp of clear space around a destructive action.
const MinimumNeighbourSpacingGuideline destructiveNeighbourSpacingGuideline =
    MinimumNeighbourSpacingGuideline(
      minimumSpacing: AppSizing.destructiveNeighbourSpacing,
    );

/// SF-11's general clause.
const MinimumNeighbourSpacingGuideline minimumNeighbourSpacingGuideline =
    MinimumNeighbourSpacingGuideline();

/// DES-28: "there MUST be at most one [primary button] per screen".
///
/// Counted from the widget tree rather than the semantics tree, because "primary" is a
/// variant of [QButton] and not something the rendered output distinguishes.
class SinglePrimaryActionGuideline extends AccessibilityGuideline {
  const SinglePrimaryActionGuideline();

  @override
  String get description => 'At most one primary action per screen (DES-28)';

  @override
  Future<Evaluation> evaluate(WidgetTester tester) async {
    final Iterable<QButton> primaries = tester
        .widgetList<QButton>(find.byType(QButton))
        .where((QButton button) => button.variant == QButtonVariant.primary);

    if (primaries.length <= 1) return const Evaluation.pass();
    return Evaluation.fail(
      'DES-28: ${primaries.length} primary buttons on one screen — '
      '${primaries.map((QButton b) => '"${b.label}"').join(', ')}. '
      'Demote all but one to QButton.secondary or QButton.tertiary.\n',
    );
  }
}

const SinglePrimaryActionGuideline singlePrimaryActionGuideline =
    SinglePrimaryActionGuideline();

/// SF-30 / AC-A-05: the screen reader visits controls in the order they are read.
///
/// "Correct focus order" is the half of a screen-reader pass that a labelling check cannot
/// see: every control can be perfectly labelled and still be announced bottom-up, or with
/// the primary action reached before the field it submits. In a single-column layout
/// (DES-22) the correct order is unambiguous — top to bottom — so it can be measured.
///
/// Elements on the same visual row are compared left to right. The tolerance is half the
/// minimum target, which is what stops two controls whose centres differ by a pixel of
/// baseline alignment from being called a focus-order defect.
class FocusOrderGuideline extends AccessibilityGuideline {
  const FocusOrderGuideline();

  @override
  String get description =>
      'Interactive elements are traversed top to bottom, then left to right (SF-30)';

  @override
  Future<Evaluation> evaluate(WidgetTester tester) async {
    final List<MeasuredTarget> targets = measureTapTargets(tester);
    final double tolerance = AppSizing.minTouchTarget / 2;
    Evaluation result = const Evaluation.pass();

    for (int i = 1; i < targets.length; i++) {
      final MeasuredTarget previous = targets[i - 1];
      final MeasuredTarget current = targets[i];

      final bool sameRow =
          (current.rect.top - previous.rect.top).abs() < tolerance;
      final bool ordered = sameRow
          ? current.rect.left >= previous.rect.left - tolerance
          : current.rect.top >= previous.rect.top - tolerance;

      if (!ordered) {
        result += Evaluation.fail(
          'SF-30: focus reaches $current after $previous, which is out of '
          'reading order.\n',
        );
      }
    }
    return result;
  }
}

const FocusOrderGuideline focusOrderGuideline = FocusOrderGuideline();
