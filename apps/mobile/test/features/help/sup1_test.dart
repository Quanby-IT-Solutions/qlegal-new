import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/help/data/help_content_source.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/features/help/presentation/screens/help_topic_screen.dart';

import '../../core/shell/in_memory_secure_store.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// SUP-1 — FR-SUP-04, FR-SUP-05, FR-SUP-07; SF-15; NFR-OFF-04; DES-32.
void main() {
  const SupportContact contact = SupportContact(
    hotline: '(02) 8888 1234',
    hours: '8am to 8pm',
  );

  Widget wrap(Widget child, {String key = 'k'}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(key: ValueKey<String>(key), body: child),
  );

  Widget help({
    HelpEntry? contextual,
    bool isOffline = false,
    VoidCallback? onChat,
    VoidCallback? onCall,
    VoidCallback? onRefresher,
    void Function(FaqItem)? onFaq,
    void Function(HelpEntry)? onTopic,
    VoidCallback? onBrowseQuestions,
    VoidCallback? onOpenSupportSite,
  }) => wrap(
    HelpScreen(
      contact: contact,
      contextualEntry: contextual,
      isOffline: isOffline,
      onChat: onChat ?? () {},
      onCall: onCall ?? () {},
      onRefresher: onRefresher ?? () {},
      onBrowseQuestions: onBrowseQuestions ?? () {},
      onOpenFaq: onFaq ?? (FaqItem _) {},
      onOpenSupportSite: onOpenSupportSite ?? () {},
      onOpenTopic: onTopic ?? (HelpEntry _) {},
    ),
    key: '$isOffline-${contextual?.topic}',
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 5 (the one the DoD turns into a gate) — every screen has help or an exemption.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SUP1-T01 — every registry topic has help, or a filed exemption', () {
    testWidgets('nothing the registry publishes is uncovered', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(help());
      final AppL10n l10n = AppL10n.of(tester.element(find.byType(HelpScreen)));

      // Keyed to the **same registry** FND-4's inventory audit uses, which is the ticket's
      // own technical note and what makes this checkable rather than assumed.
      expect(
        HelpCatalogue.uncovered(l10n),
        isEmpty,
        reason:
            'a screen with no help entry and no exemption is the DoD failing',
      );
      expect(
        HelpCatalogue.orphaned(l10n),
        isEmpty,
        reason:
            'an entry no route points at is dead help, which drifts just as quietly',
      );
      // The audit is not vacuous: there are genuinely topics to cover.
      expect(HelpCatalogue.publishedTopics().length, greaterThanOrEqualTo(15));
    });

    testWidgets('the exemption list is a real mechanism, and is empty today', (
      WidgetTester tester,
    ) async {
      // The DoD allows "a filed exemption", so the mechanism exists — but nothing uses it.
      // An exemption would appear here, in a diff, with its reason.
      expect(HelpCatalogue.exemptions, isEmpty);
      await tester.pumpWidget(help());
    });

    testWidgets('every entry has a title and a body, never a heading alone', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(help());
      final AppL10n l10n = AppL10n.of(tester.element(find.byType(HelpScreen)));
      for (final HelpEntry entry in HelpCatalogue.of(l10n).values) {
        expect(entry.title.trim(), isNotEmpty, reason: entry.topic);
        expect(entry.body.trim(), isNotEmpty, reason: entry.topic);
        expect(
          entry.body.split(RegExp(r'\s+')).length,
          greaterThan(10),
          reason:
              '${entry.topic} must answer something, not just name the screen',
        );
      }
    });

    testWidgets('help resolves from a route path through the registry', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(help());
      final AppL10n l10n = AppL10n.of(tester.element(find.byType(HelpScreen)));

      final HelpEntry? liveness = HelpCatalogue.forPath(
        l10n,
        AppRoutes.liveness,
      );
      expect(liveness, isNotNull);
      expect(liveness!.topic, 'identity_verification');

      expect(HelpCatalogue.forPath(l10n, '/not-a-route'), isNull);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — contextual help, escalation one tap away (FR-SUP-04).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SUP1-T02 — FR-SUP-04: this screen\'s questions, not a manual', () {
    testWidgets('the screen you came from is offered first', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(help());
      final AppL10n l10n = AppL10n.of(tester.element(find.byType(HelpScreen)));
      expect(find.text(l10n.helpAboutThisScreen), findsNothing);

      final HelpEntry entry = HelpCatalogue.of(l10n)['video_session']!;
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpWidget(help(contextual: entry));
      expect(find.text(l10n.helpAboutThisScreen), findsOneWidget);
      expect(find.text(entry.title), findsOneWidget);
    });

    testWidgets('escalation is on the answer screen, not only the list', (
      WidgetTester tester,
    ) async {
      int chats = 0;
      int calls = 0;
      await tester.pumpWidget(
        wrap(
          HelpTopicScreen(
            title: 'What is a jurat?',
            body: 'A jurat is a notarial act.',
            onChat: () => chats++,
            onCall: () => calls++,
            onBack: () {},
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(HelpTopicScreen)),
      );

      // The moment a person decides the written answer is not enough is the moment they
      // are reading it.
      expect(find.text(l10n.helpStillStuck), findsOneWidget);
      await tester.tap(find.text(l10n.helpChat));
      await tester.pump();
      await tester.tap(find.text(l10n.helpCall));
      await tester.pump();
      expect(chats, 1);
      expect(calls, 1);
    });

    testWidgets('offline, chat is disabled with a reason and calling is not', (
      WidgetTester tester,
    ) async {
      int chats = 0;
      int calls = 0;
      await tester.pumpWidget(
        wrap(
          HelpTopicScreen(
            title: 'What is a jurat?',
            body: 'A jurat is a notarial act.',
            isOffline: true,
            onChat: () => chats++,
            onCall: () => calls++,
            onBack: () {},
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(HelpTopicScreen)),
      );

      await tester.tap(find.text(l10n.helpChat), warnIfMissed: false);
      await tester.pump();
      expect(
        chats,
        0,
        reason: 'a chat that can never connect is worse than a reason',
      );
      expect(find.text(l10n.helpOfflineNotice), findsOneWidget);

      // Calling works without a connection — a phone call is not an internet call.
      await tester.tap(find.text(l10n.helpCall));
      await tester.pump();
      expect(calls, 1);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — the FAQ and the refresher (FR-SUP-05).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SUP1-T03 — FR-SUP-05: the FAQ and the refresher', () {
    testWidgets('the proposed design\'s five questions are all present', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(help());
      final AppL10n l10n = AppL10n.of(tester.element(find.byType(HelpScreen)));

      expect(find.text(l10n.helpTitle), findsOneWidget);
      expect(find.text(l10n.helpCommonQuestions), findsOneWidget);
      for (final String question in <String>[
        'What is a jurat?',
        'How much does notarization cost?',
        'Is online notarization legal?',
        'What IDs can I use?',
        'Can someone help me on the phone?',
      ]) {
        expect(find.text(question), findsOneWidget, reason: question);
      }
      expect(FaqItem.all(l10n), hasLength(5));
    });

    testWidgets('the refresher is reachable and opens ONB-2\'s screen', (
      WidgetTester tester,
    ) async {
      int refresher = 0;
      await tester.pumpWidget(help(onRefresher: () => refresher++));

      await tester.scrollUntilVisible(
        find.byKey(const Key('help-refresher-action')),
        200,
        scrollable: find.byType(Scrollable),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('help-refresher-action')));
      await tester.pump();
      expect(refresher, 1);
      // Two "how it works" explanations would drift apart, and the approved one is ONB-2's.
      expect(RouteRegistry.byPath(AppRoutes.howItWorks), isNotNull);
    });

    testWidgets('the hotline is FND-4\'s, not a second constant', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(help());
      final AppL10n l10n = AppL10n.of(tester.element(find.byType(HelpScreen)));
      // A second hotline constant is a hotline that changes in one place and not the other.
      expect(find.textContaining(contact.hotline), findsOneWidget);
      expect(find.text(l10n.helpChat), findsOneWidget);
      expect(find.text(l10n.helpCall), findsOneWidget);
    });

    testWidgets('tapping a question opens its answer', (
      WidgetTester tester,
    ) async {
      FaqItem? opened;
      await tester.pumpWidget(help(onFaq: (FaqItem item) => opened = item));
      await tester.tap(find.text('What is a jurat?'));
      await tester.pump();
      expect(opened, isNotNull);
      expect(opened!.answer, contains('swear'));
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — offline (FR-SUP-07, NFR-OFF-04).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SUP1-T04 — FR-SUP-07: help reads offline, including on a first launch', () {
    testWidgets('every answer is present with no connection and no cache', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(help(isOffline: true));
      final AppL10n l10n = AppL10n.of(tester.element(find.byType(HelpScreen)));

      // Bundled, not fetched. A cache satisfies "previously retrieved" only from the
      // second time onwards — the first time a person needs help with no signal, which is
      // exactly when people reach for help, a cache is empty.
      expect(find.text(l10n.helpOfflineNotice), findsOneWidget);
      expect(find.text('What is a jurat?'), findsOneWidget);
      expect(find.text(l10n.helpCommonQuestions), findsOneWidget);
      expect(find.textContaining(contact.hotline), findsOneWidget);
    });

    test('the shipped content source overlays nothing and never fails', () async {
      const HelpContentSource source = UnavailableHelpContentSource();
      // Not a throw: the correct behaviour with no server is "the bundled copy stands",
      // and no screen should show a failure for content it already has.
      expect(await source.fetch(), isEmpty);
    });

    test('a cached overlay survives going offline', () async {
      final HelpOverlayCache cache = HelpOverlayCache(InMemorySecureStore());
      await cache.save(<String, HelpEntry>{
        'home': const HelpEntry(
          topic: 'home',
          title: 'Newer title',
          body: 'Newer body from the server.',
        ),
      });
      final Map<String, HelpEntry> read = await cache.read();
      expect(read['home']!.title, 'Newer title');
    });

    test('a partial overlay entry is dropped, not half-rendered', () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      await vault.write(
        HelpOverlayCache.key,
        '{"home":{"title":"Only a title"},"documents":{"title":"t","body":"  "},'
        '"help":{"title":"t","body":"b"}}',
      );
      final Map<String, HelpEntry> read = await HelpOverlayCache(vault).read();
      // A heading with nothing under it is worse than falling back to the bundled text.
      expect(read.keys, <String>['help']);
    });

    test('an unreadable overlay falls back to the bundled copy', () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      await vault.write(HelpOverlayCache.key, 'not json');
      expect(await HelpOverlayCache(vault).read(), isEmpty);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  group('SUP1-T05 — layout: SF-03, DES-20, NFR-LOC-01', () {
    testWidgets('initial help viewport ends on a complete actionable row', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(help());
      await tester.pump();
      expect(
        MediaQuery.textScalerOf(
          tester.element(find.byType(HelpScreen)),
        ).scale(1),
        1,
      );

      final Finder supportActions = find.byKey(
        const Key('help-support-actions'),
      );
      final Finder finalFaq = find.byKey(const Key('help-faq-4'));
      final Finder moreSupport = find.byKey(const Key('help-more-support'));
      expect(supportActions, findsOneWidget);
      expect(finalFaq, findsOneWidget);
      expect(moreSupport, findsOneWidget);
      final List<Finder> supportRows = <Finder>[
        find.byKey(const Key('help-support-site-action')),
        find.byKey(const Key('help-refresher-action')),
      ];
      for (final Finder row in supportRows) {
        expect(row, findsOneWidget);
        final Rect rect = tester.getRect(row);
        expect(
          rect.bottom <= 844 - AppLayout.pageGutter || rect.top >= 844,
          isTrue,
          reason: '$row at $rect must be complete or below the initial frame',
        );
      }

      // Measured from the **last row of the group**, which is now the row into the
      // questions the website publishes (FR-SUP-05) rather than the fifth bundled one.
      // What the assertion is about is unchanged: nothing empty between the list and the
      // continuation beneath it.
      final Rect lastQuestionRect = tester.getRect(
        find.byKey(const Key('help-faq-browse')),
      );
      final Rect moreSupportRect = tester.getRect(moreSupport);
      expect(
        moreSupportRect.top - lastQuestionRect.bottom,
        lessThanOrEqualTo(AppSpacing.xl),
        reason:
            'the continuation must follow the FAQ naturally, without a viewport-filling void',
      );

      // **One whole question in the first screenful.** This used to require the *last*
      // FAQ to end above the fold — the whole list on one screen — which was true only
      // while the heading above it was a single line. The reference gives the page a
      // lockup, a lead and an intro, so the list now begins on screen and continues below
      // it. What still has to hold is that the user meets a complete question rather than
      // a sliver of one, and that every row is reachable.
      final Rect firstFaqRect = tester.getRect(
        find.byKey(const ValueKey<String>('help-faq-0')),
      );
      expect(
        firstFaqRect.bottom,
        lessThanOrEqualTo(844 - AppLayout.pageGutter),
        reason: 'the first question must be readable without scrolling',
      );
      for (int index = 0; index < 5; index++) {
        expect(
          find.byKey(ValueKey<String>('help-faq-$index')),
          findsOneWidget,
          reason: 'help-faq-$index',
        );
      }

      expect(
        tester.getRect(find.byKey(const Key('help-support-actions'))).left,
        AppLayout.pageGutter,
      );
      expect(tester.takeException(), isNull);
    });

    for (final double scale in <double>[1, 1.5, 2, 3.1]) {
      testWidgets('every help action is tappable at ${scale}x text', (
        WidgetTester tester,
      ) async {
        int chats = 0;
        int calls = 0;
        int messages = 0;
        int refreshers = 0;
        final List<String> openedFaqs = <String>[];

        await pumpComponent(
          tester,
          HelpScreen(
            contact: contact,
            onChat: () => chats++,
            onCall: () => calls++,
            onOpenFaq: (FaqItem item) => openedFaqs.add(item.question),
            onBrowseQuestions: () {},
            onRefresher: () => refreshers++,
            onOpenTopic: (HelpEntry _) {},
            onOpenSupportSite: () => messages++,
          ),
          chrome: PumpChrome.bare,
          textScale: scale,
          surfaceSize: const Size(390, 844),
        );
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(HelpScreen)),
        );

        final List<Key> keys = <Key>[
          const Key('help-chat-action'),
          const Key('help-call-action'),
          for (int index = 0; index < 5; index++)
            ValueKey<String>('help-faq-$index'),
          const Key('help-support-site-action'),
          const Key('help-refresher-action'),
        ];
        for (final Key key in keys) {
          final Finder action = find.byKey(key);
          await tester.scrollUntilVisible(
            action,
            160,
            scrollable: find.byType(Scrollable),
          );
          await tester.pump();
          expect(
            action.hitTestable(),
            findsOneWidget,
            reason: '$key at $scale',
          );
          await tester.tap(action);
          await tester.pump();
        }

        expect(chats, 1);
        expect(calls, 1);
        expect(
          openedFaqs,
          FaqItem.all(l10n).map((FaqItem item) => item.question),
        );
        expect(messages, 1);
        expect(refreshers, 1);
        expect(tester.takeException(), isNull);
      });
    }

    testWidgets('Help survives 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'sup-1/help',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        scales: const <double>[1, 1.5, 2, SnapshotHarness.guardRailScale],
        checkGuardRail: false,
        builder: (BuildContext context) => HelpScreen(
          contact: contact,
          onChat: () {},
          onCall: () {},
          onBrowseQuestions: () {},
          onRefresher: () {},
          onOpenFaq: (FaqItem _) {},
          onOpenTopic: (HelpEntry _) {},
          onOpenSupportSite: () {},
        ),
      );
    });

    testWidgets('a help answer survives pseudo-localisation', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'sup-1/help-topic',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => HelpTopicScreen(
          title: 'Proving who you are',
          body:
              'The law says a notary must know who signed. You take a photo of your ID '
              'and a short video of your face.',
          isOffline: true,
          onChat: () {},
          onCall: () {},
          onBack: () {},
        ),
      );
    });
  });
}
