import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/q_word_safe_text.dart';

/// NTF-22 — text wraps between words and never inside one. At the largest OS text size a
/// single word can be wider than the screen, and Flutter then breaks it mid-word
/// ("Notification" / "s"); this shrinks the text just enough for the widest word to fit,
/// and only then.
void main() {
  const TextStyle style = TextStyle(fontSize: 32);

  Future<void> pump(WidgetTester tester, String text, double scale) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: MediaQueryData(
            size: const Size(375, 667),
            textScaler: TextScaler.linear(scale),
          ),
          child: Scaffold(
            body: Padding(
              padding: const EdgeInsets.all(16),
              child: QWordSafeText(text, style: style),
            ),
          ),
        ),
      ),
    );
  }

  /// Every word's glyphs sit on one line: no word is broken across two.
  void expectNoWordBroken(WidgetTester tester, String text) {
    final RenderParagraph paragraph = tester.renderObject<RenderParagraph>(
      find.text(text),
    );
    int start = 0;
    for (final String word in text.split(' ')) {
      final Set<double> tops = paragraph
          .getBoxesForSelection(
            TextSelection(baseOffset: start, extentOffset: start + word.length),
          )
          .map((TextBox b) => b.top)
          .toSet();
      expect(tops, hasLength(1), reason: '"$word" is broken across lines');
      start += word.length + 1;
    }
  }

  testWidgets('at 3.1x a long word shrinks to fit instead of breaking', (
    WidgetTester tester,
  ) async {
    await pump(tester, 'Good afternoon, MIGUEL!', 3.1);
    expectNoWordBroken(tester, 'Good afternoon, MIGUEL!');
    expect(tester.takeException(), isNull);
  });

  testWidgets('a single long word stays whole at 3.1x', (
    WidgetTester tester,
  ) async {
    await pump(tester, 'Notifications', 3.1);
    expectNoWordBroken(tester, 'Notifications');
  });

  testWidgets('when every word fits, nothing is shrunk', (
    WidgetTester tester,
  ) async {
    await pump(tester, 'My documents', 1);
    final Text text = tester.widget<Text>(find.text('My documents'));
    expect(text.style?.fontSize, 32);
    expect(text.textScaler, isNull);
  });
}
