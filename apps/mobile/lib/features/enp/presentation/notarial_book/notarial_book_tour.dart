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
List<NbTourStep> notarialBookTourSteps({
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
    title: 'Total acts',
    content:
        'A running count of every notarial act recorded in your electronic notarial book across all monthly books.',
    anchor: kpiTotal,
  ),
  NbTourStep(
    title: 'Pending SC sync',
    content:
        'How many acts still need to be synced to the Supreme Court registry. Aim to keep this at zero.',
    anchor: kpiPending,
  ),
  NbTourStep(
    title: 'Monthly book navigator',
    content:
        'Move between monthly books with Previous / Next month, and see how many entries each book holds.',
    anchor: monthNav,
  ),
  NbTourStep(
    title: 'Submit book to SCP / ENA',
    content:
        'When a monthly book is complete, submit it to the Supreme Court Portal / Electronic Notarial Archive for filing.',
    anchor: submit,
  ),
  NbTourStep(
    title: 'Search',
    content:
        'Quickly find an act by document title, document number, entry number, or NRID.',
    anchor: search,
  ),
  NbTourStep(
    title: 'Filter and sort',
    content:
        'Jump to a specific monthly book, narrow by act type, and order by latest page first or newest day first.',
    anchor: filter,
  ),
  const NbTourStep(
    title: 'Record incomplete act',
    content:
        'Manually log an act that couldn\'t be completed in-app, so your register stays accurate and complete. Open it from the ··· menu.',
  ),
  const NbTourStep(
    title: 'Export CSV',
    content:
        'Download the currently filtered entries as a spreadsheet for your own records. Open it from the ··· menu.',
  ),
  const NbTourStep(
    title: 'Export PDF',
    content:
        'Generate a printable notarial register PDF (same columns as the web Export PDF). Open it from the ··· menu.',
  ),
  NbTourStep(
    title: 'Act details',
    content:
        'Tap any row to open the full details of that act, including signers, acknowledgments, and access requests.',
    anchor: entryRow,
  ),
  NbTourStep(
    title: 'Sync',
    content:
        'If an act isn\'t synced yet, use Sync pending to push it to the Supreme Court registry (or retry a failed sync).',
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
