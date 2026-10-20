import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// MQA-8 F1 (device walk 2026-10-20): with no hotline configured — staging and
/// production both — "Call us. Speak with a support specialist." was offered and the tap
/// did nothing.
void main() {
  Future<void> pump(
    WidgetTester tester, {
    required SupportContact contact,
    bool chat = true,
  }) async {
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: HelpScreen(
            contact: contact,
            isChatAvailable: chat,
            onChat: () {},
            onCall: () {},
            onOpenFaq: (FaqItem _) {},
            onBrowseQuestions: () {},
            onRefresher: () {},
            onOpenTopic: (HelpEntry _) {},
            onLeaveMessage: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  const SupportContact none = SupportContact(hotline: '', hours: '');

  testWidgets('no hotline: no Call us row', (WidgetTester tester) async {
    await pump(tester, contact: none);

    expect(find.byKey(const Key('help-call-action')), findsNothing);
    expect(find.byKey(const Key('help-chat-action')), findsOneWidget);
  });

  testWidgets('a hotline: the row is there with the number', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      contact: const SupportContact(hotline: '(02) 8888 1234', hours: ''),
    );

    expect(find.byKey(const Key('help-call-action')), findsOneWidget);
    expect(find.textContaining('(02) 8888 1234'), findsWidgets);
  });

  testWidgets('nothing to offer: no empty card above the questions', (
    WidgetTester tester,
  ) async {
    await pump(tester, contact: none, chat: false);

    expect(find.byKey(const Key('help-call-action')), findsNothing);
    expect(find.byKey(const Key('help-chat-action')), findsNothing);
    final Finder group = find.byWidgetPredicate(
      (Widget w) => w.runtimeType.toString() == 'HelpActionGroup',
    );
    expect(
      find.descendant(of: group.first, matching: find.byType(QCard)),
      findsNothing,
    );
  });
}
