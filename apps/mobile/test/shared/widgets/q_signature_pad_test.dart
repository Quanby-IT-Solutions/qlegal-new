import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// FR-VID-06 / FR-SGN-04 — the shared signature control.
///
/// The acceptance criteria name four properties: large, clearable, retryable without
/// penalty, confirming before submission. Each has a test, and each has its negative
/// branch — the state where the control must *not* act.
void main() {
  late QSignatureController controller;
  late List<QSignature> confirmed;
  late int alternativeTaps;

  setUp(() {
    controller = QSignatureController();
    confirmed = <QSignature>[];
    alternativeTaps = 0;
  });

  Future<void> pump(WidgetTester tester, {double textScale = 1.0}) {
    return pumpComponent(
      tester,
      QSignaturePad(
        controller: controller,
        instruction: 'Sign inside the box using your finger.',
        clearLabel: 'Clear and start again',
        confirmLabel: 'Use this signature',
        emptyConfirmReason: 'Draw your signature in the box above first.',
        semanticLabel: 'Signature area',
        tapAlternative: QTapEquivalent(
          label: 'Type my signature instead',
          onTap: () => alternativeTaps++,
        ),
        onConfirmed: confirmed.add,
      ),
      textScale: textScale,
    );
  }

  /// The drawing canvas, scoped to the pad — the widget tree contains several
  /// unrelated `CustomPaint`s (scroll effects, Material ink).
  Finder canvasFinder() => find
      .descendant(
        of: find.byType(QSignaturePad),
        matching: find.byType(CustomPaint),
      )
      .first;

  Future<void> sign(WidgetTester tester) async {
    final Rect canvas = tester.getRect(canvasFinder());
    // Diagonal on purpose: a real signature has a vertical component, and this is the
    // stroke the page's scrollable used to steal.
    await tester.dragFrom(canvas.center, const Offset(40, 20));
    await tester.pump();
  }

  testWidgets('the capture area is large (FR-VID-06)', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    expect(tester.getSize(canvasFinder()).height, greaterThanOrEqualTo(200));
  });

  testWidgets('drawing captures strokes', (WidgetTester tester) async {
    await pump(tester);
    expect(controller.isEmpty, isTrue);

    await sign(tester);

    expect(controller.isEmpty, isFalse);
    expect(controller.value.strokes, isNotEmpty);
    expect(controller.value.size.height, greaterThan(0));
  });

  testWidgets('clearing discards the signature and costs nothing', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await sign(tester);
    expect(controller.isEmpty, isFalse);

    await tester.tap(find.text('Clear and start again'));
    await tester.pump();

    expect(controller.isEmpty, isTrue);

    // "Retryable without penalty": signing again after a clear behaves exactly as the
    // first attempt did. Nothing is counted, nothing is locked out.
    await sign(tester);
    expect(controller.isEmpty, isFalse);
    await tester.tap(find.text('Clear and start again'));
    await tester.pump();
    await sign(tester);
    expect(controller.isEmpty, isFalse);
    expect(find.text('Use this signature'), findsOneWidget);
  });

  testWidgets('nothing is submitted until the user confirms', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await sign(tester);

    // Drawing alone submits nothing.
    expect(confirmed, isEmpty);

    await tester.tap(find.text('Use this signature'));
    await tester.pump();

    expect(confirmed, hasLength(1));
    expect(confirmed.single.isEmpty, isFalse);
  });

  testWidgets('confirm is unavailable — and explained — while empty (SF-08)', (
    WidgetTester tester,
  ) async {
    await pump(tester);

    expect(
      find.text('Draw your signature in the box above first.'),
      findsWidgets,
    );

    await tester.tap(find.text('Use this signature'), warnIfMissed: false);
    await tester.pump();

    expect(confirmed, isEmpty);
  });

  testWidgets('the SF-14 tap equivalent is present and works', (
    WidgetTester tester,
  ) async {
    await pump(tester);

    await tester.tap(find.text('Type my signature instead'));
    await tester.pump();

    expect(alternativeTaps, 1);
  });

  group('`WN-248` — the ink stays inside the frame', () {
    /// Border (1) plus half the stroke width (3 / 2). A line is painted centred on its
    /// path, so a point any closer puts ink on the border itself.
    const double inkInset = 1 + 3 / 2;

    /// Draws out of the box on purpose: down past the bottom edge, then up past the top,
    /// which is where the instruction text sits.
    Future<void> signPastTheEdges(WidgetTester tester) async {
      final Rect canvas = tester.getRect(canvasFinder());
      final TestGesture gesture = await tester.startGesture(canvas.center);
      await gesture.moveTo(Offset(canvas.right + 60, canvas.bottom + 60));
      await gesture.moveTo(Offset(canvas.left - 20, canvas.top - 20));
      await gesture.moveTo(canvas.center);
      await gesture.up();
      await tester.pump();
    }

    testWidgets('a stroke dragged off the pad is recorded inside it', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      await signPastTheEdges(tester);

      final QSignature signature = controller.value;
      expect(signature.strokes, isNotEmpty);

      for (final List<Offset> stroke in signature.strokes) {
        for (final Offset point in stroke) {
          expect(point.dx, greaterThanOrEqualTo(inkInset));
          expect(point.dy, greaterThanOrEqualTo(inkInset));
          expect(
            point.dx,
            lessThanOrEqualTo(signature.size.width - inkInset),
            reason: 'a pan keeps reporting once the finger leaves the box',
          );
          expect(point.dy, lessThanOrEqualTo(signature.size.height - inkInset));
        }
      }
    });

    testWidgets('the filed mark is the one the user drew, not a cropped one', (
      WidgetTester tester,
    ) async {
      // The strokes go to `encodeSignatureAsPngDataUrl`, which rasterises into a
      // `size`-shaped image. An out-of-bounds point is cropped there, so a signature that
      // escaped the box on screen would be filed differing from the one confirmed.
      await pump(tester);
      await signPastTheEdges(tester);

      final QSignature signature = controller.value;
      final Rect bounds = Offset.zero & signature.size;
      for (final List<Offset> stroke in signature.strokes) {
        for (final Offset point in stroke) {
          expect(
            bounds.contains(point),
            isTrue,
            reason: '$point is outside $bounds',
          );
        }
      }
    });

    testWidgets('the canvas clips, so a round cap cannot straddle the border', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      await sign(tester);

      // Clamping keeps the path inside; the clip is what keeps the stroke's own width and
      // its caps off the frame.
      expect(canvasFinder(), paints..clipRRect());
    });

    testWidgets('drawing inside the box is untouched', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      final Rect canvas = tester.getRect(canvasFinder());
      final Offset start = canvas.center;
      final TestGesture gesture = await tester.startGesture(start);
      await gesture.moveTo(start + const Offset(30, 15));
      await gesture.up();
      await tester.pump();

      final QSignature signature = controller.value;
      // The clamp is a bound, not a transform: a stroke well inside keeps its own
      // geometry, so the mark is the one the finger made.
      expect(
        signature.strokes.single.last.dx - signature.strokes.single.first.dx,
        closeTo(30, 0.01),
      );
      expect(
        signature.strokes.single.last.dy - signature.strokes.single.first.dy,
        closeTo(15, 0.01),
      );
    });
  });

  testWidgets('the captured signature carries its coordinate space', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await sign(tester);

    final QSignature signature = controller.value;
    expect(signature.size, isNot(Size.zero));
    for (final List<Offset> stroke in signature.strokes) {
      for (final Offset point in stroke) {
        expect(point.dx, greaterThanOrEqualTo(0));
        expect(point.dy, greaterThanOrEqualTo(0));
      }
    }
  });
}
