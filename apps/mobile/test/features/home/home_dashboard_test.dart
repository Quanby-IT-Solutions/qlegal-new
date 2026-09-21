import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// NAV-1 — FR-NAV-01, FR-NAV-02, FR-NAV-06, FR-NAV-07; Annex A-2 screen 1.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;
  final DateTime morning = DateTime(2026, 8, 28, 9);

  setUp(() {
    sink = RecordingAnalyticsSink();
    analytics = AnalyticsService(
      sink: sink,
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  final HomeSummary withDocuments = HomeSummary(
    firstName: 'Maria',
    isVerified: true,
    documents: <HomeDocument>[
      const HomeDocument(
        id: '1',
        title: 'Authorization Letter',
        status: HomeDocumentStatus.inProgress,
      ),
      HomeDocument(
        id: '2',
        title: 'Affidavit',
        status: HomeDocumentStatus.completed,
        completedOn: DateTime.utc(2026, 8, 20, 4),
      ),
    ],
  );

  Widget home({
    HomeSummary? summary,
    VoidCallback? onStart,
    VoidCallback? onSettings,
    VoidCallback? onSeeAll,
    VoidCallback? onHelp,
    DateTime? at,
    ThemeData? theme,
  }) => MaterialApp(
    theme: theme ?? AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        body: HomeDashboard(
          summary: summary ?? withDocuments,
          now: at ?? morning,
          onStartNotarization: onStart ?? () {},
          onOpenSettings: onSettings ?? () {},
          onSeeAllDocuments: onSeeAll ?? () {},
          onOpenDocument: (HomeDocument _) {},
          onGetHelp: onHelp ?? () {},
        ),
      ),
    ),
  );

  group('NAV1-T15 — the hero card is readable in both themes', () {
    /// The colour a `Text` is actually painted in, after `DefaultTextStyle` and any
    /// inherited theme have been resolved. `Text.style` alone does not answer this: the
    /// hero card supplies its colour from above, which is the whole mechanism at issue.
    Color? paintedColour(WidgetTester tester, String text) =>
        tester.renderObject<RenderParagraph>(find.text(text)).text.style?.color;

    for (final (String name, ThemeData data) in <(String, ThemeData)>[
      ('light', AppTheme.light()),
      ('dark', AppTheme.dark()),
    ]) {
      testWidgets('$name: the dominant action is light on its gradient', (
        WidgetTester tester,
      ) async {
        // **The defect this pins.** `QCard`'s hero tone wraps its children in a white
        // `DefaultTextStyle`, "because its background is fixed by the gradient rather
        // than by the theme". `_PrimaryCard` overrode that with `onPrimary`, which is
        // *dark* in the dark scheme — so the one dominant action on the home screen was
        // near-black copy on a dark purple gradient (`WN-135`). Found by rendering the
        // screen and looking at it, which no assertion here had ever done.
        await tester.pumpWidget(home(theme: data));
        await tester.pumpAndSettle();

        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(HomeDashboard)),
        );

        // The title sits directly on the gradient, so it must stay light.
        final Color? title = paintedColour(tester, l10n.homePrimaryTitle);
        expect(title, isNotNull, reason: 'the title has no resolved colour');
        expect(
          title!.computeLuminance(),
          greaterThan(0.5),
          reason:
              '"${l10n.homePrimaryTitle}" is painted $title on the hero gradient in the '
              '$name theme — the gradient is fixed, so the copy on it must be too',
        );

        // **The action no longer sits on the gradient**, so asserting it is light would
        // now assert the opposite of what is readable: it is drawn on a solid
        // `heroForeground` pill, and light copy on white is the same failure `WN-135` was,
        // inverted. The rule the original test encodes — *the surface is fixed, so the
        // copy on it must be too* — is unchanged; only which surface it sits on is.
        final Color? action = paintedColour(tester, l10n.homePrimaryAction);
        expect(action, isNotNull, reason: 'the action has no resolved colour');
        expect(
          action,
          QCard.heroAccent,
          reason:
              '"${l10n.homePrimaryAction}" must take the fixed accent, not a theme colour: '
              'the pill behind it is white in both schemes',
        );
        expect(
          action!.computeLuminance(),
          lessThan(0.5),
          reason:
              'the action is painted $action on a white pill in the $name theme',
        );

        // And the pill really is there — a colour assertion alone would still pass if the
        // fill were dropped, leaving dark copy on the dark gradient.
        expect(
          tester
              .widgetList<DecoratedBox>(find.byType(DecoratedBox))
              .map((DecoratedBox d) => (d.decoration as BoxDecoration).color)
              .contains(QCard.heroForeground),
          isTrue,
          reason: 'the action has no filled pill behind it in the $name theme',
        );
      });
    }
  });

  group('NAV1-T01 — Home matches Annex A-2 screen 1 (AC 2)', () {
    testWidgets('greeting, hero, documents section and help row', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(home());
      await tester.pump();

      expect(find.text('Good morning, Maria! 👋'), findsOneWidget);
      expect(find.text('Qee is here to help you.'), findsOneWidget);
      expect(find.text('Need a document notarized?'), findsOneWidget);
      expect(find.text('Start notarization'), findsOneWidget);
      expect(find.text('Your notarizations'), findsOneWidget);
      expect(find.text('See all'), findsOneWidget);
      expect(find.text('Need help?'), findsOneWidget);
      expect(find.text('Talk to QLegal Support'), findsOneWidget);
    });

    testWidgets('documents show a plain-language status, not a state name', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(home());
      await tester.pump();

      expect(find.text('Authorization Letter'), findsOneWidget);
      expect(find.text('In Progress'), findsWidgets);
      expect(
        find.textContaining('Waiting for notary'),
        findsOneWidget,
        reason:
            'Annex A-2 says what is happening, not PENDING_NOTARY_ASSIGNMENT',
      );
      expect(find.text('Completed'), findsWidgets);
      expect(find.textContaining('Aug 20, 2026'), findsOneWidget);
    });

    testWidgets('exactly one dominant action (FR-GEN-01, SF-12)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(home());
      await tester.pump();

      final Iterable<QCard> cards = tester.widgetList<QCard>(
        find.byType(QCard),
      );
      expect(
        cards.where((QCard c) => c.tone == QCardTone.hero).length,
        1,
        reason:
            'a home screen with three equally weighted calls to action is the one where '
            'a senior user reads all three and taps none',
      );
    });

    testWidgets('the greeting follows the clock, and never invents a name', (
      WidgetTester tester,
    ) async {
      for (final (int hour, String expected) in <(int, String)>[
        (9, 'Good morning, Maria! 👋'),
        (13, 'Good afternoon, Maria! 👋'),
        (20, 'Good evening, Maria! 👋'),
      ]) {
        await tester.pumpWidget(home(at: DateTime(2026, 8, 28, hour)));
        await tester.pump();
        expect(find.text(expected), findsOneWidget, reason: '$hour:00');
      }

      await tester.pumpWidget(
        home(summary: const HomeSummary(isVerified: true)),
      );
      await tester.pump();
      expect(
        find.text('Welcome back! 👋'),
        findsOneWidget,
        reason:
            'greeting someone by a blank, or by "user", is worse than greeting them '
            'warmly without a name',
      );
    });

    testWidgets('only the first name is used', (WidgetTester tester) async {
      await tester.pumpWidget(
        home(
          summary: const HomeSummary(
            firstName: 'Maria Clara Santos',
            isVerified: true,
          ),
        ),
      );
      await tester.pump();
      expect(find.text('Good morning, Maria! 👋'), findsOneWidget);
    });

    testWidgets('the greeting is announced as one sentence', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(home());
      await tester.pump();
      try {
        expect(
          find.bySemanticsLabel(
            'Good morning, Maria! 👋 Qee is here to help you.',
          ),
          findsOneWidget,
        );
      } finally {
        handle.dispose();
      }
    });
  });

  group('NAV1-T02 — empty states guide, never blank (AC 6, FR-NAV-06)', () {
    testWidgets('with no documents, Qee names what will fill the space', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        home(summary: const HomeSummary(firstName: 'Maria', isVerified: true)),
      );
      await tester.pump();

      expect(find.text('Nothing here yet'), findsOneWidget);
      expect(
        find.textContaining('it will appear here so you can find it again'),
        findsOneWidget,
        reason: 'says what will fill the space rather than that it is empty',
      );
      expect(find.byType(QGuidanceSlot), findsOneWidget);
    });

    testWidgets('"See all" is hidden when there is nothing to see', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        home(summary: const HomeSummary(firstName: 'Maria', isVerified: true)),
      );
      await tester.pump();
      expect(
        find.text('See all'),
        findsNothing,
        reason:
            'a link to an empty list is a tap that teaches the user nothing works',
      );
    });

    testWidgets('the primary action is present even with nothing to show', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        home(summary: const HomeSummary(isVerified: true)),
      );
      await tester.pump();
      expect(
        find.text('Start notarization'),
        findsOneWidget,
        reason: 'an empty home is exactly when the user needs the front door',
      );
    });
  });

  group('NAV1-T03 — the actions do what they say', () {
    testWidgets('hero, see-all and help each fire once', (
      WidgetTester tester,
    ) async {
      int started = 0;
      int seeAll = 0;
      int help = 0;
      await tester.pumpWidget(
        home(
          onStart: () => started++,
          onSeeAll: () => seeAll++,
          onHelp: () => help++,
        ),
      );
      await tester.pump();

      await tester.tap(find.text('Need a document notarized?'));
      await tester.pump();
      await tester.tap(find.text('See all'));
      await tester.pump();
      // Below the fold on a small screen — scrolled to rather than tapped blind, which is
      // also the proof that it is reachable at all.
      await tester.ensureVisible(find.text('Need help?'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Need help?'));
      await tester.pump();

      expect(<int>[started, seeAll, help], <int>[1, 1, 1]);
    });

    testWidgets('the whole hero card is the target, not just its label', (
      WidgetTester tester,
    ) async {
      int started = 0;
      await tester.pumpWidget(home(onStart: () => started++));
      await tester.pump();

      final Rect card = tester.getRect(
        find.ancestor(
          of: find.text('Need a document notarized?'),
          matching: find.byType(QCard),
        ),
      );
      await tester.tapAt(Offset(card.left + 8, card.bottom - 8));
      await tester.pump();

      expect(
        started,
        1,
        reason:
            'a card whose only live area is a line of text is a card people tap and '
            'nothing happens',
      );
    });
  });

  group('NAV1-T04 — the route registry (AC 7, FR-NAV-07)', () {
    test('every route is named once, pathed once, and has a help topic', () {
      final Set<String> names = <String>{};
      final Set<String> paths = <String>{};
      for (final AppRoute route in RouteRegistry.routes) {
        expect(
          names.add(route.name),
          isTrue,
          reason: 'duplicate name ${route.name}',
        );
        expect(
          paths.add(route.path),
          isTrue,
          reason: 'duplicate path ${route.path}',
        );
        expect(
          route.helpTopic,
          isNotEmpty,
          reason:
              '${route.name}: a default help topic means a new screen silently inherits '
              "someone else's advice, and the user is the first to notice",
        );
      }
    });

    test('the four Annex A-2 destinations, in order, and no more', () {
      expect(RouteRegistry.navigationOrder, <NavDestination>[
        NavDestination.home,
        NavDestination.documents,
        NavDestination.notifications,
        NavDestination.help,
      ]);
      expect(
        NavDestination.values,
        hasLength(4),
        reason:
            'the proposed placeholder shows five tabs with a centre Notarize action; '
            'Annex A-2 governs under DES-01 (WN-040)',
      );
    });

    test('every destination has exactly one route that selects it', () {
      for (final NavDestination destination in NavDestination.values) {
        final List<AppRoute> owning = RouteRegistry.routes
            .where((AppRoute r) => r.destination == destination)
            .toList();
        expect(owning, hasLength(1), reason: destination.name);
        expect(owning.single.path, destination.route);
      }
    });

    test('Home is gated on a session, not on verification (FR-NAV-04)', () {
      expect(
        RouteRegistry.byName('home')!.gate,
        RouteGate.session,
        reason:
            'gating Home on verification makes the browse-only path unreachable, which '
            'is FR-NAV-04 inverted',
      );
    });

    test('onboarding and auth are outside the shell; the tabs are inside', () {
      for (final String name in <String>[
        'onboarding_welcome',
        'onboarding_liveness',
        'sign_in',
        'recovery',
      ]) {
        expect(
          RouteRegistry.byName(name)!.inheritsShell,
          isFalse,
          reason:
              '$name: a bottom bar during a liveness check invites the user to walk out '
              'of the thing they are doing',
        );
      }
      for (final String name in <String>[
        'home',
        'documents',
        'notifications',
        'help',
      ]) {
        expect(RouteRegistry.byName(name)!.inheritsShell, isTrue, reason: name);
      }
    });

    test('a screen outside the shell lights up no tab', () {
      expect(RouteRegistry.destinationFor('/onboarding/welcome'), isNull);
      expect(
        RouteRegistry.destinationFor('/nowhere'),
        isNull,
        reason:
            'defaulting to Home would light a destination the user is not at',
      );
      expect(RouteRegistry.destinationFor('/'), NavDestination.home);
    });
  });

  group('NAV1-T05 — the funnel, and every scale', () {
    testWidgets('Home reports itself', (WidgetTester tester) async {
      await tester.pumpWidget(home());
      await tester.pump();
      expect(
        sink.payloads.firstWhere(
          (Map<String, Object> p) => p['event'] == 'step_viewed',
        ),
        containsPair('step', 'home'),
      );
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'nav-1/home',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => HomeDashboard(
          summary: withDocuments,
          now: morning,
          onStartNotarization: () {},
          onOpenSettings: () {},
          onSeeAllDocuments: () {},
          onOpenDocument: (HomeDocument _) {},
          onGetHelp: () {},
        ),
      );
    });

    testWidgets('the empty state too', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'nav-1/home-empty',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => HomeDashboard(
          summary: const HomeSummary(firstName: 'Maria'),
          now: morning,
          onStartNotarization: () {},
          onOpenSettings: () {},
          onSeeAllDocuments: () {},
          onOpenDocument: (HomeDocument _) {},
          onGetHelp: () {},
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'nav-1/home-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => HomeDashboard(
          summary: withDocuments,
          now: morning,
          onStartNotarization: () {},
          onOpenSettings: () {},
          onSeeAllDocuments: () {},
          onOpenDocument: (HomeDocument _) {},
          onGetHelp: () {},
        ),
      );
    });
  });

  /// QA-HOME-1 AC3 — stale cached rows must say how old they are.
  ///
  /// Home rendered the cached list with nothing to mark it as cached, while the Documents
  /// tab, over the same `DocumentListController` at the same moment, reported "last updated
  /// 2 minutes ago". These assert the sentence, not merely that a widget appeared: the
  /// defect was a missing message, so a test that only counted widgets would have passed
  /// before the fix as well.
  group('QA-HOME-1 — staleness on the recent list (AC3)', () {
    HomeSummary stale({DateTime? retrievedAt, bool withRows = true}) =>
        HomeSummary(
          firstName: 'Maria',
          isVerified: true,
          documents: withRows
              ? <HomeDocument>[
                  const HomeDocument(
                    id: '1',
                    title: 'Authorization Letter',
                    status: HomeDocumentStatus.inProgress,
                  ),
                ]
              : const <HomeDocument>[],
          documentsStale: true,
          documentsRetrievedAt: retrievedAt,
        );

    testWidgets('cached rows carry the age of the list', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        home(
          summary: stale(retrievedAt: morning.subtract(const Duration(minutes: 2))),
        ),
      );
      await tester.pump();

      expect(
        find.text(
          "You're offline. This list was last updated 2 minutes ago and may not be current.",
        ),
        findsOneWidget,
      );
    });

    testWidgets('a cache with no timestamp never invents one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(home(summary: stale()));
      await tester.pump();

      expect(
        find.text("You're offline. This list may not be current."),
        findsOneWidget,
      );
      expect(find.textContaining('last updated'), findsNothing);
    });

    testWidgets('a fresh list says nothing about staleness', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(home());
      await tester.pump();

      expect(find.byType(QStaleNotice), findsNothing);
    });

    testWidgets('no rows means no notice — it would date a list nobody can see', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        home(
          summary: stale(
            retrievedAt: morning.subtract(const Duration(minutes: 2)),
            withRows: false,
          ),
        ),
      );
      await tester.pump();

      expect(find.byType(QStaleNotice), findsNothing);
    });
  });
}
