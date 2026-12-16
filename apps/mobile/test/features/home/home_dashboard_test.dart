import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/features/home/presentation/widgets/verification_required_sheet.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// NAV-1 — FR-NAV-01, FR-NAV-02, FR-NAV-06, FR-NAV-07; Annex A-2 screen 1, as the client
/// home redesign draws it: logo, scan and bell on top, the ENP directory, then the
/// account's recent transactions.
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

  const List<NotaryOption> enps = <NotaryOption>[
    NotaryOption(
      id: 'enp-1',
      firstName: 'Maria Clara',
      lastName: 'Santos-Villanueva',
      city: 'Quezon City',
      province: 'Metro Manila',
      baseFeePhp: 500,
      kind: 'enp',
      isOnline: true,
      legalSpecializations: <String>['Family Law', 'Corporate Law'],
    ),
    NotaryOption(
      id: 'enp-2',
      firstName: 'Jose',
      lastName: 'Reyes',
      city: 'Cebu City',
      province: 'Cebu',
      baseFeePhp: 500,
      kind: 'lawyer',
    ),
  ];

  Widget home({
    HomeSummary? summary,
    VoidCallback? onSeeAll,
    VoidCallback? onScan,
    VoidCallback? onNotifications,
    int unread = 0,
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
          enps: const AsyncValue<List<NotaryOption>>.data(enps),
          onSeeAllDocuments: onSeeAll ?? () {},
          onScanQr: onScan,
          onOpenNotifications: onNotifications,
          unreadNotifications: unread,
          onOpenDocument: (HomeDocument _) {},
        ),
      ),
    ),
  );

  group('NAV1-T01 — Home matches the client home redesign (AC 2)', () {
    testWidgets('top bar, Our ENPs, then Recent transactions', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(home());
      await tester.pump();

      expect(find.byKey(const Key('home-logo')), findsOneWidget);
      // Option A5 brought the greeting card back, under the top bar. No location
      // eyebrow, no search, no hero.
      expect(find.text('Good morning,'), findsOneWidget);
      final double greetingTop = tester
          .getTopLeft(find.byKey(const Key('home-greeting')))
          .dy;
      expect(
        tester.getBottomLeft(find.byKey(const Key('home-logo'))).dy,
        lessThan(greetingTop),
      );
      expect(find.textContaining('Anywhere in the Philippines'), findsNothing);
      expect(find.byType(TextField), findsNothing);
      expect(find.byKey(const Key('home-primary-action')), findsNothing);
      final double enpsTop = tester
          .getTopLeft(find.byKey(const Key('home-enps-header')))
          .dy;
      expect(greetingTop, lessThan(enpsTop));
      final double recentTop = tester
          .getTopLeft(find.byKey(const Key('home-transactions-header')))
          .dy;
      expect(enpsTop, lessThan(recentTop));
    });

    testWidgets('documents show a plain-language status, not a state name', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(home());
      await tester.pump();

      expect(find.text('Authorization Letter'), findsOneWidget);
      expect(find.textContaining('In Progress'), findsOneWidget);
      // Option A5: a recent row is one line, the file name and its status pill. The
      // plain-language status is the pill itself, not a state name and not a subtitle.
      expect(find.textContaining('Waiting for notary'), findsNothing);
      expect(
        find.descendant(
          of: find.byKey(const Key('home-recent-1')),
          matching: find.byType(Text),
        ),
        findsNWidgets(2),
        reason: 'the file name and the status pill, and no subtitle line',
      );
      expect(find.textContaining('Completed'), findsOneWidget);
    });
  });

  group('NAV1-T02 — empty states guide, never blank (AC 6, FR-NAV-06)', () {
    testWidgets('with no documents, the transactions say so', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        home(summary: const HomeSummary(firstName: 'Maria', isVerified: true)),
      );
      await tester.pump();

      expect(find.byKey(const Key('home-recent-empty')), findsOneWidget);
      expect(
        find.byKey(const Key('home-transactions-view-all')),
        findsNothing,
        reason:
            'a link to an empty list is a tap that teaches the user nothing works',
      );
      // The directory is public: it is there even for an empty account.
      expect(find.byKey(const Key('home-enps')), findsOneWidget);
    });
  });

  group('NAV1-T03 — the actions do what they say', () {
    testWidgets('see-all, scan and the bell each fire once', (
      WidgetTester tester,
    ) async {
      int seeAll = 0;
      int scans = 0;
      int bells = 0;
      await tester.pumpWidget(
        home(
          onSeeAll: () => seeAll++,
          onScan: () => scans++,
          onNotifications: () => bells++,
        ),
      );
      await tester.pump();

      await tester.tap(find.byKey(const Key('home-scan-action')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('home-notifications')));
      await tester.pump();
      final Finder viewAll = find.byKey(
        const Key('home-transactions-view-all'),
      );
      await tester.ensureVisible(viewAll);
      await tester.pumpAndSettle();
      await tester.tap(viewAll);
      await tester.pump();

      expect(<int>[seeAll, scans, bells], <int>[1, 1, 1]);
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
        hasLength(6),
        reason:
            'the proposed placeholder shows five tabs with a centre Notarize action; '
            'Annex A-2 governs under DES-01 (WN-040)',
      );
    });

    test('every destination has exactly one route that selects it', () {
      for (final NavDestination destination in NavDestination.values) {
        // `enp_appointments` and `enp_available` borrow Home so the shell draws the bar
        // for the notary's second and third tabs; neither is a client tab's landing route.
        final List<AppRoute> owning = RouteRegistry.routes
            .where(
              (AppRoute r) =>
                  r.destination == destination &&
                  r.name != 'enp_appointments' &&
                  r.name != 'enp_available',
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
          enps: const AsyncValue<List<NotaryOption>>.data(enps),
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
          enps: const AsyncValue<List<NotaryOption>>.data(<NotaryOption>[]),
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
          enps: const AsyncValue<List<NotaryOption>>.data(enps),
          onSeeAllDocuments: () {},
          onOpenDocument: (HomeDocument _) {},
        ),
      );
    });
  });

  testWidgets('the top bar: logo, scan and bell; no avatar', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      home(onScan: () {}, onNotifications: () {}, unread: 2),
    );
    await tester.pump();

    expect(find.byKey(const Key('home-logo')), findsOneWidget);
    expect(find.byKey(const Key('home-scan-action')), findsOneWidget);
    expect(find.byKey(const Key('home-notifications')), findsOneWidget);
    expect(find.byKey(const Key('home-notifications-dot')), findsOneWidget);
    expect(find.bySemanticsLabel('Your profile'), findsNothing);
  });

  /// **The scanner had no door.** `ScanDocumentCodeScreen` shipped with `WN-254` behind
  /// the verify action on a notarized document the user already held — so the one thing a
  /// QR is for, reading a code off something in front of you, was unreachable until the
  /// app already knew about the document. A notary handing a client their invite QR had
  /// nowhere to send them.
  group('the way into the scanner', () {
    testWidgets('home offers it in the top bar', (WidgetTester tester) async {
      int scans = 0;
      await tester.pumpWidget(home(onScan: () => scans++));
      await tester.pumpAndSettle();

      final Finder action = find.byKey(const Key('home-scan-action'));
      expect(action, findsOneWidget);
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
