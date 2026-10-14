import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/data/published_faq_content.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/domain/lawyer_faq.dart';
import 'package:mobile/features/help/domain/published_faq.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';

import '../../support/harness.dart';

/// UI pass 1014 finding 9: a lawyer's Help tab listed the client's questions ("How much does
/// notarization cost?", "What IDs can I use?").
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('UIE9-T01 every chosen lawyer question exists in the ENP category', () {
    final List<PublishedFaq> chosen = lawyerCommonQuestions(publishedFaqs);
    expect(
      chosen.map((PublishedFaq f) => f.id),
      lawyerCommonQuestionIds,
      reason: 'a question the website renamed would silently leave the list',
    );
    for (final PublishedFaq faq in chosen) {
      expect(faq.category, lawyerFaqCategory);
    }
    expect(publishedFaqCategories, contains(lawyerFaqCategory));
  });

  Future<void> pumpHelp(
    WidgetTester tester, {
    required List<PublishedFaq> lawyer,
    required List<String> opened,
  }) => pumpComponent(
    tester,
    HelpScreen(
      contact: const SupportContact(hotline: '(02) 8888 1234', hours: '8am'),
      onChat: () {},
      onCall: () {},
      onOpenFaq: (FaqItem item) => opened.add('client:${item.question}'),
      onBrowseQuestions: () {},
      onRefresher: () {},
      onOpenTopic: (HelpEntry _) {},
      onLeaveMessage: () {},
      lawyerQuestions: lawyer,
      onOpenPublishedFaq: (PublishedFaq f) => opened.add('lawyer:${f.id}'),
    ),
    chrome: PumpChrome.bare,
    theme: AppTheme.light(),
  );

  testWidgets(
    'UIE9-T02 a lawyer sees lawyer questions and none of the client ones',
    (WidgetTester tester) async {
      final List<String> opened = <String>[];
      await pumpHelp(
        tester,
        lawyer: lawyerCommonQuestions(publishedFaqs),
        opened: opened,
      );
      final AppL10n l10n = tester.element(find.byType(HelpScreen)).l10n;
      for (final FaqItem item in FaqItem.all(l10n)) {
        expect(find.text(item.question), findsNothing, reason: item.question);
      }
      final PublishedFaq first = lawyerCommonQuestions(publishedFaqs).first;
      final Finder row = find.byKey(const ValueKey<String>('help-faq-0'));
      await tester.ensureVisible(row);
      await tester.pumpAndSettle();
      expect(find.text(first.question), findsOneWidget);
      await tester.tap(row);
      await tester.pump();
      expect(opened, <String>['lawyer:${first.id}']);
      // The full list is still one tap away, and so is support.
      expect(find.byKey(const Key('help-faq-browse')), findsOneWidget);
      expect(find.byKey(const Key('help-chat-action')), findsOneWidget);
    },
  );

  testWidgets('UIE9-T03 a client still sees the five bundled questions', (
    WidgetTester tester,
  ) async {
    await pumpHelp(tester, lawyer: const <PublishedFaq>[], opened: <String>[]);
    final AppL10n l10n = tester.element(find.byType(HelpScreen)).l10n;
    expect(find.text(FaqItem.all(l10n).first.question), findsOneWidget);
  });
}
