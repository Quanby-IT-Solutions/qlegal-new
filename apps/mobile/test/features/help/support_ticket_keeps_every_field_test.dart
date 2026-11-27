import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/data/support_tickets.dart';
import 'package:mobile/features/help/presentation/screens/support_ticket_screen.dart';

/// Found building MQA-13 V: each field built its change from the draft the screen was
/// last given, and its callers store changes without rebuilding it. Typing name, then
/// email, then the concern left only the concern, so a form filled in by hand (every
/// signed-out user) could never pass its own validation.
void main() {
  testWidgets('typing every field keeps every field', (
    WidgetTester tester,
  ) async {
    SupportTicketDraft? last;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: SupportTicketScreen(
            draft: const SupportTicketDraft(helpTopic: 'signing_in'),
            // Stored, not rebuilt: the way both callers hold it.
            onChanged: (SupportTicketDraft next) => last = next,
            onSend: () {},
            onBack: () {},
          ),
        ),
      ),
    );

    final Finder fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'Juan Dela Cruz');
    await tester.enterText(fields.at(1), 'juan@example.ph');
    await tester.enterText(fields.last, 'I cannot sign in.');

    expect(last?.name, 'Juan Dela Cruz');
    expect(last?.email, 'juan@example.ph');
    expect(last?.concern, 'I cannot sign in.');
    expect(last?.helpTopic, 'signing_in');
    expect(last?.isComplete, isTrue);
  });
}
