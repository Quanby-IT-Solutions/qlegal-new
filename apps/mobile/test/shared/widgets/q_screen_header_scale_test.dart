import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/q_screen_header.dart';

/// NTF-19 row 22, finding D — at the largest OS text size the avatar's initials stay on
/// one line inside the circle, on every screen that draws the shared header.
void main() {
  Future<void> pumpHeader(WidgetTester tester, double scale) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Builder(
          builder: (BuildContext context) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: TextScaler.linear(scale)),
            child: Scaffold(
              body: QScreenHeader(onOpenProfile: () {}, initials: 'MI'),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  int lineCount(WidgetTester tester) {
    final RenderParagraph paragraph = tester.renderObject<RenderParagraph>(
      find.text('MI'),
    );
    return paragraph
        .getBoxesForSelection(
          const TextSelection(baseOffset: 0, extentOffset: 2),
        )
        .map((TextBox b) => b.top)
        .toSet()
        .length;
  }

  for (final double scale in <double>[1, 2, 3.1]) {
    testWidgets('at ${scale}x the initials sit on one line inside the circle', (
      WidgetTester tester,
    ) async {
      await pumpHeader(tester, scale);

      expect(lineCount(tester), 1);
      final Rect circle = tester.getRect(
        find
            .ancestor(of: find.text('MI'), matching: find.byType(Container))
            .first,
      );
      final Rect letters = tester.getRect(find.text('MI'));
      expect(circle.size, const Size(48, 48));
      expect(
        circle.inflate(0.5).contains(letters.topLeft) &&
            circle.inflate(0.5).contains(letters.bottomRight),
        isTrue,
        reason: 'letters $letters spill out of the circle $circle',
      );
      expect(tester.takeException(), isNull);
    });
  }
}
