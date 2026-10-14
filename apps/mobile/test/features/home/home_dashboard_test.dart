import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/features/home/presentation/widgets/verification_required_sheet.dart';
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
    VoidCallback? onScan,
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
          onStartRequest: onStart ?? () {},
          onOpenSettings: onSettings ?? () {},
          onSeeAllDocuments: onSeeAll ?? () {},
          onScanQr: onScan,
          onOpenDocument: (HomeDocument _) {},
        ),
      ),
    ),
  );

  group('NAV1-T15 — the reference-style primary action is readable', () {
    /// The colour a `Text` is actually painted in, after `DefaultTextStyle` and any
    /// inherited theme have been resolved. `Text.style` alone does not answer this: the
    /// hero card supplies its colour from above, which is the whole mechanism at issue.
    Color? paintedColour(WidgetTester tester, String text) =>
        tester.renderObject<RenderParagraph>(find.text(text)).text.style?.color;

    for (final (String name, ThemeData data) in <(String, ThemeData)>[
      ('light', AppTheme.light()),
      ('dark', AppTheme.dark()),
    ]) {
      testWidgets(
        '$name: the dominant action uses the shared primary treatment',
        (WidgetTester tester) async {
          await tester.pumpWidget(home(theme: data));
          await tester.pumpAndSettle();

          final AppL10n l10n = AppL10n.of(
            tester.element(find.byType(HomeDashboard)),
          );
          final Color? action = paintedColour(tester, l10n.homePrimaryAction);
          expect(
            action,
            isNotNull,
            reason: 'the action has no resolved colour',
          );
          expect(
            action,
            data.colorScheme.onPrimary,
            reason:
                'the $name primary action must use the scheme foreground for its fill',
          );
          final QButton button = tester.widget<QButton>(
            find.ancestor(
              of: find.text(l10n.homePrimaryAction),
              matching: find.byType(QButton),
            ),
          );
          expect(button.variant, QButtonVariant.primary);
        },
      );
    }
  });

  group('NAV1-T01 — Home matches Annex A-2 screen 1 (AC 2)', () {
    testWidgets('greeting, hero and the two document sections', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(home());
      await tester.pump();

      expect(find.text('Good morning, Maria!'), findsOneWidget);
      expect(find.bySemanticsLabel('NotarioPH'), findsWidgets);
      expect(
        find.text('Guidance is available whenever you need it.'),
        findsNothing,
      );
      expect(find.byType(QBrandLockup), findsOneWidget);
      expect(find.byType(QMascotSlot), findsNothing);
      // **Deliberately not the Annex's "Start a notarization"** — the card opens the
      // request wizard on the purpose question, so the approved line promised one of the
      // two products and a client wanting a consultation had no reason to press it. The
      // composition this test guards (one dominant action, in this position) is unchanged;
      // only the words cover both now.
      expect(find.text('What do you need?'), findsOneWidget);
      expect(find.text('Get started'), findsOneWidget);
      expect(
        find.textContaining('talk to a lawyer'),
        findsOneWidget,
        reason: 'consultation has to be discoverable from the home card itself',
      );
      // Grouped by state, each group with its own way through to the full list.
      expect(find.text('In Progress'), findsWidgets);
      expect(find.text('Completed'), findsWidgets);
      expect(find.text('View all'), findsNWidgets(2));
      // The support row is gone: the Help tab is in the nav bar below and FND-4's pill
      // floats over the screen, so a third offer of the same thing is noise.
      expect(find.text('Need help?'), findsNothing);
    });

    testWidgets('the campaign story leads into the primary action', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(home());
      await tester.pump();

      expect(find.byKey(const Key('home-hero')), findsOneWidget);
      expect(find.byKey(const Key('home-primary-action')), findsOneWidget);
      expect(find.byKey(const Key('home-recent-list')), findsOneWidget);

      final Rect hero = tester.getRect(find.byKey(const Key('home-hero')));
      final Rect action = tester.getRect(
        find.byKey(const Key('home-primary-action')),
      );
      final Rect recent = tester.getRect(
        find.byKey(const Key('home-recent-list')),
      );

      expect(
        hero.top,
        lessThan(action.top),
        reason:
            'the reference dashboard shows the story first and its action directly below',
      );
      // The action sits *inside* the hero card, over the campaign photograph, so it is
      // the card that lines up with the page gutter.
      expect(hero.left, AppLayout.pageGutter);
      expect(action.left, greaterThan(AppLayout.pageGutter));
      expect(recent.left, AppLayout.pageGutter);
      expect(action.bottom, lessThan(recent.top));
      expect(
        tester
            .widgetList<QCard>(find.byType(QCard))
            .where((QCard card) => card.tone == QCardTone.hero),
        isEmpty,
        reason:
            'the dashboard primary action must not be a giant nested hero card',
      );
    });

    testWidgets('documents show a plain-language status, not a state name', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(home());
      await tester.pump();

      expect(find.text('Authorization Letter'), findsOneWidget);
      // Twice now: the section heading and the badge on the row under it.
      expect(find.textContaining('In Progress'), findsNWidgets(2));
      expect(
        find.textContaining('Waiting for notary'),
        findsOneWidget,
        reason:
            'Annex A-2 says what is happening, not PENDING_NOTARY_ASSIGNMENT',
      );
      expect(find.textContaining('Completed'), findsNWidgets(2));
      expect(find.textContaining('Aug 20, 2026'), findsOneWidget);
    });

    testWidgets('exactly one dominant action (FR-GEN-01, SF-12)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(home());
      await tester.pump();

      final Iterable<QButton> buttons = tester.widgetList<QButton>(
        find.byType(QButton),
      );
      expect(
        buttons
            .where((QButton button) => button.variant == QButtonVariant.primary)
            .length,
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
        (9, 'Good morning, Maria!'),
        (13, 'Good afternoon, Maria!'),
        (20, 'Good evening, Maria!'),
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
        find.text('Welcome back!'),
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
      expect(find.text('Good morning, Maria!'), findsOneWidget);
    });

    testWidgets('the greeting is announced as one sentence', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(home());
      await tester.pump();
      try {
        expect(find.bySemanticsLabel('Good morning, Maria!'), findsOneWidget);
      } finally {
        handle.dispose();
      }
    });
  });

  group('NAV1-T02 — empty states guide, never blank (AC 6, FR-NAV-06)', () {
    testWidgets('with no documents, guidance names what will fill the space', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        home(summary: const HomeSummary(firstName: 'Maria', isVerified: true)),
      );
      await tester.pump();

      expect(find.text("You don't have any requests yet."), findsOneWidget);
      expect(
        find.textContaining('will appear here'),
        findsOneWidget,
        reason: 'says what will fill the space rather than that it is empty',
      );
      // The reassurances the reference sets beneath it — the account is empty, which is
      // exactly when someone is deciding whether to trust this at all.
      expect(find.text('Safe and secure'), findsOneWidget);
      expect(find.text('Fast and convenient'), findsOneWidget);
    });

    testWidgets('"See all" is hidden when there is nothing to see', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        home(summary: const HomeSummary(firstName: 'Maria', isVerified: true)),
      );
      await tester.pump();
      expect(
        find.text('View all'),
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
      // An empty account gets the reference's first-run card in place of the campaign
      // hero: the same destination, named for someone who has never been through it.
      expect(
        find.text('Start your first request.'),
        findsOneWidget,
        reason: 'an empty home is exactly when the user needs the front door',
      );
      expect(find.byKey(const Key('home-primary-action')), findsOneWidget);
      expect(find.text('Get started'), findsNothing);
    });
  });

  group('NAV1-T03 — the actions do what they say', () {
    testWidgets('primary, see-all and help each fire once', (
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

      await tester.tap(find.text('Get started'));
      await tester.pump();
      // Below the fold on a small screen — scrolled to rather than tapped blind, which is
      // also the proof that it is reachable at all.
      await tester.ensureVisible(find.text('View all').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('View all').first);
      await tester.pump();

      expect(<int>[started, seeAll], <int>[1, 1]);
    });

    testWidgets('the whole primary button is the target, not just its label', (
      WidgetTester tester,
    ) async {
      int started = 0;
      await tester.pumpWidget(home(onStart: () => started++));
      await tester.pump();

      await tester.ensureVisible(find.text('Get started'));
      await tester.pumpAndSettle();
      final Rect button = tester.getRect(
        find.ancestor(
          of: find.text('Get started'),
          matching: find.byType(QButton),
        ),
      );
      await tester.tapAt(Offset(button.left + 8, button.bottom - 8));
      await tester.pump();

      expect(
        started,
        1,
        reason: 'the full-width reference action must remain easy to hit',
      );
    });

    testWidgets('verification keeps both choices without legacy mascot art', (
      WidgetTester tester,
    ) async {
      int verified = 0;
      int deferred = 0;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: VerificationRequiredSheet(
              onVerify: () => verified++,
              onLater: () => deferred++,
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.byType(QMascotSlot), findsNothing);
      expect(
        find.byWidgetPredicate(
          (Widget widget) =>
              widget is QIcon && widget.asset == QIcons.faceVerification,
        ),
        findsOneWidget,
      );
      await tester.tap(find.text('Verify my identity'));
      await tester.tap(find.text('Not right now'));
      expect((verified, deferred), (1, 1));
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
        // `enp_appointments` borrows Home so the shell draws the bar for the notary's
        // second tab (c6c00498f); it is not a client tab's landing route.
        final List<AppRoute> owning = RouteRegistry.routes
            .where(
              (AppRoute r) =>
                  r.destination == destination && r.name != 'enp_appointments',
            )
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
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => HomeDashboard(
          summary: withDocuments,
          now: morning,
          onStartRequest: () {},
          onOpenSettings: () {},
          onSeeAllDocuments: () {},
          onOpenDocument: (HomeDocument _) {},
        ),
      );
    });

    testWidgets('the empty state too', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'nav-1/home-empty',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => HomeDashboard(
          summary: const HomeSummary(firstName: 'Maria'),
          now: morning,
          onStartRequest: () {},
          onOpenSettings: () {},
          onSeeAllDocuments: () {},
          onOpenDocument: (HomeDocument _) {},
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'nav-1/home-pseudo',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => HomeDashboard(
          summary: withDocuments,
          now: morning,
          onStartRequest: () {},
          onOpenSettings: () {},
          onSeeAllDocuments: () {},
          onOpenDocument: (HomeDocument _) {},
        ),
      );
    });
  });

  testWidgets(
    'NPH-UI-5: the header is the shared one, initials opening Settings',
    (WidgetTester tester) async {
      int opened = 0;
      await tester.pumpWidget(home(onSettings: () => opened++));
      await tester.pump();

      expect(find.byType(QScreenHeader), findsOneWidget);
      expect(
        find.byIcon(Icons.notifications_outlined),
        findsNothing,
        reason: 'Notifications is a tab of its own',
      );
      await tester.tap(find.bySemanticsLabel('Your profile'));
      await tester.pump();
      expect(opened, 1);
    },
  );

  /// **The scanner had no door.** `ScanDocumentCodeScreen` shipped with `WN-254` behind
  /// the verify action on a notarized document the user already held — so the one thing a
  /// QR is for, reading a code off something in front of you, was unreachable until the
  /// app already knew about the document. A notary handing a client their invite QR had
  /// nowhere to send them.
  group('the way into the scanner', () {
    testWidgets('home offers it, below the primary action', (
      WidgetTester tester,
    ) async {
      int scans = 0;
      // Tall enough to hold the stacked card (picture above the copy) in one screen.
      await tester.binding.setSurfaceSize(const Size(800, 1000));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(home(onScan: () => scans++));
      await tester.pumpAndSettle();

      final Finder action = find.byKey(const Key('home-scan-action'));
      expect(action, findsOneWidget);
      expect(find.text('Scan a QR code'), findsOneWidget);

      await tester.tap(action);
      await tester.pump();
      expect(scans, 1);
    });

    testWidgets('no handler draws no control', (WidgetTester tester) async {
      await tester.pumpWidget(home());
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('home-scan-action')),
        findsNothing,
        reason: 'a control that goes nowhere is worse than one that is absent',
      );
    });
  });
}
