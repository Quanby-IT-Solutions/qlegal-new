import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';

import 'harness.dart';

class SnapshotRenderResult {
  const SnapshotRenderResult({
    required this.height,
    required this.tapTargets,
    required this.hasText,
    required this.textHeight,
  });

  final double height;
  final int tapTargets;
  final double textHeight;
  final bool hasText;
}

void assertSnapshotGrowsWithScale(
  Map<double, double> heights,
  String name, {
  required bool rendersText,
}) {
  if (!rendersText) return;
  final List<double> scales = heights.keys.toList()..sort();
  for (int index = 1; index < scales.length; index++) {
    final double smaller = heights[scales[index - 1]]!;
    final double larger = heights[scales[index]]!;
    expect(
      larger,
      greaterThan(smaller),
      reason:
          '$name renders ${larger.toStringAsFixed(1)}dp of text at '
          '${scales[index]}× and ${smaller.toStringAsFixed(1)}dp at '
          '${scales[index - 1]}× — it did not grow with the text, which means '
          'a fixed-height text container or clipped text (DES-20).',
    );
  }
}

Future<void> checkSnapshotOsAccessibilitySettings(
  WidgetTester tester, {
  required WidgetBuilder builder,
  required Locale locale,
  required Size surfaceSize,
  required String? fontFamily,
  required String name,
  required PumpChrome chrome,
}) async {
  for (final ({String label, bool boldText, bool highContrast}) setting
      in <({String label, bool boldText, bool highContrast})>[
        (label: 'bold text', boldText: true, highContrast: false),
        (label: 'high contrast', boldText: false, highContrast: true),
      ]) {
    await pumpComponent(
      tester,
      Builder(builder: builder),
      textScale: 2.0,
      locale: locale,
      surfaceSize: surfaceSize,
      theme: AppTheme.light(fontFamily: fontFamily),
      boldText: setting.boldText,
      highContrast: setting.highContrast,
      chrome: chrome,
    );

    expect(
      tester.takeException(),
      isNull,
      reason: '$name overflows at 200% with ${setting.label} enabled (SF-09)',
    );
    for (final RenderParagraph paragraph
        in tester.renderObjectList<RenderParagraph>(find.byType(Text))) {
      expect(
        paragraph.didExceedMaxLines,
        isFalse,
        reason:
            '$name truncates "${paragraph.text.toPlainText()}" at 200% with '
            '${setting.label} enabled (SF-09)',
      );
    }
  }
}
