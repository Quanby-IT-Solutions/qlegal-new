import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Web tour id (`NOTARIAL_BOOK_TOUR`) and the same localStorage key prefix web uses
/// (`qlegal-guided-tour:` + id).
const String kNotarialBookTourId = 'notarial-book';
const String _tourPrefKey = 'qlegal-guided-tour:$kNotarialBookTourId';

/// One coach-mark screen. A screen may carry several web tour steps' title+body so
/// all 11 texts stay reachable while Part 1 shows 5 screens and Part 2 shows 3
/// (clean-layout §2.11).
class NbTourStep {
  const NbTourStep({
    required this.blocks,
    this.anchor,
    this.part = 1,
    this.openOverflow = false,
  });

  /// One or more (title, body) pairs — merged related steps share a screen.
  final List<({String title, String content})> blocks;

  /// Optional [GlobalKey] for the control this step highlights.
  final GlobalKey? anchor;

  /// 1 = list walkthrough, 2 = ⋯ "More actions".
  final int part;

  /// When true the host should open the header ⋯ menu before painting this step.
  final bool openOverflow;

  String get title => blocks.first.title;
  String get content => blocks.map((b) => b.content).join('\n\n');
}

/// Whether this phone has already finished the Notarial Book tour (web-compatible key).
Future<bool> hasCompletedNotarialBookTour() async {
  final SharedPreferences prefs = await SharedPreferences.getInstance();
  return prefs.getString(_tourPrefKey) == '1';
}

Future<void> markNotarialBookTourCompleted() async {
  final SharedPreferences prefs = await SharedPreferences.getInstance();
  await prefs.setString(_tourPrefKey, '1');
}

/// All 11 web tour texts, regrouped into Part 1 (5 screens) + Part 2 (3 screens).
List<NbTourStep> notarialBookTourSteps(
  AppL10n l10n, {
  GlobalKey? kpiTotal,
  GlobalKey? kpiPending,
  GlobalKey? monthNav,
  GlobalKey? submit,
  GlobalKey? search,
  GlobalKey? filter,
  GlobalKey? entryRow,
  GlobalKey? sync,
  GlobalKey? overflow,
}) => <NbTourStep>[
  // Part 1 screen 1: Total acts + Pending SC sync (merged onto KPI).
  NbTourStep(
    part: 1,
    anchor: kpiTotal ?? kpiPending,
    blocks: <({String title, String content})>[
      (
        title: l10n.enpNbTourTotalActsTitle,
        content: l10n.enpNbTourTotalActsBody,
      ),
      (
        title: l10n.enpNbTourPendingScTitle,
        content: l10n.enpNbTourPendingScBody,
      ),
    ],
  ),
  // Part 1 screen 2: Month navigator + Sync (merged).
  NbTourStep(
    part: 1,
    anchor: monthNav ?? sync,
    blocks: <({String title, String content})>[
      (
        title: l10n.enpNbTourMonthNavTitle,
        content: l10n.enpNbTourMonthNavBody,
      ),
      (title: l10n.enpNbTourSyncTitle, content: l10n.enpNbTourSyncBody),
    ],
  ),
  // Part 1 screen 3: Submit book.
  NbTourStep(
    part: 1,
    anchor: submit,
    blocks: <({String title, String content})>[
      (title: l10n.enpNbTourSubmitTitle, content: l10n.enpNbTourSubmitBody),
    ],
  ),
  // Part 1 screen 4: Search + Filter (merged).
  NbTourStep(
    part: 1,
    anchor: search ?? filter,
    blocks: <({String title, String content})>[
      (title: l10n.enpNbTourSearchTitle, content: l10n.enpNbTourSearchBody),
      (title: l10n.enpNbTourFilterTitle, content: l10n.enpNbTourFilterBody),
    ],
  ),
  // Part 1 screen 5: Act details.
  NbTourStep(
    part: 1,
    anchor: entryRow,
    blocks: <({String title, String content})>[
      (
        title: l10n.enpNbTourActDetailsTitle,
        content: l10n.enpNbTourActDetailsBody,
      ),
    ],
  ),
  // Part 2: ⋯ menu steps (incomplete, CSV, PDF) — keep all three texts.
  NbTourStep(
    part: 2,
    openOverflow: true,
    anchor: overflow,
    blocks: <({String title, String content})>[
      (
        title: l10n.enpNbTourIncompleteTitle,
        content: l10n.enpNbTourIncompleteBody,
      ),
    ],
  ),
  NbTourStep(
    part: 2,
    openOverflow: true,
    anchor: overflow,
    blocks: <({String title, String content})>[
      (
        title: l10n.enpNbTourExportCsvTitle,
        content: l10n.enpNbTourExportCsvBody,
      ),
    ],
  ),
  NbTourStep(
    part: 2,
    openOverflow: true,
    anchor: overflow,
    blocks: <({String title, String content})>[
      (
        title: l10n.enpNbTourExportPdfTitle,
        content: l10n.enpNbTourExportPdfBody,
      ),
    ],
  ),
];

/// Lightweight coach-mark overlay: dimmed scrim, optional hole around the anchor,
/// and a card with the web tour's title/copy plus Back / Next / Done.
Future<void> showNotarialBookTour(
  BuildContext context, {
  required List<NbTourStep> steps,
  bool markComplete = true,
}) async {
  final l10n = context.l10n;
  if (steps.isEmpty) return;
  await showGeneralDialog<void>(
    context: context,
    barrierDismissible: false,
    barrierLabel: NbStrings.tourClose(l10n),
    barrierColor: Colors.transparent,
    pageBuilder: (BuildContext ctx, Animation<double> a, Animation<double> b) {
      return _NbTourOverlay(
        steps: steps,
        markComplete: markComplete,
        onClose: () => Navigator.of(ctx).pop(),
      );
    },
  );
}

class _NbTourOverlay extends StatefulWidget {
  const _NbTourOverlay({
    required this.steps,
    required this.markComplete,
    required this.onClose,
  });

  final List<NbTourStep> steps;
  final bool markComplete;
  final VoidCallback onClose;

  @override
  State<_NbTourOverlay> createState() => _NbTourOverlayState();
}

class _NbTourOverlayState extends State<_NbTourOverlay> {
  AppL10n get l10n => context.l10n;

  int _index = 0;

  NbTourStep get _step => widget.steps[_index];

  Future<void> _finish() async {
    if (widget.markComplete) await markNotarialBookTourCompleted();
    widget.onClose();
  }

  Rect? _anchorRect() {
    final GlobalKey? key = _step.anchor;
    final BuildContext? ctx = key?.currentContext;
    if (ctx == null) return null;
    final RenderObject? box = ctx.findRenderObject();
    if (box is! RenderBox || !box.hasSize) return null;
    final Offset origin = box.localToGlobal(Offset.zero);
    return origin & box.size;
  }

  int get _part => _step.part;

  int get _indexInPart {
    var n = 0;
    for (var i = 0; i <= _index; i++) {
      if (widget.steps[i].part == _part) n++;
    }
    return n;
  }

  int get _totalInPart =>
      widget.steps.where((NbTourStep s) => s.part == _part).length;

  bool get _atEndOfPart1 {
    if (_part != 1) return false;
    final int next = _index + 1;
    return next < widget.steps.length && widget.steps[next].part == 2;
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final MediaQueryData mq = MediaQuery.of(context);
    final Rect? hole = _anchorRect();
    final bool last = _index >= widget.steps.length - 1;
    final bool first = _index == 0;
    final String nextLabel = last
        ? NbStrings.tourDone(l10n)
        : _atEndOfPart1
        ? l10n.enpBookTourNextMoreActions
        : NbStrings.tourNext(l10n);

    return Material(
      color: Colors.transparent,
      child: Stack(
        children: <Widget>[
          Positioned.fill(
            child: CustomPaint(
              painter: _ScrimPainter(hole: hole),
              child: const SizedBox.expand(),
            ),
          ),
          if (hole != null)
            Positioned(
              left: hole.left - 4,
              top: hole.top - 4,
              width: hole.width + 8,
              height: hole.height + 8,
              child: IgnorePointer(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(AppRadius.control),
                    border: Border.all(color: AppPalette.royalBlue, width: 2),
                  ),
                ),
              ),
            ),
          Align(
            alignment: Alignment.bottomCenter,
            child: SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: QSoftCard(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      Row(
                        children: <Widget>[
                          Expanded(
                            child: Text(
                              l10n.enpBookTourPartLabel(
                                _part,
                                _indexInPart,
                                _totalInPart,
                              ),
                              style: theme.textTheme.labelMedium?.copyWith(
                                color: AppSemanticColors.textSecondary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      for (final (
                            int bi,
                            ({String title, String content}) block,
                          )
                          in _step.blocks.indexed) ...<Widget>[
                        if (bi > 0) const SizedBox(height: AppSpacing.sm),
                        Text(
                          block.title,
                          style: theme.textTheme.titleMedium?.copyWith(
                            color: AppPalette.navy,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        Text(
                          block.content,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: AppSemanticColors.textSecondary,
                          ),
                        ),
                      ],
                      const SizedBox(height: AppSpacing.md),
                      Row(
                        children: <Widget>[
                          TextButton(
                            key: const Key('nb-tour-skip'),
                            onPressed: _finish,
                            child: Text(NbStrings.tourSkip(l10n)),
                          ),
                          const Spacer(),
                          if (!first)
                            QButton.secondary(
                              key: const Key('nb-tour-back'),
                              label: NbStrings.tourBack(l10n),
                              fullWidth: false,
                              onPressed: () => setState(() => _index -= 1),
                            ),
                          if (!first) const SizedBox(width: AppSpacing.xs),
                          QButton.primary(
                            key: const Key('nb-tour-next'),
                            label: nextLabel,
                            fullWidth: false,
                            onPressed: () async {
                              if (last) {
                                await _finish();
                              } else {
                                setState(() => _index += 1);
                              }
                            },
                          ),
                        ],
                      ),
                      SizedBox(
                        height: mq.viewPadding.bottom > 0 ? 0 : AppSpacing.xs,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ScrimPainter extends CustomPainter {
  _ScrimPainter({this.hole});

  final Rect? hole;

  @override
  void paint(Canvas canvas, Size size) {
    final Path path = Path()..addRect(Offset.zero & size);
    if (hole != null) {
      path.addRRect(
        RRect.fromRectAndRadius(
          hole!.inflate(4),
          const Radius.circular(AppRadius.control),
        ),
      );
      path.fillType = PathFillType.evenOdd;
    }
    canvas.drawPath(path, Paint()..color = const Color(0x99000000));
  }

  @override
  bool shouldRepaint(covariant _ScrimPainter old) => old.hole != hole;
}
