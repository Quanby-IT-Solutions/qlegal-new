import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// MQA-6 F3 / MQA-3 (iPhone, 2026-10-20): on Scan a QR code and Verify, "← Back" sat in
/// the middle of the screen, because those screens stretch their column and the tap
/// target's Center filled the row.
void main() {
  Future<void> pump(WidgetTester tester, CrossAxisAlignment alignment) async {
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: Scaffold(
          body: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: alignment,
              children: <Widget>[QBackControl(label: 'Back', onPressed: () {})],
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  for (final CrossAxisAlignment alignment in <CrossAxisAlignment>[
    CrossAxisAlignment.stretch,
    CrossAxisAlignment.start,
  ]) {
    testWidgets('Back sits at the start under $alignment', (
      WidgetTester tester,
    ) async {
      await pump(tester, alignment);
      final Rect arrow = tester.getRect(find.byIcon(Icons.arrow_back));
      expect(arrow.left, lessThan(40));
    });
  }
}
