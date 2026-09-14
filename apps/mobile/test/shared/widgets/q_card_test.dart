import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

void main() {
  testWidgets('a surface card applies the reference-board content inset', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      const SizedBox(
        width: 160,
        child: QCard(
          child: SizedBox(key: Key('card-content'), width: 120, height: 40),
        ),
      ),
    );

    final Rect card = tester.getRect(find.byType(QCard));
    final Rect content = tester.getRect(find.byKey(const Key('card-content')));
    expect(content.left - card.left, AppSpacing.lg);
    expect(content.top - card.top, AppSpacing.lg);
    expect(card.right - content.right, AppSpacing.lg);
    expect(card.bottom - content.bottom, AppSpacing.lg);
  });
}
