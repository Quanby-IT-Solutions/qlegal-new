import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/recovery.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/recovery_email_screen.dart';

/// MQA-13 (iOS walk, 2026-11-06): on "Reset your password", the keyboard's return key
/// did nothing; only the button sent the link. Sign in sends on return, so the one-field
/// form that follows it should too.
void main() {
  testWidgets('MQA13-reset the return key sends the reset link', (
    WidgetTester tester,
  ) async {
    final List<String> sent = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Builder(
          builder: (BuildContext context) => MediaQuery(
            data: MediaQuery.of(context).copyWith(disableAnimations: true),
            child: AnalyticsScope(
              service: AnalyticsService.disabled(),
              child: RecoveryEmailScreen(
                onSend: (String email) async {
                  sent.add(email);
                  return ResetEmailOutcome.sent;
                },
                onBack: () {},
                onTryAnotherWay: () {},
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pump();
    await tester.enterText(find.byType(EditableText), 'client@example.com');
    await tester.testTextInput.receiveAction(TextInputAction.send);
    await tester.pump();
    expect(sent, <String>['client@example.com']);
  });
}
