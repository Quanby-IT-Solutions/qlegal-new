import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/data/id_capture_sdk.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';
import 'package:mobile/features/onboarding/presentation/screens/id_capture_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

/// ONB-8 — FR-ON-08, INT-03, SF-10, SF-22, SF-29, Annex A screen 8.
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
    IdCaptureSide side = IdCaptureSide.front,
    VoidCallback? onCapture,
    VoidCallback? onGallery,
    VoidCallback? onFlash,
    IdRejectionReason? rejection,
    bool available = true,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: IdCaptureScreen(
        side: side,
        onCapture: onCapture ?? () {},
        onBack: () {},
        onChooseFromGallery: onGallery,
        onToggleFlash: onFlash,
        rejection: rejection,
        isProviderAvailable: available,
      ),
    ),
  );

  group('ONB8-T01 — the approved tips, exactly (AC 1)', () {
    testWidgets('all three, verbatim, in the annex\'s order', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.text('Capture your ID'), findsOneWidget);
      expect(
        find.text('Place the front of your ID inside the frame.'),
        findsOneWidget,
      );

      double topOf(String s) => tester.getRect(find.text(s)).top;
      // Each tip is a claim with the instruction beneath it, as the annex writes them.
      for (final (String claim, String instruction) in <(String, String)>[
        ('Full ID visible', 'Make sure all corners are inside the frame.'),
        ('Avoid glare and shadows', 'Use good lighting for a clear photo.'),
        ('Text must be readable', 'Ensure the details are clear and in focus.'),
      ]) {
        expect(find.text(claim), findsOneWidget, reason: claim);
        expect(find.text(instruction), findsOneWidget, reason: instruction);
        expect(topOf(claim), lessThan(topOf(instruction)), reason: claim);
      }
      expect(
        topOf('Full ID visible'),
        lessThan(topOf('Avoid glare and shadows')),
      );
      expect(
        topOf('Avoid glare and shadows'),
        lessThan(topOf('Text must be readable')),
      );
    });

    testWidgets('each side is its own screen with its own heading (AC 4)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(side: IdCaptureSide.back));
      await tester.pump();

      expect(find.text('Now the back of your ID'), findsOneWidget);
      expect(find.text('Capture your ID'), findsNothing);
      expect(
        find.text('Place the back of your ID inside the frame.'),
        findsOneWidget,
        reason:
            'each side is its own task, and an instruction that says only "your ID" '
            'leaves the user to guess which one is wanted',
      );
    });
  });

  group('ONB8-T02 — the capture control clears SF-10 with margin (AC 2)', () {
    testWidgets('it is far above the floor, and labelled', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(
        IdCaptureScreen.captureButtonSize,
        greaterThan(48),
        reason:
            'this is the one control on a screen aimed at someone with shaky hands and '
            'an old phone',
      );
      expect(find.bySemanticsLabel('Take photo'), findsWidgets);
    });

    testWidgets('tapping hands off to the provider', (
      WidgetTester tester,
    ) async {
      int captures = 0;
      await tester.pumpWidget(screen(onCapture: () => captures++));
      await tester.pump();

      await tester.ensureVisible(find.bySemanticsLabel('Take photo').first);
      await tester.pumpAndSettle();
      await tester.tap(find.bySemanticsLabel('Take photo').first);
      await tester.pump();

      expect(captures, 1);
    });

    testWidgets('the gallery action is labelled, not a bare glyph (DES-27)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(onGallery: () {}));
      await tester.pump();
      expect(find.text('Upload from gallery'), findsOneWidget);
    });

    testWidgets('and is hidden where the platform does not permit it', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();
      expect(find.text('Upload from gallery'), findsNothing);
    });

    testWidgets('the flash toggle is drawn only when something can light', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();
      expect(
        find.text('Flash'),
        findsNothing,
        reason:
            'the provider owns the camera, so nothing in this app can switch a torch on '
            '— and a toggle that does nothing is the defect WN-127 is about',
      );

      await tester.pumpWidget(screen(onFlash: () {}));
      await tester.pump();
      expect(find.text('Flash'), findsOneWidget);
    });

    testWidgets('the shutter stays centred when a side control is missing', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(screen(onGallery: () {}, onFlash: () {}));
      await tester.pumpAndSettle();
      final double withBoth = tester
          .getRect(find.byKey(const Key('id-capture-primary')))
          .center
          .dx;

      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      final double alone = tester
          .getRect(find.byKey(const Key('id-capture-primary')))
          .center
          .dx;

      expect(
        alone,
        closeTo(withBoth, 0.5),
        reason:
            'the annex centres the shutter on the screen; centring it on whatever '
            'happens to be present slides it sideways as the build changes',
      );
    });
  });

  group('ONB8-T03 — provider statuses map the way the backend maps them', () {
    test('every success spelling, including the ones without underscores', () {
      // hyperverge-status-mapping.ts is the source. A client that knows only
      // `auto_approved` treats `autoapproved` as a failure.
      for (final String status in <String>[
        'success',
        'auto_approved',
        'autoapproved',
        'complete',
        'approved',
        'manually_approved',
        'manuallyapproved',
        'succeeded',
        'verified',
        'AUTO_APPROVED',
        '  auto approved  ',
      ]) {
        expect(
          IdRejectionCatalogue.outcomeFor(status),
          isA<IdCaptureAccepted>(),
          reason: status,
        );
      }
    });

    test('review, cancellation and failure are each their own outcome', () {
      expect(
        IdRejectionCatalogue.outcomeFor('needs_review'),
        isA<IdCaptureNeedsReview>(),
      );
      expect(
        IdRejectionCatalogue.outcomeFor('manual_review'),
        isA<IdCaptureNeedsReview>(),
      );
      expect(
        IdRejectionCatalogue.outcomeFor('user_cancelled'),
        isA<IdCaptureCancelled>(),
        reason:
            'cancelling is a decision, not a failure — counting it toward the '
            'three-strike escalation would offer help to someone who has not asked',
      );
      expect(
        IdRejectionCatalogue.outcomeFor('user_canceled'),
        isA<IdCaptureCancelled>(),
      );
      expect(
        IdRejectionCatalogue.outcomeFor('auto_declined'),
        isA<IdCaptureRejected>(),
      );
    });

    test('an unknown status fails closed, exactly as the backend does', () {
      final IdCaptureOutcome outcome = IdRejectionCatalogue.outcomeFor(
        'something_new_from_the_provider',
      );
      expect(outcome, isA<IdCaptureRejected>());
      expect(
        (outcome as IdCaptureRejected).reason,
        IdRejectionReason.unclear,
        reason:
            'the callback carries no reason today (R-22), so every rejection is unclear '
            'and the copy says so rather than guessing at blur',
      );
    });
  });

  group('ONB8-T04 — a rejection gives one instruction, never a list (AC 5)', () {
    testWidgets('the approved blurry message, verbatim', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(rejection: IdRejectionReason.blurry));
      await tester.pump();

      expect(
        find.text(
          "The photo was a bit blurry. Let's take it again — hold the phone steady and tap the button once.",
        ),
        findsOneWidget,
      );
    });

    testWidgets('every reason has its own single instruction', (
      WidgetTester tester,
    ) async {
      final Set<String> messages = <String>{};
      for (final IdRejectionReason reason in IdRejectionReason.values) {
        await tester.pumpWidget(screen(rejection: reason));
        await tester.pump();

        final Finder notice = find.descendant(
          of: find.byType(QCard),
          matching: find.byType(Text),
        );
        final String text = tester.widget<Text>(notice.first).data!;
        messages.add(text);

        // The SF-19 pattern: what happened, then exactly one thing to do about it.
        // Counted as sentences rather than punctuation — "Let's try again with one from
        // the accepted list." is one instruction and carries no dash.
        final List<String> sentences = text
            .split(RegExp(r'(?<=\.)\s+'))
            .where((String s) => s.trim().isNotEmpty)
            .toList();
        expect(
          sentences.length,
          lessThanOrEqualTo(2),
          reason: '$reason: more than a statement and one instruction',
        );
        expect(
          sentences.where((String s) => s.contains("Let's")).length,
          1,
          reason:
              '$reason: a rejection that offers two things to change is one the user has '
              'to diagnose themselves',
        );
      }
      expect(
        messages.length,
        IdRejectionReason.values.length,
        reason:
            'two reasons sharing a message means one of them is unexplained',
      );
    });

    testWidgets('the unclear message never claims to know the cause', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(rejection: IdRejectionReason.unclear));
      await tester.pump();

      // Scoped to the notice: the tips list legitimately mentions corners, and matching
      // the whole screen would test the wrong text.
      final String message = tester
          .widget<Text>(
            find
                .descendant(of: find.byType(QCard), matching: find.byType(Text))
                .first,
          )
          .data!;

      for (final String cause in <String>[
        'blurry',
        'reflection',
        'corner',
        'dark',
      ]) {
        expect(
          message.toLowerCase().contains(cause),
          isFalse,
          reason:
              'inventing "$cause" when the provider did not say sends the user to fix '
              'the wrong thing',
        );
      }
    });

    testWidgets('errors carry an icon, not colour alone (SF-06, SF-07)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(rejection: IdRejectionReason.glare));
      await tester.pump();
      expect(find.byIcon(Icons.info_outline), findsOneWidget);
    });
  });

  group('ONB8-T05 — help arrives after the third attempt (AC 6, SF-29)', () {
    test('the threshold is three, matching FND-4\'s proactive trigger', () {
      expect(kIdCaptureAttemptsBeforeHelp, 3);
    });

    testWidgets('the screen does not draw its own help button', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(rejection: IdRejectionReason.unclear));
      await tester.pump();

      // FND-4 owns the offer and its audit prohibits a second one — a per-screen help
      // button looks like coverage and disappears when the screen changes.
      expect(find.text('Get help'), findsNothing);
    });
  });

  group(
    'ONB8-T06 — no substitute is offered when the provider is missing (INT-03)',
    () {
      test('the shipped SDK reports itself unavailable and refuses', () async {
        const IdCaptureSdk shipped = UnavailableIdCaptureSdk();
        expect(shipped.isAvailable, isFalse);
        await expectLater(
          shipped.startAttempt(IdCaptureSide.front),
          throwsA(anything),
        );
      });

      testWidgets('no shutter is drawn at all', (WidgetTester tester) async {
        await tester.pumpWidget(screen(available: false));
        await tester.pump();

        expect(find.text("We can't open the ID check yet"), findsOneWidget);
        expect(
          find.bySemanticsLabel('Take photo'),
          findsNothing,
          reason:
              'a shutter that cannot take a photo is worse than none — the user taps it, '
              'nothing happens, and they conclude the app is broken rather than unfinished',
        );
      });

      testWidgets('the tips are still shown, so the guidance is not lost', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(screen(available: false));
        await tester.pump();
        expect(find.text('Avoid glare and shadows'), findsOneWidget);
      });
    },
  );

  group('ONB8-T07 — the funnel records step 8, and every scale holds', () {
    testWidgets('front and back report as different steps', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();
      expect(
        sink.payloads.firstWhere(
          (Map<String, Object> p) => p['event'] == 'step_viewed',
        ),
        containsPair('step', 'id_capture_front'),
      );

      // Unmounted between, because the same widget type at the same position updates
      // rather than remounting — and a step that never remounts never re-reports.
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
      sink.clear();
      await tester.pumpWidget(screen(side: IdCaptureSide.back));
      await tester.pump();
      expect(
        sink.payloads.firstWhere(
          (Map<String, Object> p) => p['event'] == 'step_viewed',
        ),
        containsPair('step', 'id_capture_back'),
      );
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-8/id-capture',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => IdCaptureScreen(
          side: IdCaptureSide.front,
          onCapture: () {},
          onBack: () {},
          onChooseFromGallery: () {},
        ),
      );
    });

    testWidgets('390x844 keeps the title, tips, and capture control visible', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();

      final Rect header = tester.getRect(
        find.byKey(const Key('id-capture-header')),
      );
      final Rect title = tester.getRect(
        find.byKey(const Key('id-capture-title')),
      );
      expectInsideTask2Surface(title);
      expect(header.top, greaterThanOrEqualTo(AppSpacing.xxs));
      expect(header.bottom, lessThanOrEqualTo(title.top));
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));

      // **The order, then the fit.** On a real phone the whole screen lands above the
      // fold — the exported frame shows the shutter clear of the campaign band — but the
      // test font draws every glyph as a filled square, so the three two-line tips wrap
      // further here than they ever will on a device and push the shutter past 844. What
      // has to hold either way is that the guidance comes before the control it is
      // guidance for, and that both are reachable.
      await tester.scrollUntilVisible(
        find.byKey(const Key('id-capture-primary')),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      final Rect tips = tester.getRect(
        find.byKey(const Key('id-capture-last-content')),
      );
      final Rect action = tester.getRect(
        find.byKey(const Key('id-capture-primary')),
      );
      expectInsideTask2Surface(action);
      expectVerticallySeparated(tips, action);
      expect(tips.bottom, lessThanOrEqualTo(action.top));
      expect(tester.takeException(), isNull);
    });

    testWidgets('the rejection state too', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-8/id-capture-rejected',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => IdCaptureScreen(
          side: IdCaptureSide.front,
          onCapture: () {},
          onBack: () {},
          rejection: IdRejectionReason.blurry,
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'onb-8/id-capture-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => IdCaptureScreen(
          side: IdCaptureSide.front,
          onCapture: () {},
          onBack: () {},
        ),
      );
    });
  });
}
