import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/brand/page_backdrop.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme.dart';

/// `WN-008`, made real: a screen that sets a colour of its own on a fixed surface.
///
/// `onboarding-waves.svg` is authored in fixed near-white lavenders, budgeted against the
/// **light** lavender page. Dark mode flips the page and the text; it cannot flip a
/// baked-in asset. Drawn at full strength on the dark page the bands stayed near-white —
/// opaque blobs over the headline, and a pale slab under the reassurance footer where
/// `onSurfaceMuted` measured 1.59:1 against its own background.
void main() {
  /// Relative luminance, WCAG 2.x.
  double luminance(Color c) {
    double channel(double v) {
      final double s = v / 255;
      return s <= 0.03928
          ? s / 12.92
          : math.pow((s + 0.055) / 1.055, 2.4).toDouble();
    }

    return 0.2126 * channel((c.r * 255).roundToDouble()) +
        0.7152 * channel((c.g * 255).roundToDouble()) +
        0.0722 * channel((c.b * 255).roundToDouble());
  }

  double contrast(Color a, Color b) {
    final double la = luminance(a);
    final double lb = luminance(b);
    return (math.max(la, lb) + 0.05) / (math.min(la, lb) + 0.05);
  }

  /// The lightest tint in `onboarding-waves.svg`, which is the worst case for text.
  const Color lightestWaveTint = Color(0xFFF6F2FC);

  Future<double> waveOpacityUnder(WidgetTester tester, Brightness b) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: b == Brightness.dark ? AppTheme.dark() : AppTheme.light(),
        // Empty motifs draws the waves alone, so exactly one SvgPicture is in the tree.
        home: const QPageBackdrop(child: SizedBox.shrink()),
      ),
    );
    await tester.pump();
    final Finder opacity = find.ancestor(
      of: find.byType(SvgPicture),
      matching: find.byType(Opacity),
    );
    expect(opacity, findsOneWidget);
    return tester.widget<Opacity>(opacity).opacity;
  }

  testWidgets('the bands stay at full strength on the light page', (
    WidgetTester tester,
  ) async {
    expect(await waveOpacityUnder(tester, Brightness.light), 1.0);
  });

  testWidgets('the bands fade on the dark page', (WidgetTester tester) async {
    final double dark = await waveOpacityUnder(tester, Brightness.dark);
    expect(dark, lessThan(1.0));
    expect(dark, greaterThan(0.0), reason: 'faded, not deleted');
  });

  testWidgets('the faded value still clears the contrast floor', (
    WidgetTester tester,
  ) async {
    final double alpha = await waveOpacityUnder(tester, Brightness.dark);

    // The worst case a reader meets: the lightest band composited over the dark page,
    // with the weaker of the two dark foregrounds on top of it.
    final Color blended = Color.lerp(
      AppDarkColors.surface,
      lightestWaveTint,
      alpha,
    )!;
    final double ratio = contrast(AppDarkColors.onSurfaceMuted, blended);

    expect(
      ratio,
      greaterThanOrEqualTo(4.5),
      reason:
          'onSurfaceMuted reads at ${ratio.toStringAsFixed(2)}:1 over the faded band. '
          'The floor breaks at alpha 0.255; at the 1.0 this shipped with it was 1.59:1.',
    );
  });
}
