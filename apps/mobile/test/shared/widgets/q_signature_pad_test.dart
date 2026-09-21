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
