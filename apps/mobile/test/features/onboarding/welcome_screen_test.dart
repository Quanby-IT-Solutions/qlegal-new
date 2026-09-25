import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/presentation/screens/welcome_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

/// ONB-1 — FR-ON-01, FR-GEN-07, SF-17, SEC-10, and Annex A screen 1.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;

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

  /// A surface tall enough to hold the whole approved design.
  ///
  /// The default 800x600 test window cuts the page in half, and a tap on a control below
  /// the fold silently lands on nothing. Tests that *measure* the phone viewport set 390 x
  /// 844 for themselves; these ones are about behaviour, so they give the screen room.
  Future<void> tallSurface(WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(390, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
  }

  Widget screen({
    VoidCallback? onGetStarted,
    VoidCallback? onSignIn,
    VoidCallback? onGetHelp,
    bool showSignIn = true,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Builder(
      // Qee's greeting loops, so `pumpAndSettle` would never return. A widget test is a
      // still, and this is the same setting `pumpComponent` applies for snapshots — it
      // also means these tests exercise the Reduce Motion path, which is the one SF-09
      // actually requires to be correct.
      //
      // Copied rather than constructed: a fresh `MediaQueryData` would drop the surface
      // size with it, and the screen would lay out against nothing.
      builder: (BuildContext context) => MediaQuery(
        data: MediaQuery.of(context).copyWith(disableAnimations: true),
        child: AnalyticsScope(
          service: analytics,
          child: WelcomeScreen(
            onGetStarted: onGetStarted ?? () {},
            onSignIn: onSignIn ?? () {},
            showSignIn: showSignIn,
          ),
        ),
      ),
    ),
  );

  group('ONB1-T06 — the screen matches the approved entry reference', () {
    testWidgets('the brand, the promise and the actions are present', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.bySemanticsLabel('NotarioPH'), findsWidgets);
      expect(find.byType(QBrandLockup), findsOneWidget);
      // The web's own eyebrow and promise, so the app and notario.ph say the same thing.
      expect(find.text('DIGITAL. SECURE. TRUSTED.'), findsOneWidget);
      expect(
        find.textContaining('Get Your Document Notarized'),
        findsOneWidget,
      );
      expect(
        find.textContaining('Supreme Court'),
        findsWidgets,
        reason:
            'the accreditation is the one fact a first-time user needs to trust the rest',
      );
      expect(find.text('Get started'), findsOneWidget);
      // No help row: FND-4's pill floats over this route already.
      expect(find.text('Need help?'), findsNothing);

      // **The orbit, and no photograph.** The screen used to be led by a stock portrait
      // on a beach; the web it was meant to match has no photographic hero at all, so the
      // assertion is now that the brand mark carries the screen — and that the retired
      // artwork has not crept back in.
      expect(find.byType(QBrandOrbit), findsOneWidget);
      expect(find.byType(QTrustGrid), findsOneWidget);

      final Iterable<String> assets = tester
          .widgetList<Image>(find.byType(Image))
          .map((Image image) => image.image)
          .whereType<AssetImage>()
          .map((AssetImage image) => image.assetName);
      expect(
        assets,
        contains('assets/brand/notarioph-stacked.webp'),
        reason: 'the stacked lockup is the orbit centre, as it is on the web',
      );
      expect(
        assets.where((String name) => name.contains('campaign-intro')),
        isEmpty,
      );
    });

    testWidgets('exactly one primary action (FR-GEN-01, SF-12, DES-28)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      final Iterable<QButton> primaries = tester
          .widgetList<QButton>(find.byType(QButton))
          .where((QButton b) => b.variant == QButtonVariant.primary);
      expect(primaries, hasLength(1));
    });

    testWidgets('the entry screen does not reuse an operational illustration', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.byType(QIllustration), findsNothing);
    });

    testWidgets('no card promises a destination, because none has one', (
      WidgetTester tester,
    ) async {
      // A chevron is a promise, and a decorative one is a lie told to the user most
      // likely to trust it. The four steps left for screen 2 and the help row left for
      // FND-4's pill, so nothing on this screen is a card that leads anywhere.
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(tester.widgetList<QCard>(find.byType(QCard)), isEmpty);
      expect(find.widgetWithIcon(QCard, Icons.chevron_right), findsNothing);
      expect(find.byKey(const Key('welcome-help')), findsNothing);
    });

    testWidgets('the four steps belong to screen 2, not here', (
      WidgetTester tester,
    ) async {
      // The approved board repeats them on both screens; back to back in the app that is
      // the same screen twice, since Get started leads straight to screen 2.
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.byType(QJourneyRow), findsNothing);
      for (final String step in <String>[
        'Verify your identity',
        'Meet with your notary',
        'Receive your document',
      ]) {
        expect(find.text(step), findsNothing, reason: step);
      }
    });
  });

  group('ONB1-T07 — no OS permission is requested on first launch (SEC-10)', () {
    test('the app never starts the notification layer at launch (the real defect)', () {
      // Invisible to a screen-scoped test: the prompt fired from `main()` *before* any
      // screen existed. Found by running ONB-1 on a freshly installed simulator, where
      // the iOS notification dialog appeared over a blank app — a device that has already
      // answered the dialog never shows it again, which is why this needed a real first
      // launch to see.
      //
      // Removing the request from our own wrapper was not enough: the plugin asks for
      // authorization as part of its own initialisation. So the assertion is that `main`
      // does not start the layer at all. NOT-1 starts it, contextually.
      //
      // A plain test, not a widget test: real file I/O inside `testWidgets` hangs in the
      // fake-async zone.
      // Comments stripped first: the doc comment above `main` explains *why* the layer is
      // not started and names it to do so. A check that fires on its own rationale is one
      // people delete — the same lesson the FND-6 shell gate learned.
      final String main = File('lib/main.dart')
          .readAsStringSync()
          .split('\n')
          .where((String line) => !line.trimLeft().startsWith('//'))
          .join('\n');

      expect(
        main.contains('NotificationService'),
        isFalse,
        reason:
            'SEC-10 and ONB-1 AC 3: no OS permission prompt on first launch. The plugin '
            'prompts as it registers, so startup must not register it.',
      );

      // The plugin is gone entirely, not merely uncalled: registration alone prompts,
      // because the constructor syncs the app badge and setting an iOS badge requires
      // notification authorization. NOT-1 reintroduces one when it needs it (WN-026).
      final String pubspec = File('pubspec.yaml')
          .readAsStringSync()
          .split('\n')
          .where((String line) => !line.trimLeft().startsWith('#'))
          .join('\n');
      expect(pubspec.contains('awesome_notifications'), isFalse);
    });

    testWidgets('nothing touches a permission channel while it is mounted', (
      WidgetTester tester,
    ) async {
      final List<String> platformCalls = <String>[];
      for (final MethodChannel channel in <MethodChannel>[
        SystemChannels.platform,
        const MethodChannel('plugins.flutter.io/camera'),
        const MethodChannel('flutter.baseflow.com/permissions/methods'),
        const MethodChannel('plugins.flutter.io/image_picker'),
      ]) {
        tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
          channel,
          (MethodCall call) async {
            platformCalls.add('${channel.name}.${call.method}');
            return null;
          },
        );
        addTearDown(
          () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
            channel,
            null,
          ),
        );
      }

      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();

      expect(
        platformCalls.where((String c) => c.contains('ermission')),
        isEmpty,
        reason:
            'SEC-10 is about what a first launch *does*, not about what its widgets are '
            'named — so this asserts at the channel',
      );
    });
  });

  group('ONB1-T08 — the sign-in entry (AC 4), both branches', () {
    testWidgets('a returning user gets it, at full touch-target size', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      int signIns = 0;
      await tester.pumpWidget(screen(onSignIn: () => signIns++));
      await tester.pump();

      final Finder action = find.text('Sign in');
      expect(action, findsOneWidget);

      // SF-10 does not shrink for subordinate actions.
      expect(
        tester.getSize(find.byType(QButton).last).height,
        greaterThanOrEqualTo(48),
      );

      await tester.tap(action);
      await tester.pump();
      expect(signIns, 1);
    });

    testWidgets('a first-time user does not — no account to sign in to', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(showSignIn: false));
      await tester.pump();

      expect(find.text('Sign in'), findsNothing);
    });

    testWidgets('it is subordinate in weight to the primary', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      final List<QButton> buttons = tester
          .widgetList<QButton>(find.byType(QButton))
          .toList();
      expect(
        buttons.where((QButton b) => b.variant == QButtonVariant.tertiary),
        hasLength(1),
      );
    });
  });

  group('ONB1-T11 — the primary action is not covered by the help affordance', () {
    testWidgets('the action can be brought clear of FND-4\'s reserved gutter', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(screen());
      await tester.pump();

      // FND-4's affordance floats bottom-right over every route. Found on device: it
      // landed on top of the primary action — covering the one control the screen
      // exists to offer.
      //
      // **The action is no longer pinned**, so the fix is no longer "reserve a gutter
      // under a fixed button" but "the user can always scroll it out from under the
      // affordance". That is only true if something non-interactive follows it to the end
      // of the scroll extent — which the campaign footer does. Asserted by scrolling to
      // the bottom and measuring, rather than by trusting the footer to stay there.
      await tester.drag(
        find.byType(SingleChildScrollView),
        const Offset(0, -2000),
      );
      await tester.pumpAndSettle();

      final Rect action = tester.getRect(
        find.byKey(const Key('welcome-primary')),
      );
      expect(
        action.bottom,
        lessThanOrEqualTo(
          kSmallestSupportedScreen.height - SupportScope.reservedGutter,
        ),
        reason: 'the primary action overlaps the persistent help affordance',
      );
    });
  });

  group('ONB1-T09 — the funnel starts here (OBS-1, NFR-REL-06)', () {
    testWidgets('mounting reports step 1 of 10', (WidgetTester tester) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(sink.names, contains('step_viewed'));
      final Map<String, Object> viewed = sink.payloads.firstWhere(
        (Map<String, Object> p) => p['event'] == 'step_viewed',
      );
      expect(viewed, containsPair('flow', 'onboarding'));
      expect(viewed, containsPair('step', 'welcome'));
      expect(viewed, containsPair('step_index', 1));
      expect(viewed, containsPair('step_count', 10));
    });

    testWidgets('the primary action reports, and carries no copy', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();
      sink.clear();

      await tester.tap(find.text('Get started'));
      await tester.pump();

      expect(sink.names, contains('action_tapped'));
      expect(sink.payloads.last, containsPair('action', 'start_onboarding'));
      expect(sink.payloads.toString(), isNot(contains('Get started')));
    });

    testWidgets('leaving without continuing reports the drop-off', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();

      expect(sink.names, contains('step_abandoned'));
    });
  });

  group('ONB1-T10 — it survives every scale and the pseudo-locale (AC 5)', () {
    testWidgets('390x844 keeps title and primary action inside and separated', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      final Rect title = tester.getRect(find.byKey(const Key('welcome-title')));
      expectInsideTask2Surface(title);
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));

      // **No scroll needed any more, and that is the assertion.** This used to have to
      // `scrollUntilVisible` because the photograph took the first screenful and pushed
      // the action below the fold. The brand furniture now sits *below* the actions — the
      // order notario.ph itself uses at phone width — so the one control this screen
      // exists to offer is in the first screenful. If a future change pushes it back
      // under the fold, this fails rather than quietly scrolling to find it.
      final Rect action = tester.getRect(
        find.byKey(const Key('welcome-primary')),
      );
      expect(
        action.bottom,
        lessThanOrEqualTo(844),
        reason: 'the primary action must be reachable without scrolling',
      );
      expectInsideTask2Surface(action);
      expectVerticallySeparated(
        tester.getRect(find.byKey(const Key('welcome-title'))),
        action,
      );
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));
      expect(action.bottom, lessThanOrEqualTo(844));
      expect(title.bottom, lessThanOrEqualTo(action.top));
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-1/welcome',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) =>
            WelcomeScreen(onGetStarted: () {}, onSignIn: () {}),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'onb-1/welcome-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) =>
            WelcomeScreen(onGetStarted: () {}, onSignIn: () {}),
      );
    });
  });

  testWidgets('NPH-OB-1 AC9: the full stop is held with "Online", never alone', (
    WidgetTester tester,
  ) async {
    // The red word is an inline widget, and a line may break between a widget and the
    // text after it: on a 402pt phone "Online" filled the line and the "." wrapped onto
    // one of its own. Held in the same widget as the word, the two break together.
    await tester.pumpWidget(screen());
    await tester.pump();

    final Finder word = find.ancestor(
      of: find.text('Online'),
      matching: find.byType(Row),
    );
    expect(
      find.descendant(of: word.first, matching: find.text('.')),
      findsOneWidget,
    );
  });
}
