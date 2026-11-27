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
            onOpenSupportSite: () {},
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

  // MQA-8 F2: at large text (seen at 200%) a stacked row with a short question sat
  // indented, and only its text took taps. Pumped at 140%, just past the 130% where rows
  // stack, on a 600-wide surface: the test font's glyphs are wide enough that on a phone
  // width every question fills its row and the centring cannot show.
  testWidgets(
    'at large text a short question row is flush left and taps across',
    (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(600, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final List<String> opened = <String>[];
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(1.4)),
            child: child!,
          ),
          home: Scaffold(
            body: HelpScreen(
              contact: none,
              onChat: () {},
              onCall: () {},
              onOpenFaq: (FaqItem item) => opened.add(item.question),
              onBrowseQuestions: () {},
              onRefresher: () {},
              onOpenTopic: (HelpEntry _) {},
              onOpenSupportSite: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final AppL10n l10n = AppL10n.of(tester.element(find.byType(HelpScreen)));

      final Finder short = find.byKey(const ValueKey<String>('help-faq-0'));
      final Finder long = find.byKey(const ValueKey<String>('help-faq-1'));
      await tester.scrollUntilVisible(long, 200);
      await tester.pumpAndSettle();
      expect(
        tester.getTopLeft(find.text(l10n.helpFaqJuratQuestion)).dx,
        tester.getTopLeft(find.text(l10n.helpFaqCostQuestion)).dx,
      );

      await tester.scrollUntilVisible(short, -200);
      await tester.pumpAndSettle();
      final Rect row = tester.getRect(short);
      await tester.tapAt(Offset(row.right - 24, row.center.dy));
      await tester.pumpAndSettle();
      expect(opened, <String>[l10n.helpFaqJuratQuestion]);
    },
  );
}
