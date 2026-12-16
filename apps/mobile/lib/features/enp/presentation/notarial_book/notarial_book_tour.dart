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

/// One step of the Notarial Book guided tour (copy from web `notarial-book-tour.tsx`,
/// anchored to the mobile screen's real controls).
class NbTourStep {
  const NbTourStep({required this.title, required this.content, this.anchor});

  final String title;
  final String content;

  /// Optional [GlobalKey] for the control this step highlights.
  final GlobalKey? anchor;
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

/// Steps matching the web tour's titles/copy, mapped to mobile anchors that exist.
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
}) => <NbTourStep>[
  NbTourStep(
    title: l10n.enpNbTourTotalActsTitle,
    content: l10n.enpNbTourTotalActsBody,
    anchor: kpiTotal,
  ),
  NbTourStep(
    title: l10n.enpNbTourPendingScTitle,
    content: l10n.enpNbTourPendingScBody,
    anchor: kpiPending,
  ),
  NbTourStep(
    title: l10n.enpNbTourMonthNavTitle,
    content: l10n.enpNbTourMonthNavBody,
    anchor: monthNav,
  ),
  NbTourStep(
    title: l10n.enpNbTourSubmitTitle,
    content: l10n.enpNbTourSubmitBody,
    anchor: submit,
  ),
  NbTourStep(
    title: l10n.enpNbTourSearchTitle,
    content: l10n.enpNbTourSearchBody,
    anchor: search,
  ),
  NbTourStep(
    title: l10n.enpNbTourFilterTitle,
    content: l10n.enpNbTourFilterBody,
    anchor: filter,
  ),
  NbTourStep(
    title: l10n.enpNbTourIncompleteTitle,
    content: l10n.enpNbTourIncompleteBody,
  ),
  NbTourStep(
    title: l10n.enpNbTourExportCsvTitle,
    content: l10n.enpNbTourExportCsvBody,
  ),
  NbTourStep(
    title: l10n.enpNbTourExportPdfTitle,
    content: l10n.enpNbTourExportPdfBody,
  ),
  NbTourStep(
    title: l10n.enpNbTourActDetailsTitle,
    content: l10n.enpNbTourActDetailsBody,
    anchor: entryRow,
  ),
  NbTourStep(
    title: l10n.enpNbTourSyncTitle,
    content: l10n.enpNbTourSyncBody,
    anchor: sync,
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

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final MediaQueryData mq = MediaQuery.of(context);
    final Rect? hole = _anchorRect();
    final bool last = _index >= widget.steps.length - 1;
    final bool first = _index == 0;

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
                    border: Border.all(
                      color: AppPalette.royalBlue,
                      width: 2,
                    ),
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
                              _step.title,
                              style: theme.textTheme.titleMedium?.copyWith(
                                color: AppPalette.navy,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                          Text(
                            '${_index + 1}/${widget.steps.length}',
                            style: theme.textTheme.labelMedium?.copyWith(
                              color: AppSemanticColors.textSecondary,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        _step.content,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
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
                            label: last
                                ? NbStrings.tourDone(l10n)
                                : NbStrings.tourNext(l10n),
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
                      SizedBox(height: mq.viewPadding.bottom > 0 ? 0 : AppSpacing.xs),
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
    final Path path = Path()
      ..addRect(Offset.zero & size);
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
