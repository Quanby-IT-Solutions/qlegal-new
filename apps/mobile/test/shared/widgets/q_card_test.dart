import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

void main() {
  testWidgets('a surface card uses the reference-board card radius', (
    WidgetTester tester,
  ) async {
    await pumpComponent(tester, const QCard(child: Text('Document')));

    final DecoratedBox surface = tester.widget<DecoratedBox>(
      find.byType(DecoratedBox).last,
    );
    final BoxDecoration decoration = surface.decoration as BoxDecoration;
    expect(decoration.borderRadius, AppRadius.cardAll);
  });
}
