import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/q_guidance_slot.dart';

/// NTF-22, found on the iOS re-check — a guidance slot's title broke mid-word at the
/// largest text size ("Notificatio" / "ns are turned off" on the blocked notice).
void main() {
  testWidgets('at 3.1x no word in a guidance title breaks', (
    WidgetTester tester,
  ) async {
    const String title = 'Notifications are turned off';
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: MediaQuery(
          data: const MediaQueryData(
            size: Size(375, 667),
            textScaler: TextScaler.linear(3.1),
          ),
          child: const Scaffold(
            body: SingleChildScrollView(
              padding: EdgeInsets.all(16),
              child: QGuidanceSlot(
                title: title,
                message: 'Turn them on in your phone settings.',
              ),
            ),
          ),
        ),
      ),
    );

    final RenderParagraph paragraph = tester.renderObject<RenderParagraph>(
      find.text(title),
    );
    int start = 0;
    for (final String word in title.split(' ')) {
      final Set<double> tops = paragraph
          .getBoxesForSelection(
            TextSelection(baseOffset: start, extentOffset: start + word.length),
          )
          .map((TextBox b) => b.top)
          .toSet();
      expect(tops, hasLength(1), reason: '"$word" is broken across lines');
      start += word.length + 1;
    }
    expect(tester.takeException(), isNull);
  });
}
