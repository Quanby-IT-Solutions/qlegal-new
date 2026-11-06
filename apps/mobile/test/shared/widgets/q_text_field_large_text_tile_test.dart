import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// MQA-13 finding E: at 200% text on a 375-point phone the boxed field's icon tile grew
/// to a third of the field's width, leaving about nine visible characters of a typed
/// email. From 1.5x the tile is dropped and the label and input take the full width,
/// as the sign-up fields already do (Miguel, 2026-11-06).
void main() {
  Future<void> pump(WidgetTester tester, double scale) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: MediaQuery(
          data: MediaQueryData(
            size: const Size(375, 667),
            textScaler: TextScaler.linear(scale),
          ),
          child: Scaffold(
            body: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: QTextField(
                label: 'Email address',
                hintText: 'Enter your email address',
                controller: TextEditingController(),
                leadingIcon: const Icon(Icons.email_outlined),
              ),
            ),
          ),
        ),
      ),
    );
  }

  testWidgets('at 100% the boxed field shows its icon tile', (
    WidgetTester tester,
  ) async {
    await pump(tester, 1);
    expect(find.byIcon(Icons.email_outlined), findsOneWidget);
  });

  testWidgets(
    'at 1.5x and above the tile is dropped and the input takes the width',
    (WidgetTester tester) async {
      for (final double scale in <double>[1.5, 2]) {
        await pump(tester, scale);
        expect(
          find.byIcon(Icons.email_outlined),
          findsNothing,
          reason: 'tile still drawn at ${scale}x',
        );
        final double inputWidth = tester
            .getSize(find.byType(EditableText))
            .width;
        // 375 less the 24-point page padding each side and the card's own insets.
        expect(
          inputWidth,
          greaterThan(280),
          reason: 'input squeezed at ${scale}x',
        );
        expect(find.text('Email address'), findsOneWidget);
        expect(tester.takeException(), isNull);
      }
    },
  );
}
