import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_button.dart';
import 'package:mobile/shared/widgets/q_tap_target.dart';

/// A captured signature: the strokes, and the box they were drawn in.
///
/// The size travels with the strokes because points are meaningless without the
/// coordinate space they were captured in — a signature rendered into a different-sized
/// box without it is a different signature.
@immutable
class QSignature {
  const QSignature({required this.strokes, required this.size});

  /// One list of points per continuous stroke.
  final List<List<Offset>> strokes;

  /// The capture area's logical size.
  final Size size;

  bool get isEmpty => strokes.every((List<Offset> s) => s.length < 2);
}

/// Holds the in-progress signature so the screen can read, clear and submit it.
class QSignatureController extends ChangeNotifier {
  final List<List<Offset>> _strokes = <List<Offset>>[];
  Size _size = Size.zero;

  /// Whether anything meaningful has been drawn.
  bool get isEmpty => _strokes.every((List<Offset> s) => s.length < 2);

  /// The captured signature.
  QSignature get value => QSignature(
    strokes: <List<Offset>>[
      for (final List<Offset> stroke in _strokes)
        List<Offset>.unmodifiable(stroke),
    ],
    size: _size,
  );

  /// Discards everything drawn so far.
  ///
  /// FR-VID-06 and FR-SGN-04 both require the signature to be "retryable without
  /// penalty": clearing costs nothing, is not counted, and never puts the user back a
  /// step. There is deliberately no attempt counter anywhere in this file.
  void clear() {
    if (_strokes.isEmpty) return;
    _strokes.clear();
    notifyListeners();
  }

  void _begin(Offset point, Size size) {
    _size = size;
    _strokes.add(<Offset>[point]);
    notifyListeners();
  }

  void _extend(Offset point) {
    if (_strokes.isEmpty) return;
    _strokes.last.add(point);
    notifyListeners();
  }
}

/// The signature-capture control (FR-VID-06, FR-SGN-04).
///
/// **Built once, here.** DOMAIN-MODEL is explicit: "one control, identical behaviour;
/// neither consumer builds its own". VID-2 carries the RTM row for FR-VID-06 and SGN-1
/// consumes the same control for FR-SGN-04.
///
/// The four properties the acceptance criteria name:
///
/// * **Large** — the capture area is at least [AppSizing.signaturePadMinHeight] and takes
///   the full available width.
/// * **Clearable** — a labelled Clear control, always reachable, never hidden behind a
///   gesture.
/// * **Retryable without penalty** — see [QSignatureController.clear]; no counter exists.
/// * **Confirming before submission** — [onConfirmed] fires only from the explicit
///   confirm action, which stays disabled (with a reason, per SF-08) until something is
///   drawn.
///
/// **SF-14 conflict, raised as `WN-011`.** Drawing is a drag-only interaction, and SF-14
/// prohibits requiring a drag to perform an essential function; AC-A-12 requires a
/// *demonstrated* tap equivalent for every gesture-based action. Annex A-2 screen 8 shows
/// only "Add my signature" with a drawn mark, so there is no approved alternative to
/// reproduce, and DES-04 forbids inventing one unilaterally. [tapAlternative] is therefore
/// a **required** parameter: FND-1 guarantees the affordance exists and is labelled, while
/// the flow behind it — typed signature, adopted signature, or assisted capture — is for
/// DSG-1 and the consuming ticket to design and the Client to approve.
class QSignaturePad extends StatefulWidget {
  const QSignaturePad({
    super.key,
    required this.controller,
    required this.instruction,
    required this.clearLabel,
    required this.confirmLabel,
    required this.emptyConfirmReason,
    required this.semanticLabel,
    required this.tapAlternative,
    required this.onConfirmed,
    this.confirmed,
  });

  final QSignatureController controller;

  /// "Sign inside the box using your finger." From the LOC-1 catalogue.
  final String instruction;

  /// "Clear and start again".
  final String clearLabel;

  /// "Use this signature".
  final String confirmLabel;

  /// Why confirm is unavailable while nothing is drawn (SF-08).
  final String emptyConfirmReason;

  /// What the capture area announces to a screen reader.
  final String semanticLabel;

  /// The SF-14 tap equivalent. Required — see the class note and `WN-011`.
  final QTapEquivalent tapAlternative;

  /// Fires only from the explicit confirm action.
  final ValueChanged<QSignature> onConfirmed;

  /// What the pad says once the screen has accepted the signature, or null while it has
  /// not (MQA-6, 2026-10-29).
  ///
  /// **The screen owns the state, the pad only shows it.** The certified copy form keeps
  /// the confirmed mark until the person draws again, and a session sheet moves on at
  /// once and never sets this. Set, the confirm button reads [QSignatureConfirmed.label]
  /// with a check and stays inactive, [QSignatureConfirmed.note] under it: a press
  /// that changed nothing visible was the finding.
  final QSignatureConfirmed? confirmed;

  @override
  State<QSignaturePad> createState() => _QSignaturePadState();
}

class _QSignaturePadState extends State<QSignaturePad> {
  final GlobalKey _canvasKey = GlobalKey();

  Size get _canvasSize {
    final RenderBox? box =
        _canvasKey.currentContext?.findRenderObject() as RenderBox?;
    return box?.size ?? Size.zero;
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QSemanticColors semantic = context.semanticColors;

    return ListenableBuilder(
      listenable: widget.controller,
      builder: (BuildContext context, Widget? _) {
        final bool hasSignature = !widget.controller.isEmpty;

        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(widget.instruction, style: theme.textTheme.bodyMedium),
            const SizedBox(height: AppSpacing.sm),
            Semantics(
              label: widget.semanticLabel,
              // Announced as an image rather than a button: it is a canvas, and calling
              // it a button would promise an activation that does nothing. The usable
              // path for a screen-reader user is `tapAlternative` below.
              image: true,
              // A fixed height, and legitimately so: DES-20 prohibits fixed-height *text*
              // containers, and this is a drawing canvas with no text in it. Sizing it
              // from the parent instead would leave the canvas unbounded inside a
              // scrolling page, which has no meaningful answer.
              child: SizedBox(
                height: AppSizing.signaturePadMinHeight,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: theme.colorScheme.surfaceContainerLowest,
                    borderRadius: AppRadius.mdAll,
                    border: Border.all(color: semantic.borderStrong),
                  ),
                  child: RawGestureDetector(
                    key: _canvasKey,
                    behavior: HitTestBehavior.opaque,
                    gestures: <Type, GestureRecognizerFactory>{
                      _SignatureStrokeRecognizer:
                          GestureRecognizerFactoryWithHandlers<
                            _SignatureStrokeRecognizer
                          >(_SignatureStrokeRecognizer.new, (
                            _SignatureStrokeRecognizer recognizer,
                          ) {
                            recognizer.onStart = (DragStartDetails d) {
                              widget.controller._begin(
                                d.localPosition,
                                _canvasSize,
                              );
                            };
                            recognizer.onUpdate = (DragUpdateDetails d) {
                              widget.controller._extend(d.localPosition);
                            };
                          }),
                    },
                    // **Clipped to the box** (MQA-6, 2026-10-29). The recognizer keeps a
                    // stroke that leaves the canvas, and a `CustomPaint` does not clip, so
                    // a drag downwards painted over the buttons and the error below.
                    child: ClipRRect(
                      borderRadius: AppRadius.mdAll,
                      child: CustomPaint(
                        painter: _SignaturePainter(
                          strokes: widget.controller._strokes,
                          color: theme.colorScheme.onSurface,
                        ),
                        child: const SizedBox.expand(),
                      ),
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            // **Always enabled** (Miguel, 2026-10-30). Disabled, SF-08 made it print the
            // same reason as the confirm button, so an empty pad said it twice. Clearing an
            // empty pad does nothing, so there is nothing to explain.
            QButton.secondary(
              label: widget.clearLabel,
              icon: Icons.refresh,
              onPressed: widget.controller.clear,
            ),
            const SizedBox(height: AppSpacing.md),
            // The SF-14 equivalent sits beside the drawn path, not behind a menu.
            QButton.tertiary(
              label: widget.tapAlternative.label,
              onPressed: widget.tapAlternative.onTap,
              fullWidth: true,
            ),
            const SizedBox(height: AppSizing.destructiveNeighbourSpacing),
            if (widget.confirmed case final QSignatureConfirmed done?)
              // The reason a disabled `QButton` prints under itself carries the note, so
              // the two are one node to a screen reader, announced when they appear.
              Semantics(
                liveRegion: true,
                child: QButton.primary(
                  label: done.label,
                  icon: Icons.check,
                  onPressed: null,
                  disabledReason: done.note,
                ),
              )
            else
              QButton.primary(
                label: widget.confirmLabel,
                onPressed: hasSignature
                    ? () => widget.onConfirmed(widget.controller.value)
                    : null,
                disabledReason: hasSignature ? null : widget.emptyConfirmReason,
              ),
          ],
        );
      },
    );
  }
}

/// The words a [QSignaturePad] shows once its signature has been accepted.
@immutable
class QSignatureConfirmed {
  const QSignatureConfirmed({required this.label, required this.note});

  /// The confirm button's label in this state: "Signature saved".
  final String label;

  /// Shown and announced under the button: "Drawing again replaces it."
  final String note;
}

/// A pan recognizer that claims every touch inside the canvas immediately.
///
/// A signature is drawn with curves, so most strokes have a vertical component — and a
/// plain `GestureDetector(onPanStart:)` inside a vertically scrolling page loses those to
/// the scrollable, which wins the arena. The user's signature scrolls the screen instead
/// of appearing. Found by `q_signature_pad_test.dart`, not by review.
///
/// Declaring victory on pointer-down is the correct resolution rather than a workaround:
/// inside the signature area every touch *is* a stroke, and there is no competing
/// interpretation to arbitrate.
class _SignatureStrokeRecognizer extends PanGestureRecognizer {
  @override
  void addAllowedPointer(PointerDownEvent event) {
    super.addAllowedPointer(event);
    resolve(GestureDisposition.accepted);
  }
}

class _SignaturePainter extends CustomPainter {
  const _SignaturePainter({required this.strokes, required this.color});

  final List<List<Offset>> strokes;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final Paint paint = Paint()
      ..color = color
      ..strokeWidth = AppSizing.signatureStrokeWidth
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..style = PaintingStyle.stroke;

    for (final List<Offset> stroke in strokes) {
      if (stroke.length < 2) continue;
      final Path path = Path()..moveTo(stroke.first.dx, stroke.first.dy);
      for (final Offset point in stroke.skip(1)) {
        path.lineTo(point.dx, point.dy);
      }
      canvas.drawPath(path, paint);
    }
  }

  @override
  bool shouldRepaint(_SignaturePainter oldDelegate) => true;
}
