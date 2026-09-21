import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/presentation/widgets/session_chat_panel.dart';

/// `WN-205` — the in-session message panel.
void main() {
  SessionMessage message(String id, String who, String body) => SessionMessage(
    id: id,
    senderId: who,
    senderName: who == 'me' ? 'You' : 'Atty. Vega',
    body: body,
    sentAt: DateTime.utc(2026, 9, 2, 12),
  );

  Widget panel({
    List<SessionMessage> messages = const <SessionMessage>[],
    required Future<bool> Function(String) onSend,
    bool failedToSend = false,
    bool isSending = false,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: SessionChatPanel(
        messages: messages,
        selfUserId: 'me',
        onSend: onSend,
        onClose: () {},
        failedToSend: failedToSend,
        isSending: isSending,
      ),
    ),
  );

  testWidgets('an empty panel says who writes here', (
    WidgetTester tester,
  ) async {
    // A silent panel must not read as a broken one.
    await tester.pumpWidget(panel(onSend: (_) async => true));
    await tester.pump();
    expect(find.textContaining('No messages yet'), findsOneWidget);
  });

  testWidgets('every message names its sender', (WidgetTester tester) async {
    // This is a record of a legal proceeding: who said what cannot rest on which side of
    // the screen a bubble sits (SF-07).
    await tester.pumpWidget(
      panel(
        messages: <SessionMessage>[
          message('1', 'enp', 'Please hold up your ID'),
          message('2', 'me', 'Here it is'),
        ],
        onSend: (_) async => true,
      ),
    );
    await tester.pump();

    expect(find.text('Atty. Vega'), findsOneWidget);
    expect(find.text('You'), findsOneWidget);
    expect(find.text('Please hold up your ID'), findsOneWidget);
  });

  testWidgets('a failed send keeps the text and says so', (
    WidgetTester tester,
  ) async {
    // Losing a sentence someone typed during a notarisation is worse than the failure.
    await tester.pumpWidget(
      panel(onSend: (_) async => false, failedToSend: true),
    );
    await tester.pump();

    await tester.enterText(find.byType(TextField), 'I have a question');
    await tester.tap(find.byIcon(Icons.send));
    await tester.pumpAndSettle();

    expect(find.text('I have a question'), findsOneWidget);
    expect(find.textContaining("didn't send"), findsOneWidget);
  });

  testWidgets('a successful send clears the field', (
    WidgetTester tester,
  ) async {
    final List<String> sent = <String>[];
    await tester.pumpWidget(
      panel(
        onSend: (String body) async {
          sent.add(body);
          return true;
        },
      ),
    );
    await tester.pump();

    await tester.enterText(find.byType(TextField), '  Yes, I can hear you  ');
    await tester.tap(find.byIcon(Icons.send));
    await tester.pumpAndSettle();

    expect(sent, <String>['Yes, I can hear you'], reason: 'trimmed');
    expect(find.text('  Yes, I can hear you  '), findsNothing);
  });

  testWidgets('an empty message is not sendable', (WidgetTester tester) async {
    final List<String> sent = <String>[];
    await tester.pumpWidget(
      panel(
        onSend: (String body) async {
          sent.add(body);
          return true;
        },
      ),
    );
    await tester.pump();

    await tester.enterText(find.byType(TextField), '   ');
    await tester.tap(find.byIcon(Icons.send));
    await tester.pumpAndSettle();
    expect(sent, isEmpty);
  });

  testWidgets('sending twice while in flight posts once (SF-08)', (
    WidgetTester tester,
  ) async {
    // A duplicate line in a legal record is not a cosmetic problem.
    await tester.pumpWidget(panel(isSending: true, onSend: (_) async => true));
    await tester.pump();
    final IconButton send = tester.widget<IconButton>(
      find.ancestor(
        of: find.byIcon(Icons.send),
        matching: find.byType(IconButton),
      ),
    );
    expect(send.onPressed, isNull);
  });
}
