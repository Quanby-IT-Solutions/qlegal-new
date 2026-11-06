import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/data/support_tickets.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/support_message_route.dart';

class _Recording implements SupportTickets {
  final List<bool> signedInFlags = <bool>[];
  @override
  Future<SupportTicketReceipt> submit(
    SupportTicketDraft draft, {
    bool asSignedInUser = false,
  }) async {
    signedInFlags.add(asSignedInUser);
    return const SupportTicketReceipt(reference: '4821');
  }
}

/// MQA-13 V: the signed-out message form sends without a session and shows the
/// reference the server gives back.
void main() {
  testWidgets(
    'signed out, a message goes by the anonymous route and gets a reference',
    (WidgetTester tester) async {
      final _Recording tickets = _Recording();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            supportTicketsProvider.overrideWithValue(tickets),
            hasValidSessionProvider.overrideWithValue(false),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: const SupportMessageRoute(),
          ),
        ),
      );
      await tester.pump();

      final Finder fields = find.byType(TextField);
      await tester.enterText(fields.at(0), 'Juan Dela Cruz');
      await tester.enterText(fields.at(1), 'juan@example.ph');
      await tester.enterText(fields.last, 'I cannot sign in to my account.');
      await tester.ensureVisible(find.text('Send message'));
      await tester.tap(find.text('Send message'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));

      expect(tickets.signedInFlags, <bool>[false]);
      expect(find.textContaining('Reference 4821'), findsWidgets);
    },
  );
}
