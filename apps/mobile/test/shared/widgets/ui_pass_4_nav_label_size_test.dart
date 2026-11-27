import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/component_gallery.dart';
import '../../support/harness.dart';

/// UI pass 2026-10-14, finding 4: "Notifications" was drawn smaller than Home, Requests
/// and Help. Every label now shares one size, at every text scale and on both bars.
void main() {
  const List<String> labels = <String>[
    'Home',
    'Documents',
    'Notifications',
    'Help',
  ];

  /// What a label is painted at, after the scaler: the size a person sees.
  double painted(WidgetTester tester, String label) {
    final Text text = tester.widget<Text>(
      find.descendant(of: find.byType(QNavBar), matching: find.text(label)),
    );
    final BuildContext context = tester.element(find.text(label));
    final double base = text.style?.fontSize ?? 11;
    final TextScaler scaler =
        text.textScaler ?? MediaQuery.textScalerOf(context);
    return scaler.scale(base);
  }

  for (final bool fit in <bool>[false, true]) {
    for (final double scale in <double>[1.0, 1.5, 2.0, 3.0]) {
      testWidgets('UIP4-T01 — all four labels are one size '
          '(scale $scale, ${fit ? "single-line bar" : "wrapping bar"})', (
        WidgetTester tester,
      ) async {
        await pumpComponent(
          tester,
          QNavBar(
            destinations: ComponentGallery.annexA2Destinations(),
            selectedIndex: 0,
            onDestinationSelected: (int _) {},
            scaleLabelsToFit: fit,
          ),
          textScale: scale,
        );
        expect(tester.takeException(), isNull);
        final Set<double> sizes = <double>{
          for (final String l in labels) painted(tester, l).roundToDouble(),
        };
        expect(sizes, hasLength(1), reason: 'sizes seen: $sizes');
      });
    }
  }
}
