import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/presentation/screens/verify_document_screen.dart';

/// MQA-6 F2 (PAL-181): the Verify screen shows an empty reference field, so its "what this
/// proves" line must not speak of "this code"; the document card, which shows the code,
/// keeps the sentence that does.
void main() {
  testWidgets('MQA6-T01: the Verify screen explains the typed reference', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: VerifyDocumentScreen(onCheck: (String _) {}, onBack: () {}),
        ),
      ),
    );
    await tester.pump();

    expect(
      find.text(
        'Enter the reference printed on a notarized document to confirm it '
        'was notarized. Anyone can check it, without opening the document.',
      ),
      findsOneWidget,
    );
    expect(find.text(l10n.delVerificationExplainer), findsNothing);
    expect(find.textContaining('this code'), findsNothing);
  });
}
