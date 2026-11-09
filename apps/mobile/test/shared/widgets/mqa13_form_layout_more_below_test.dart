import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/q_form_layout.dart';

import '../../support/harness.dart';

/// FND-2 / MQA-13 (`1109-28`): on a short phone the content ends at the pinned action's
/// edge and a card cut there reads as the bottom of the page. The action region now casts
/// a shadow while the content continues below it, and none at the end.
void main() {
  Future<void> mount(WidgetTester tester, {required int rows}) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: Scaffold(
          body: QFormLayout(
            primaryAction: FilledButton(
              onPressed: () {},
              child: const Text('Submit'),
            ),
            children: <Widget>[
              for (int i = 0; i < rows; i++)
                SizedBox(height: 80, child: Text('row $i')),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  bool shadowed(WidgetTester tester) {
    final DecoratedBox band = tester.widget<DecoratedBox>(
      find
          .descendant(
            of: find.byKey(const Key('q-form-action-region')),
            matching: find.byType(DecoratedBox),
          )
          .first,
    );
    final List<BoxShadow>? shadows =
        (band.decoration as BoxDecoration).boxShadow;
    return shadows != null && shadows.isNotEmpty;
  }

  testWidgets('MQA13-FND2 more content below: the action casts a shadow; at '
      'the end it does not', (WidgetTester tester) async {
    await mount(tester, rows: 20);
    expect(shadowed(tester), isTrue);

    await tester.drag(
      find.byKey(const Key('q-form-content-scroll')),
      const Offset(0, -5000),
    );
    await tester.pumpAndSettle();
    expect(shadowed(tester), isFalse);

    await tester.drag(
      find.byKey(const Key('q-form-content-scroll')),
      const Offset(0, 300),
    );
    await tester.pumpAndSettle();
    expect(shadowed(tester), isTrue);
  });

  testWidgets('content that fits casts no shadow', (WidgetTester tester) async {
    await mount(tester, rows: 2);
    expect(shadowed(tester), isFalse);
  });
}
