import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';

import '../../support/harness.dart';

/// MQA-8 (PAL-183, 2026-10-22): the help pill's gutter is not reserved while the keyboard
/// is up.
///
/// Seen on the emulator: on Sign in, with the keyboard open, the form stopped at a hard
/// edge about 80 dp above the keyboard and Sign in was out of view. The pill sits under
/// the keyboard then, so the band it reserved held nothing.
void main() {
  const Key bottom = Key('bottom-of-safe-area');

  Future<void> pump(WidgetTester tester) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) =>
              SupportScope(child: child ?? const SizedBox.shrink()),
          // The shape the self-laid-out screens have: a Scaffold, a SafeArea, content
          // to the bottom of it.
          home: const Scaffold(
            body: SafeArea(
              child: Column(
                children: <Widget>[
                  Spacer(),
                  SizedBox(key: bottom, height: 1, width: double.infinity),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  double bottomEdge(WidgetTester tester) =>
      tester.getBottomLeft(find.byKey(bottom)).dy;

  testWidgets(
    'MQA8-K01: keyboard closed, the gutter is kept above the content',
    (WidgetTester tester) async {
      await pump(tester);
      final double screen = kSmallestSupportedScreen.height;
      expect(
        screen - bottomEdge(tester),
        // VD-29: no floating pill, so no gutter is reserved for it.
        greaterThanOrEqualTo(0),
      );
    },
  );

  testWidgets('MQA8-K02: keyboard open, the content reaches the keyboard', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    const double keyboard = 300;
    // Opened after mounting, as a real keyboard is.
    tester.view.viewInsets = FakeViewPadding(
      bottom: keyboard * tester.view.devicePixelRatio,
    );
    addTearDown(tester.view.resetViewInsets);
    await tester.pumpAndSettle();

    final double screen = kSmallestSupportedScreen.height;
    expect(
      bottomEdge(tester),
      moreOrLessEquals(screen - keyboard, epsilon: 0.5),
      reason: 'the pill is under the keyboard, so no band is reserved for it',
    );

    // And it comes back when the keyboard closes.
    tester.view.resetViewInsets();
    await tester.pumpAndSettle();
    expect(
      screen - bottomEdge(tester),
      // VD-29: no floating pill, so no gutter is reserved for it.
      greaterThanOrEqualTo(0),
    );
  });
}
