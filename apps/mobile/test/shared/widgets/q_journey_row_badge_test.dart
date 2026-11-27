import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// MQA-13 finding G: at 200% text on a 375-point phone, the "Recommended" badge on the
/// recovery screen broke mid-word ("Recommende" / "d"). A badge is one short word; it
/// keeps that word whole, the same rule QWordSafeText gives every other label (NTF-22).
void main() {
  testWidgets('a row badge keeps its word whole at 200% on a 375-point phone', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: MediaQuery(
          data: const MediaQueryData(
            size: Size(375, 667),
            textScaler: TextScaler.linear(2),
          ),
          child: Scaffold(
            body: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: QJourneyRow(
                icon: QIcons.email,
                title: 'Reset password by email',
                detail: 'We will send a secure link to your registered email.',
                badge: 'Recommended',
                onTap: () {},
              ),
            ),
          ),
        ),
      ),
    );

    final RenderParagraph badge = tester.renderObject<RenderParagraph>(
      find.text('Recommended'),
    );
    final Set<double> lineTops = badge
        .getBoxesForSelection(
          const TextSelection(baseOffset: 0, extentOffset: 'Recommended'.length),
        )
        .map((TextBox b) => b.top)
        .toSet();
    expect(lineTops, hasLength(1), reason: '"Recommended" is broken across lines');
    expect(tester.takeException(), isNull);
  });
}
