import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/presentation/screens/welcome_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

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

  Widget screen({
    VoidCallback? onGetStarted,
    VoidCallback? onSignIn,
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

  group('ONB1-T06 — the screen matches Annex A (AC 1)', () {
    testWidgets('every element the criterion names is present, verbatim', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      // The lockup, from the Client's supplied file.
      expect(find.byType(QBrandLockup), findsOneWidget);
      // The tagline, verbatim.
      expect(find.text('Your Electronic Notarization Guide'), findsOneWidget);
      // The Qee introduction card, verbatim.
      expect(find.text("Hi! I'm Qee. \u{1F44B}"), findsOneWidget);
      expect(
        find.textContaining("I'll guide you through QLegal."),
        findsOneWidget,
      );
      // The reassurance line was cut at the Client's request; the greeting and the one
      // sentence of guidance are what remain.
      expect(
        find.textContaining("You don't need to be tech-savvy."),
        findsNothing,
      );
      // One primary action, verbatim.
      expect(find.text("Let's get started"), findsOneWidget);
      // **No step indicator on this screen.** The reference sheet for screen 1 draws
      // none, and the screen now reproduces it. That is a live conflict with SF-20 and
      // FR-GEN-02, which ask for a visible indicator on *every* step — it is recorded on
      // `WelcomeScreen` itself and belongs in front of DES-01 sign-off rather than being
      // settled here. Asserted as an absence so that restoring the indicator is a
      // deliberate act with a failing test attached, not a silent drift.
      expect(find.byType(QStepProgressBar), findsNothing);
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

    testWidgets('the mascot is drawn, and the slot still holds its space', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.byType(QMascotSlot), findsOneWidget);
      // Waving has arrived; the other eight poses have not, and each still reserves.
      expect(
        QMascotSlot.hasArtworkFor(QeePose.waving),
        isTrue,
        reason: 'ONB-1 screen 1 is the pose the pack delivered first',
      );
      // **A floor rather than an exact height.** The band is now a share of the viewport
      // so the screen can fill a tall phone and give way on a short one, which means there
      // is no single correct number to assert — what must hold is that he never collapses
      // below the size at which he stops reading as a character.
      expect(
        tester.getSize(find.byType(QMascotSlot)).height,
        greaterThanOrEqualTo(WelcomeScreen.mascotMinHeight),
      );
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
      int signIns = 0;
      await tester.pumpWidget(screen(onSignIn: () => signIns++));
      await tester.pump();

      // The prompt line is gone with the reference sheet's two-button footer; the entry
      // itself is what AC 4 requires, and it is still here at full target size.
      expect(find.text('Already have an account?'), findsNothing);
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

      // **Subordinate in weight, which is what AC 4 asks for — not a particular variant.**
      // The reference sheet draws two buttons of equal size and unequal weight: one filled,
      // one outlined. An outlined button beside a filled one is subordinate; the criterion
      // says nothing about tertiary specifically, and a returning user who cannot find the
      // way back to their own account is the failure it names.
      final List<QButton> buttons = tester
          .widgetList<QButton>(find.byType(QButton))
          .toList();
      expect(
        buttons.where((QButton b) => b.variant == QButtonVariant.primary),
        hasLength(1),
      );
      expect(
        buttons.where((QButton b) => b.variant == QButtonVariant.secondary),
        hasLength(1),
      );
    });
  });

  group('ONB1-T11 — the primary action is not covered by the help affordance', () {
    testWidgets('the pinned action clears FND-4\'s reserved gutter', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(screen());
      await tester.pump();

      // FND-4's affordance floats bottom-right over every route. Found on device: it
      // landed on top of "Let's get started" — covering the one control the screen
      // exists to offer.
      final Rect action = tester.getRect(
        find.widgetWithText(QButton, "Let's get started"),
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
      await tester.pumpWidget(screen());
      await tester.pump();
      sink.clear();

      await tester.tap(find.text("Let's get started"));
      await tester.pump();

      expect(sink.names, contains('action_tapped'));
      expect(sink.payloads.last, containsPair('action', 'start_onboarding'));
      expect(sink.payloads.toString(), isNot(contains('get started')));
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
    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-1/welcome',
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
}
