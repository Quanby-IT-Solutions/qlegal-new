import 'dart:ui' show FakeViewPadding;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Walk 2026-10-15: with the keyboard up on Sign in, the trust footer rode up with the
/// shrunken page and covered "Forgot password?" and the Sign in button.
///
/// The keyboard is set on the test view, under a resizing [Scaffold], because that is how
/// the app holds it: the Scaffold strips the inset from its body's media query, which is
/// why a check on `MediaQuery` reads zero there and never fires.
void main() {
  Widget app() => MaterialApp(
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: const Scaffold(
      body: Column(children: <Widget>[Spacer(), QTrustFooter()]),
    ),
  );

  testWidgets('the seals show when the keyboard is closed', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(app());
    expect(find.byType(Image), findsNWidgets(2));
  });

  testWidgets('the band steps aside while the keyboard is open', (
    WidgetTester tester,
  ) async {
    tester.view.viewInsets = const FakeViewPadding(bottom: 900);
    addTearDown(tester.view.resetViewInsets);
    await tester.pumpWidget(app());
    expect(find.byType(Image), findsNothing);
    expect(tester.getSize(find.byType(QTrustFooter)).height, 0);
  });
}
