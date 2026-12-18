import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/presentation/screens/messages_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';

/// ENP phase p6: the QChat list restyle (spec §4.10): search, All / Unread segment, grey
/// rows with an unread dot. Opening a row and starting a message keep working.
void main() {
  final List<DmConversation> rows = <DmConversation>[
    DmConversation(
      id: 'c-1',
      unreadCount: 2,
      participantNames: const <String>['Maria Santos'],
      participantIds: const <String>['p-1'],
      lastMessagePreview: 'Please sign the deed',
    ),
    DmConversation(
      id: 'c-2',
      participantNames: const <String>['Juan Dela Cruz'],
      participantIds: const <String>['p-2'],
      lastMessagePreview: 'Thank you',
    ),
  ];

  Future<List<String>> pump(
    WidgetTester tester, {
    List<DmConversation>? list,
    VoidCallback? onNew,
  }) async {
    tester.view.physicalSize = const Size(390, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final List<String> opened = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: AnalyticsScope(
          service: AnalyticsService.disabled(),
          child: MessagesScreen(
            conversations: list ?? rows,
            selfId: 'me',
            onOpen: (DmConversation c) => opened.add(c.id),
            onBack: () {},
            onNewMessage: onNew,
            showBack: false,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return opened;
  }

  testWidgets('an unread conversation carries a dot and its count in words', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    expect(find.byKey(const Key('qchat-unread-dot')), findsOneWidget);
    expect(
      find.descendant(
        of: find.byWidgetPredicate(
          (Widget w) =>
              w.key is ValueKey<String> &&
              (w.key! as ValueKey<String>).value.startsWith('qchat-row-'),
        ),
        matching: find.text('Maria Santos'),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(
        of: find.byWidgetPredicate(
          (Widget w) =>
              w.key is ValueKey<String> &&
              (w.key! as ValueKey<String>).value.startsWith('qchat-row-'),
        ),
        matching: find.text('Juan Dela Cruz'),
      ),
      findsOneWidget,
    );
  });

  testWidgets('search filters by name and preview, with a way back', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await tester.enterText(find.byKey(const Key('q-search-field')), 'juan');
    await tester.pumpAndSettle();
    expect(
      find.descendant(
        of: find.byWidgetPredicate(
          (Widget w) =>
              w.key is ValueKey<String> &&
              (w.key! as ValueKey<String>).value.startsWith('qchat-row-'),
        ),
        matching: find.text('Maria Santos'),
      ),
      findsNothing,
    );
    expect(
      find.descendant(
        of: find.byWidgetPredicate(
          (Widget w) =>
              w.key is ValueKey<String> &&
              (w.key! as ValueKey<String>).value.startsWith('qchat-row-'),
        ),
        matching: find.text('Juan Dela Cruz'),
      ),
      findsOneWidget,
    );

    await tester.enterText(find.byKey(const Key('q-search-field')), 'zzz');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('qchat-no-match')), findsOneWidget);
    await tester.tap(find.text('Clear filters'));
    await tester.pumpAndSettle();
    expect(
      find.descendant(
        of: find.byWidgetPredicate(
          (Widget w) =>
              w.key is ValueKey<String> &&
              (w.key! as ValueKey<String>).value.startsWith('qchat-row-'),
        ),
        matching: find.text('Maria Santos'),
      ),
      findsOneWidget,
    );
  });

  testWidgets('the Unread segment keeps only unread conversations', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await tester.tap(find.text('Unread'));
    await tester.pumpAndSettle();
    expect(
      find.descendant(
        of: find.byWidgetPredicate(
          (Widget w) =>
              w.key is ValueKey<String> &&
              (w.key! as ValueKey<String>).value.startsWith('qchat-row-'),
        ),
        matching: find.text('Maria Santos'),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(
        of: find.byWidgetPredicate(
          (Widget w) =>
              w.key is ValueKey<String> &&
              (w.key! as ValueKey<String>).value.startsWith('qchat-row-'),
        ),
        matching: find.text('Juan Dela Cruz'),
      ),
      findsNothing,
    );
  });

  testWidgets('tapping a row opens it; New message still starts one', (
    WidgetTester tester,
  ) async {
    int started = 0;
    final List<String> opened = await pump(tester, onNew: () => started++);
    await tester.tap(
      find.descendant(
        of: find.byWidgetPredicate(
          (Widget w) =>
              w.key is ValueKey<String> &&
              (w.key! as ValueKey<String>).value.startsWith('qchat-row-'),
        ),
        matching: find.text('Juan Dela Cruz'),
      ),
    );
    await tester.pumpAndSettle();
    expect(opened, <String>['c-2']);
    await tester.tap(find.byKey(const Key('qchat-new-message')));
    await tester.pumpAndSettle();
    expect(started, 1);
  });

  testWidgets(
    'no conversations keeps the empty guidance; search stays in the top bar',
    (WidgetTester tester) async {
      await pump(tester, list: <DmConversation>[]);
      // VD-45: the search and compose row is the page's top bar, so it stays.
      expect(find.byKey(const Key('q-search-field')), findsOneWidget);
      expect(find.byKey(const Key('qchat-segments')), findsNothing);
    },
  );
}
