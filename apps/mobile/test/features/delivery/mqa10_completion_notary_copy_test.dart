import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/presentation/screens/completion_screen.dart';

/// MQA-10, iOS 2026-11-03: the notary opening their own sealed session was told "A copy
/// has been saved to your documents" and offered "Back to Home", the signer's words.
void main() {
  Future<AppL10n> pump(WidgetTester tester, {required bool forNotary}) async {
    tester.view.physicalSize = const Size(375, 1400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: CompletionScreen(
          onViewDocument: () {},
          onBackToHome: () {},
          onDownload: () {},
          onShare: () {},
          forNotary: forNotary,
        ),
      ),
    );
    await tester.pumpAndSettle();
    return AppL10n.delegate.load(AppLocale.english);
  }

  testWidgets('the notary reads the notary words', (WidgetTester tester) async {
    final AppL10n l10n = await pump(tester, forNotary: true);
    expect(find.text(l10n.delCompletedTitleNotary), findsOneWidget);
    expect(find.text(l10n.delCompletedBodyNotary), findsOneWidget);
    expect(find.text(l10n.delBackToAppointments), findsOneWidget);
    expect(find.text(l10n.delCompletedBody), findsNothing);
    expect(find.text(l10n.delBackToHome), findsNothing);
  });

  testWidgets('the signer keeps Annex A-2 screen 9', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await pump(tester, forNotary: false);
    expect(find.text(l10n.delCompletedTitle), findsOneWidget);
    expect(find.text(l10n.delCompletedBody), findsOneWidget);
    expect(find.text(l10n.delBackToHome), findsOneWidget);
  });
}
