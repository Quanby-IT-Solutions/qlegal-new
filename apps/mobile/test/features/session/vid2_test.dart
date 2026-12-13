import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/screens/review_and_sign_screen.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';

import '../../support/evidence.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import 'task5_evidence_contract.dart';

/// VID-2 — FR-VID-04..10, SEC-06, SEC-08, SF-07, SF-18, TS-04, INT-04, INT-05.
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

  Widget session({
    NotarialSessionState state = const NotarialSessionState(),
    bool isAvailable = true,
    void Function(SessionControl)? onToggle,
    VoidCallback? onHelp,
    VoidCallback? onLeave,
    VoidCallback? onRejoin,
    String? window,
    bool hasCamera = true,
    bool hasMicrophone = true,
    VoidCallback? onRetryMedia,
    VoidCallback? onMediaSettings,
    VoidCallback? onManageDocuments,
    Widget? secondaryView,
    VoidCallback? onSwapView,
    String? swapLabel,
    bool isShowingScreenShare = false,
    bool canShareScreen = false,
    Widget? chat,
    VoidCallback? onOpenChat,
    int unreadMessages = 0,
    double textScale = 1,
    bool notarizedPdfReady = false,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    builder: (BuildContext context, Widget? child) => MediaQuery(
      data: MediaQuery.of(
        context,
      ).copyWith(textScaler: TextScaler.linear(textScale)),
      child: child!,
    ),
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        key: ValueKey<String>('${state.phase.name}-$isAvailable'),
        body: NotarialSessionScreen(
          endedOutcome: SessionOutcome.signed,
          state: state,
          notaryName: 'Atty. Reyes',
          documentReadyWindow: window,
          notarizedPdfReady: notarizedPdfReady,
          isAvailable: isAvailable,
          hasCamera: hasCamera,
          hasMicrophone: hasMicrophone,
          onRetryMedia: onRetryMedia,
          onMediaSettings: onMediaSettings,
          onManageDocuments: onManageDocuments,
          secondaryView: secondaryView,
          onSwapView: onSwapView,
          swapLabel: swapLabel,
          isShowingScreenShare: isShowingScreenShare,
          canShareScreen: canShareScreen,
          chat: chat,
          onOpenChat: onOpenChat,
          unreadMessages: unreadMessages,
          onToggle: onToggle ?? (SessionControl _) {},
          onHelp: onHelp ?? () {},
          onLeave: onLeave ?? () {},
          onRejoin: onRejoin ?? () {},
          onDone: () {},
        ),
      ),
    ),
  );

  group('VID2-T01 — five controls, text-labelled (AC 1, FR-VID-04, SF-07)', () {
    testWidgets(
      '390x844 session gives video the dominant non-overlapping region',
      (WidgetTester tester) async {
        await tester.binding.setSurfaceSize(const Size(390, 844));
        addTearDown(() => tester.binding.setSurfaceSize(null));

        await tester.pumpWidget(session());
        await tester.pump();

        final Finder root = find.byKey(const Key('session-live-root'));
        final Finder video = find.byKey(const Key('session-video-region'));
        final Finder controls = find.byKey(const Key('session-controls'));
        final Rect videoRect = tester.getRect(video);
        final Rect controlsRect = tester.getRect(controls);

        expect(tester.getSize(root), const Size(390, 844));
        expect(videoRect.height, greaterThan(controlsRect.height * 3));
        expect(videoRect.bottom, lessThanOrEqualTo(controlsRect.top));
        for (final String control in <String>[
          'microphone',
          'camera',
          'speaker',
          'help',
          'leave',
        ]) {
          expect(
            find.byKey(Key('session-control-$control')),
            findsOneWidget,
            reason: control,
          );
        }
      },
    );

    testWidgets('all five, each with words as well as an icon', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(session());
      await tester.pump();

      for (final String label in <String>[
        'Mute',
        'Camera',
        'Speaker',
        'Help',
        'End',
      ]) {
        expect(
          find.text(label),
          findsOneWidget,
          reason: '$label: FR-VID-04 and SF-07 both prohibit icons alone',
        );
      }
    });

    testWidgets('the controls reflow and remain reachable at large text', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
      addTearDown(() => tester.binding.setSurfaceSize(null));

      for (final double scale in <double>[1.5, 2]) {
        int helpRequests = 0;
        await tester.pumpWidget(
          session(textScale: scale, onHelp: () => helpRequests++),
        );
        await tester.pump();

        // Decided 2026-10-07: at large text the controls wrap onto more rows so all
        // of them are on screen at once, rather than scrolling sideways.
        expect(
          find.ancestor(
            of: find.text('Mute'),
            matching: find.byType(SingleChildScrollView),
          ),
          findsNothing,
        );
        for (final String label in <String>[
          'Mute',
          'Camera',
          'Speaker',
          'Help',
          'End',
        ]) {
          final Rect r = tester.getRect(find.text(label));
          expect(r.left, greaterThanOrEqualTo(0), reason: label);
          expect(
            r.right,
            lessThanOrEqualTo(kSmallestSupportedScreen.width),
            reason: label,
          );
          expect(find.text(label).hitTestable(), findsOneWidget);
        }
        await tester.tap(find.text('Help'));
        await tester.pump();
        expect(helpRequests, 1);
      }
    });

    test('the set is closed at five, plus screen share where it can work', () {
      // **Edited deliberately, which is what this assertion existed to force** (`WN-229`,
      // DES-35). The criterion says "limited to", and the row a user sees still is: the
      // sixth value is drawn only where the platform can publish a screen, so the approved
      // five are exactly what appears on a build that cannot. Anything beyond this needs
      // the same argument made again, in writing.
      expect(SessionControl.values, hasLength(6));
      expect(
        SessionControl.values.where(
          (SessionControl c) => c != SessionControl.screenShare,
        ),
        hasLength(5),
      );
    });

    testWidgets(
      'a platform that cannot share draws the approved five and no more',
      (WidgetTester tester) async {
        await tester.pumpWidget(session());
        await tester.pump();

        expect(
          find.text('Share screen'),
          findsNothing,
          reason:
              'absent, never disabled — a control that can never succeed is the defect '
              'WN-089 removed from the sign-in screen',
        );
        for (final String label in <String>[
          'Mute',
          'Camera',
          'Speaker',
          'Help',
          'End',
        ]) {
          expect(find.text(label), findsOneWidget);
        }
      },
    );

    testWidgets(
      'a platform that can share draws it, with words like the rest',
      (WidgetTester tester) async {
        await tester.pumpWidget(session(canShareScreen: true));
        await tester.pump();

        expect(find.text('Share screen'), findsOneWidget);
        for (final String label in <String>[
          'Mute',
          'Camera',
          'Speaker',
          'Help',
          'End',
        ]) {
          expect(find.text(label), findsOneWidget);
        }
      },
    );

    testWidgets('the label says what the tap will do while sharing', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        session(
          canShareScreen: true,
          state: const NotarialSessionState(isSharingScreen: true),
        ),
      );
      await tester.pump();

      expect(find.text('Stop sharing'), findsOneWidget);
      expect(find.text('Share screen'), findsNothing);
      expect(
        find.text('You are sharing your screen'),
        findsOneWidget,
        reason:
            'somebody who cannot tell they are still sharing is somebody exposing a '
            'phone they think is private',
      );
    });

    testWidgets('a label says what the tap will do, not what is true now', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(session());
      await tester.pump();
      expect(find.text('Mute'), findsOneWidget);

      await tester.pumpWidget(
        session(state: const NotarialSessionState(isMicrophoneOn: false)),
      );
      await tester.pump();
      expect(
        find.text('Unmute'),
        findsOneWidget,
        reason:
            'a button reading "Mute" while you are already muted is how someone ends up '
            'talking to nobody',
      );
    });

    testWidgets('toggling reports which control', (WidgetTester tester) async {
      final List<SessionControl> toggled = <SessionControl>[];
      await tester.pumpWidget(session(onToggle: toggled.add));
      await tester.pump();

      await tester.tap(find.text('Camera'));
      await tester.pump();
      await tester.tap(find.text('Speaker'));
      await tester.pump();

      expect(toggled, <SessionControl>[
        SessionControl.camera,
        SessionControl.speaker,
      ]);
    });

    testWidgets('leaving is confirmed with FND-1\'s component (SF-24)', (
      WidgetTester tester,
    ) async {
      int left = 0;
      await tester.pumpWidget(session(onLeave: () => left++));
      await tester.pump();

      await tester.tap(find.text('End'));
      await tester.pumpAndSettle();

      expect(find.byType(QConfirmationDialog), findsOneWidget);
      expect(find.text('Leave this session?'), findsOneWidget);
      expect(
        find.textContaining("The notarization isn't finished"),
        findsOneWidget,
      );
      expect(
        left,
        0,
        reason:
            'leaving a notarial act mid-session is destructive and is confirmed',
      );

      await tester.tap(find.text('Leave the session'));
      await tester.pumpAndSettle();
      expect(left, 1);
    });
  });

  group('VID2-T02 — the disconnect drill, in both directions (AC 3, DoD)', () {
    test('the user\'s own drop retries, then hands the decision back', () {
      NotarialSessionState state = const NotarialSessionState()
          .selfDisconnected();
      expect(state.phase, ConnectionPhase.reconnectingSelf);
      expect(state.reconnectAttempt, 1);
      expect(state.isRejoinable, isTrue);

      for (int i = 0; i < NotarialSessionState.maxReconnectAttempts; i++) {
        state = state.nextReconnectAttempt();
      }
      expect(
        state.phase,
        ConnectionPhase.reconnectFailed,
        reason:
            'an unbounded reconnect leaves someone watching a spinner through the '
            'appointment they were waiting for',
      );
      expect(
        state.isRejoinable,
        isTrue,
        reason:
            'FR-VID-07: the appointment is never lost without the recovery path',
      );
    });

    test('the notary\'s drop is a different state, with no attempt counter', () {
      final NotarialSessionState state = const NotarialSessionState()
          .notaryDisconnected();
      expect(state.phase, ConnectionPhase.waitingForNotary);
      expect(
        state.reconnectAttempt,
        0,
        reason:
            'the app is not retrying anything, and "attempt 1 of 3" would suggest it was',
      );
    });

    testWidgets('each direction gets its own words', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        session(state: const NotarialSessionState().selfDisconnected()),
      );
      await tester.pump();
      expect(find.text('Reconnecting…'), findsOneWidget);
      expect(
        find.textContaining('Your appointment is safe'),
        findsOneWidget,
        reason:
            'the sentence that stops the user closing the app, which is what actually '
            'loses the session',
      );
      expect(find.text('Attempt 1 of 3'), findsOneWidget);

      await tester.pumpWidget(
        session(state: const NotarialSessionState().notaryDisconnected()),
      );
      await tester.pump();
      expect(find.text("Your notary has left the room"), findsOneWidget);
      expect(
        find.textContaining('Attempt'),
        findsNothing,
        reason: 'nothing is being retried on this side',
      );
    });

    testWidgets('exhausted attempts offer the recovery path', (
      WidgetTester tester,
    ) async {
      int rejoins = 0;
      await tester.pumpWidget(
        session(
          state: const NotarialSessionState(
            phase: ConnectionPhase.reconnectFailed,
          ),
          onRejoin: () => rejoins++,
        ),
      );
      await tester.pump();

      expect(find.text("We couldn't get you back in"), findsOneWidget);
      expect(
        find.textContaining("Your appointment hasn't been lost"),
        findsOneWidget,
      );
      await tester.tap(find.text('Rejoin the session'));
      await tester.pumpAndSettle();
      expect(rejoins, 1);
    });

    test('reconnecting clears the counter', () {
      final NotarialSessionState state = const NotarialSessionState()
          .selfDisconnected()
          .nextReconnectAttempt()
          .reconnected();
      expect(state.phase, ConnectionPhase.connected);
      expect(state.reconnectAttempt, 0);
    });
  });

  group('VID2-T03 — awake, and warned about battery (AC 4, FR-VID-08)', () {
    test('the wake lock is held while interrupted, not only while live', () {
      expect(const NotarialSessionState().needsWakeLock, isTrue);
      expect(
        const NotarialSessionState().selfDisconnected().needsWakeLock,
        isTrue,
        reason:
            'a screen that sleeps during a reconnect is a session the user does not come '
            'back to — the phone locks and the retry never lands',
      );
      expect(
        const NotarialSessionState().ended().needsWakeLock,
        isFalse,
        reason: 'a lock that outlives the session drains a phone in a pocket',
      );
    });

    testWidgets('a low battery warns, and reassures in the same breath', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        session(state: const NotarialSessionState(isBatteryLow: true)),
      );
      await tester.pump();

      expect(find.text('Your battery is getting low'), findsOneWidget);
      expect(
        find.textContaining("the appointment won't be lost"),
        findsOneWidget,
        reason:
            'a warning without reassurance prompts panic rather than action',
      );
    });

    test('the shipped wake lock is silent, not fatal', () async {
      const WakeLock lock = UnavailableWakeLock();
      await lock.acquire();
      await lock.release();
      // No throw: a screen that dims is a degraded session, not a failed one, and taking
      // down a notarial act over a wake lock would be the cure being worse.
    });

    test('the disclosure recorder refuses rather than no-opping', () {
      const RecordingDisclosureRecorder recorder =
          UnavailableRecordingDisclosureRecorder();
      expect(
        recorder.record(
          appointmentId: 'a',
          acknowledgedAt: DateTime.utc(2026),
          noticeVersion: '1',
        ),
        throwsA(anything),
        reason:
            'a consent that was never recorded looks identical to one that was — unlike '
            'a wake lock, this must not proceed as though it had worked',
      );
    });
  });

  group('VID2-T04 — recording disclosure before joining (AC 5, SEC-08)', () {
    test('the acknowledgement is part of the state, and starts false', () {
      expect(
        const NotarialSessionState().hasAcknowledgedRecording,
        isFalse,
        reason: 'SEC-08 prohibits a pre-ticked consent',
      );
      expect(
        const NotarialSessionState()
            .copyWith(hasAcknowledgedRecording: true)
            .hasAcknowledgedRecording,
        isTrue,
      );
    });
  });

  group('VID2-T05 — a definite end (AC 6, FR-VID-10)', () {
    testWidgets('it says what happens next and where the document goes', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        session(state: const NotarialSessionState().ended()),
      );
      await tester.pump();

      expect(find.text('Your session is finished'), findsOneWidget);
      expect(
        find.textContaining("you'll find it in your documents"),
        findsOneWidget,
      );
      for (final String guess in <String>[
        'an hour',
        'minutes',
        'usually takes',
      ]) {
        expect(
          find.textContaining(guess),
          findsNothing,
          reason: '$guess: the window is Client-owned (WN-050)',
        );
      }
    });

    testWidgets('a supplied window is stated', (WidgetTester tester) async {
      await tester.pumpWidget(
        session(state: const NotarialSessionState().ended(), window: 'an hour'),
      );
      await tester.pump();
      expect(find.text('This usually takes an hour.'), findsOneWidget);
    });
  });

  group(
    'VID2-T06 — the signature, shared with SGN-1 (AC 2, FR-VID-06, SF-18)',
    () {
      testWidgets('FND-1\'s pad, one instruction, and a way out', (
        WidgetTester tester,
      ) async {
        final QSignatureController controller = QSignatureController();
        addTearDown(controller.dispose);
        int later = 0;

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: AnalyticsScope(
              service: analytics,
              child: Scaffold(
                body: ReviewAndSignScreen(
                  controller: controller,
                  documentTitle: 'Affidavit',
                  pageNumber: 1,
                  pageCount: 4,
                  tapAlternative: QTapEquivalent(
                    label: 'Ask the notary for help',
                    onTap: () {},
                  ),
                  onSigned: (QSignature _) {},
                  onSignLater: () => later++,
                  onBack: () {},
                ),
              ),
            ),
          ),
        );
        await tester.pump();

        expect(
          find.byType(QSignaturePad),
          findsOneWidget,
          reason:
              "SGN-1's technical note: build it once in FND-1 and consume it in both — this "
              'is the other consumer',
        );
        expect(find.text('Review & Sign'), findsOneWidget);
        expect(find.text('Page 1 of 4'), findsOneWidget);
        expect(
          find.textContaining(
            'you can clear it and start again as often as you like',
          ),
          findsOneWidget,
          reason:
              'retrying without penalty has to be said, not merely permitted',
        );

        await tester.ensureVisible(find.text("I'll sign later"));
        await tester.pumpAndSettle();
        await tester.tap(find.text("I'll sign later"));
        await tester.pumpAndSettle();
        expect(later, 1);
      });
    },
  );

  group('VID2-T07 — screenshot protection and INT-04/05 (AC 7)', () {
    testWidgets('the session is a protected surface (SEC-06)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(session());
      await tester.pump();

      final QProtectedSurface guard = tester.widget<QProtectedSurface>(
        find.byType(QProtectedSurface),
      );
      expect(
        guard.surfaceId,
        'notarial_session',
        reason:
            'HRD-1\'s matrix already lists it: the session IS the notarial act, and the '
            'notary is the custodian of its recording — not the parties',
      );
    });

    test('the realtime channel refuses rather than polling', () async {
      const SessionEvents events = UnavailableSessionEvents();
      expect(events.connect('room-1'), throwsA(anything));
      expect(
        await events.events.toList(),
        isEmpty,
        reason:
            'polling for session state would show a notary who left two minutes ago, '
            'which in a legal proceeding is worse than showing nothing',
      );
    });

    testWidgets('a session that could not start says so', (
      WidgetTester tester,
    ) async {
      // The copy used to read "we can't run the session in the app yet", which was true
      // while INT-04 was unwired and became a lie the moment it was (`WN-192`). The app
      // can run a session now; this is one that did not start, and the difference matters
      // because the old wording told the user not to bother trying again.
      await tester.pumpWidget(session(isAvailable: false));
      await tester.pump();

      expect(find.text("We couldn't start this session"), findsOneWidget);
      expect(
        find.textContaining('join again'),
        findsOneWidget,
        reason: 'a failed connection is usually worth one more try',
      );
      expect(find.text('End'), findsNothing);
    });
  });

  group('VID2-T08 — rotation, the funnel and every scale (AC 8, TS-04)', () {
    testWidgets('connected session at 100 / 150 / 200 % and 310% guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'vid-2/connected',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        // The room stops growing at 200% (SessionLiveView.maxTextScale, decided
        // 2026-10-07): it cannot scroll, and at 3.1 its bars were taller than the phone.
        checkTextGrowth: false,
        builder: (BuildContext context) => NotarialSessionScreen(
          state: const NotarialSessionState(),
          notaryName: 'Atty. Reyes',
          onToggle: (SessionControl _) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: () {},
        ),
      );
      await expectTask5EvidenceFrames(
        tester,
        task5ScaleFrames('vid-2/connected'),
      );
    });

    testWidgets('the session functions in landscape (TS-04)', (
      WidgetTester tester,
    ) async {
      // GOV-1's orientation decision exempts the session from the portrait lock, so it
      // must work both ways. Asserted by rendering at a landscape surface and checking
      // the controls are all still there and nothing overflowed.
      tester.view.physicalSize = const Size(800, 400);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);

      await tester.pumpWidget(session());
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      for (final String label in <String>[
        'Mute',
        'Camera',
        'Speaker',
        'Help',
        'End',
      ]) {
        expect(find.text(label), findsOneWidget, reason: 'landscape: $label');
      }
    });

    testWidgets('each phase reports its own funnel step', (
      WidgetTester tester,
    ) async {
      const Map<ConnectionPhase, String> steps = <ConnectionPhase, String>{
        ConnectionPhase.connected: 'session_live',
        ConnectionPhase.reconnectingSelf: 'session_reconnecting',
        ConnectionPhase.waitingForNotary: 'session_notary_dropped',
        ConnectionPhase.reconnectFailed: 'session_reconnect_failed',
        ConnectionPhase.ended: 'session_ended',
      };
      for (final MapEntry<ConnectionPhase, String> entry in steps.entries) {
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pump();
        sink.clear();
        await tester.pumpWidget(
          session(state: NotarialSessionState(phase: entry.key)),
        );
        await tester.pump();
        expect(
          sink.payloads.firstWhere(
            (Map<String, Object> p) => p['event'] == 'step_viewed',
          ),
          containsPair('step', entry.value),
          reason: entry.key.name,
        );
      }
    });

    test('the elapsed timer is drawn as digits and spoken as words', () async {
      expect(
        NotarialSessionState.formatElapsed(
          const Duration(minutes: 8, seconds: 24),
        ),
        '00:08:24',
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      expect(
        const NotarialSessionState(
          elapsed: Duration(minutes: 8),
        ).spokenElapsedOf(l10n),
        contains('8 minutes'),
      );
    });

    testWidgets('the ended screen at 100 / 150 / 200 %', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'vid-2/ended',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => NotarialSessionScreen(
          endedOutcome: SessionOutcome.signed,
          state: const NotarialSessionState().ended(),
          notaryName: 'Atty. Reyes',
          onToggle: (SessionControl _) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: () {},
        ),
      );
      await expectTask5EvidenceFrames(tester, task5ScaleFrames('vid-2/ended'));
    });

    testWidgets(
      'ended state shows an honest processing checklist above Continue',
      (WidgetTester tester) async {
        await tester.binding.setSurfaceSize(const Size(390, 844));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        await tester.pumpWidget(
          session(state: const NotarialSessionState().ended()),
        );
        await tester.pump();

        final Finder checklist = find.byKey(
          const Key('session-processing-checklist'),
        );
        final Finder signed = find.byKey(
          const Key('session-processing-signed'),
        );
        final Finder preparing = find.byKey(
          const Key('session-processing-preparing'),
        );
        final Finder action = find.byKey(
          const Key('session-processing-action'),
        );
        expect(checklist, findsOneWidget);
        expect(signed, findsOneWidget);
        expect(preparing, findsOneWidget);
        expect(
          tester.getRect(checklist).bottom,
          lessThanOrEqualTo(tester.getRect(action).top),
        );
        expect(action.hitTestable(), findsOneWidget);
      },
    );

    testWidgets(
      'once the document is on the phone the checklist says so, not "getting"',
      (WidgetTester tester) async {
        // stg-qlegal, 2026-11-02, appointment d46e9641: View document and Download were
        // on screen and worked, while the row above them spun "Getting your notarised
        // document…" for as long as the screen was open.
        await tester.pumpWidget(
          session(
            state: const NotarialSessionState().ended(),
            notarizedPdfReady: true,
          ),
        );
        await tester.pump();

        expect(
          find.byKey(const Key('session-processing-ready')),
          findsOneWidget,
        );
        expect(
          find.byKey(const Key('session-processing-preparing')),
          findsNothing,
        );
        expect(find.byType(CircularProgressIndicator), findsNothing);
        expect(find.text('Your notarised document is ready.'), findsOneWidget);
        expect(find.text('Everyone has signed.'), findsOneWidget);
        expect(
          find.textContaining('completing the notarisation'),
          findsNothing,
        );
        expect(
          find.textContaining('completing your document now'),
          findsNothing,
        );
        expect(
          find.textContaining('Read or download it below'),
          findsOneWidget,
        );
      },
    );

    testWidgets('and the reconnect state at +40% message length', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'vid-2/reconnecting-pseudo',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => NotarialSessionScreen(
          state: const NotarialSessionState(
            phase: ConnectionPhase.reconnectFailed,
          ),
          notaryName: 'Atty. Reyes',
          onToggle: (SessionControl _) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: () {},
        ),
      );
      await expectTask5EvidenceFrames(
        tester,
        task5ScaleFrames('vid-2/reconnecting-pseudo-pseudo'),
      );
    });

    testWidgets('loading, error, and unavailable session states remain usable', (
      WidgetTester tester,
    ) async {
      final Map<String, ({NotarialSessionState state, bool available})> states =
          <String, ({NotarialSessionState state, bool available})>{
            'reconnecting': (
              state: const NotarialSessionState(
                phase: ConnectionPhase.reconnectingSelf,
              ),
              available: true,
            ),
            'reconnect-failed': (
              state: const NotarialSessionState(
                phase: ConnectionPhase.reconnectFailed,
              ),
              available: true,
            ),
            'unavailable': (
              state: const NotarialSessionState(),
              available: false,
            ),
          };

      for (final MapEntry<
            String,
            ({NotarialSessionState state, bool available})
          >
          entry
          in states.entries) {
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pump();
        await SnapshotHarness.verify(
          tester,
          name: 'vid-2/${entry.key}',
          chrome: PumpChrome.page,
          surfaceSize: const Size(390, 844),
          // The live room is capped at 200%; the unavailable page scrolls and still
          // grows (SessionLiveView.maxTextScale).
          checkTextGrowth: !entry.value.available,
          builder: (BuildContext context) => NotarialSessionScreen(
            state: entry.value.state,
            isAvailable: entry.value.available,
            notaryName: 'Atty. Reyes',
            onToggle: (SessionControl _) {},
            onHelp: () {},
            onLeave: () {},
            onRejoin: () {},
            onDone: () {},
          ),
        );
        await expectTask5EvidenceFrames(
          tester,
          task5ScaleFrames('vid-2/${entry.key}'),
        );
      }
    });

    testWidgets('the 200% reconnect body scrolls behind its pinned action', (
      WidgetTester tester,
    ) async {
      const Key captureKey = Key('reconnect-scrolled-evidence');
      final String? fontFamily = await ensureEvidenceFonts(tester);
      await pumpComponent(
        tester,
        RepaintBoundary(
          key: captureKey,
          child: ColoredBox(
            color: AppTheme.light().colorScheme.surface,
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.xs),
              child: NotarialSessionScreen(
                state: const NotarialSessionState(
                  phase: ConnectionPhase.reconnectFailed,
                ),
                notaryName: 'Atty. Reyes',
                onToggle: (SessionControl _) {},
                onHelp: () {},
                onLeave: () {},
                onRejoin: () {},
                onDone: () {},
              ),
            ),
          ),
        ),
        chrome: PumpChrome.page,
        textScale: 2,
        locale: AppLocale.pseudo,
        surfaceSize: task5SurfaceSize,
        theme: AppTheme.light(fontFamily: fontFamily),
      );

      final Finder bodyScroller = find.byWidgetPredicate(
        (Widget widget) =>
            widget is SingleChildScrollView &&
            widget.scrollDirection == Axis.vertical,
      );
      expect(bodyScroller, findsOneWidget);
      await tester.drag(
        bodyScroller,
        const Offset(0, -AppSizing.minTouchTarget * 3),
      );
      await tester.pumpAndSettle();

      final ScrollableState scrollable = tester.state<ScrollableState>(
        find.descendant(of: bodyScroller, matching: find.byType(Scrollable)),
      );
      expect(scrollable.position.pixels, greaterThan(0));
      expect(find.byType(QButton).hitTestable(), findsOneWidget);
      await captureEvidence(
        tester,
        captureKey,
        'vid-2/reconnecting-pseudo-pseudo@200-scrolled',
      );
      await expectTask5EvidenceFrames(tester, const <String>[
        'vid-2/reconnecting-pseudo-pseudo@200-scrolled',
      ]);
    });

    // Annex A-2 screen 8. Its evidence was missing until QA-1's conformance pack paired
    // the approved screens against what the snapshot tests actually wrote — the screen was
    // built and tested for behaviour, and never captured. That is the gap the pack exists
    // to find.
    testWidgets('the review-and-sign screen at 100 / 150 / 200 %', (
      WidgetTester tester,
    ) async {
      final QSignatureController controller = QSignatureController();
      addTearDown(controller.dispose);

      await SnapshotHarness.verify(
        tester,
        name: 'vid-2/review-and-sign',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => ReviewAndSignScreen(
          controller: controller,
          documentTitle: 'Affidavit of Loss',
          pageNumber: 1,
          pageCount: 4,
          tapAlternative: QTapEquivalent(
            label: 'Ask the notary for help',
            onTap: () {},
          ),
          onSigned: (QSignature _) {},
          onSignLater: () {},
          onBack: () {},
        ),
      );
      await expectTask5EvidenceFrames(
        tester,
        task5ScaleFrames('vid-2/review-and-sign'),
      );
      await SnapshotHarness.verify(
        tester,
        name: 'vid-2/review-and-sign-round3',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        scales: const <double>[3.1],
        checkGuardRail: false,
        builder: (BuildContext context) => ReviewAndSignScreen(
          controller: controller,
          documentTitle: 'Affidavit of Loss',
          pageNumber: 1,
          pageCount: 4,
          tapAlternative: QTapEquivalent(
            label: 'Ask the notary for help',
            onTap: () {},
          ),
          onSigned: (QSignature _) {},
          onSignLater: () {},
          onBack: () {},
        ),
      );
      await expectTask5EvidenceFrames(tester, const <String>[
        'vid-2/review-and-sign-round3@310',
      ]);
    });

    testWidgets(
      'review and sign keeps the signing surface and exit reachable',
      (WidgetTester tester) async {
        const Key captureKey = Key('review-sign-scrolled-evidence');
        final QSignatureController controller = QSignatureController();
        addTearDown(controller.dispose);

        await tester.binding.setSurfaceSize(const Size(390, 844));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: AnalyticsScope(
              service: analytics,
              child: Scaffold(
                body: RepaintBoundary(
                  key: captureKey,
                  child: ReviewAndSignScreen(
                    controller: controller,
                    documentTitle: 'Affidavit of Loss',
                    pageNumber: 1,
                    pageCount: 4,
                    tapAlternative: QTapEquivalent(
                      label: 'Ask the notary for help',
                      onTap: () {},
                    ),
                    onSigned: (QSignature _) {},
                    onSignLater: () {},
                    onBack: () {},
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pump();

        expect(
          tester.getSize(find.byKey(const Key('review-sign-root'))),
          const Size(390, 844),
        );
        final Finder signingSurface = find.byKey(
          const Key('review-signing-surface'),
        );
        final Finder laterAction = find.byKey(const Key('review-sign-later'));
        expect(signingSurface, findsOneWidget);
        await tester.ensureVisible(laterAction);
        await tester.pumpAndSettle();
        expect(laterAction.hitTestable(), findsOneWidget);
        expect(
          tester.getRect(signingSurface).bottom,
          lessThanOrEqualTo(tester.getRect(laterAction).top),
        );
        await captureEvidence(
          tester,
          captureKey,
          'vid-2/review-and-sign@100-scrolled',
        );
        await expectTask5EvidenceFrames(tester, const <String>[
          'vid-2/review-and-sign@100-scrolled',
        ]);
      },
    );

    testWidgets(
      'review continuation frames the next control and every scale can tap it',
      (WidgetTester tester) async {
        for (final ({Size size, double scale}) variant
            in <({Size size, double scale})>[
              (size: const Size(390, 844), scale: 1),
              (size: const Size(375, 667), scale: 1),
              (size: const Size(375, 667), scale: 1.5),
              (size: const Size(375, 667), scale: 2),
              (size: const Size(375, 667), scale: 3.1),
            ]) {
          int later = 0;
          final QSignatureController controller = QSignatureController();
          addTearDown(controller.dispose);
          await tester.pumpWidget(const SizedBox.shrink());
          await tester.pump();
          await tester.binding.setSurfaceSize(variant.size);
          await tester.pumpWidget(
            MaterialApp(
              theme: AppTheme.light(),
              locale: AppLocale.english,
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppLocale.supported,
              home: MediaQuery(
                data: MediaQueryData(
                  size: variant.size,
                  textScaler: TextScaler.linear(variant.scale),
                ),
                child: Scaffold(
                  body: ReviewAndSignScreen(
                    controller: controller,
                    documentTitle: 'Affidavit of Loss',
                    pageNumber: 1,
                    pageCount: 4,
                    tapAlternative: QTapEquivalent(
                      label: 'Ask the notary for help',
                      onTap: () {},
                    ),
                    onSigned: (QSignature _) {},
                    onSignLater: () => later++,
                    onBack: () {},
                  ),
                ),
              ),
            ),
          );
          await tester.pump();

          final Finder root = find.byKey(const Key('review-sign-root'));
          final Finder cue = find.byKey(const Key('review-sign-continuation'));
          final Finder action = find.byKey(const Key('review-sign-later'));
          expect(cue, findsOneWidget, reason: '$variant');
          expect(
            tester.getRect(action).top,
            greaterThanOrEqualTo(tester.getRect(cue).bottom),
            reason: '$variant',
          );
          if (variant.size == const Size(390, 844) && variant.scale == 1) {
            expect(
              tester.getRect(cue).bottom,
              lessThanOrEqualTo(tester.getRect(root).bottom),
            );
            expect(
              tester.getRect(action).top,
              greaterThanOrEqualTo(tester.getRect(root).bottom),
            );
          }

          await tester.ensureVisible(action);
          await tester.pumpAndSettle();
          expect(action.hitTestable(), findsOneWidget, reason: '$variant');
          await tester.tap(action);
          await tester.pump();
          expect(later, 1, reason: '$variant');
        }
        await tester.binding.setSurfaceSize(null);
      },
    );
  });

  group('VID2-T13 — the session carries messages (`WN-205`)', () {
    testWidgets('the control opens them, and says how many are unread', (
      WidgetTester tester,
    ) async {
      // The ENP could type and the client was never shown it, nor told one had arrived —
      // a silent one-way failure during a legal proceeding.
      bool opened = false;
      await tester.pumpWidget(
        session(onOpenChat: () => opened = true, unreadMessages: 3),
      );
      await tester.pump();

      // The count is spoken, not left to a coloured dot (SF-07).
      expect(
        find.bySemanticsLabel('Messages, 3 unread messages'),
        findsOneWidget,
      );
      await tester.tap(find.bySemanticsLabel('Messages, 3 unread messages'));
      await tester.pump();
      expect(opened, isTrue);
    });

    testWidgets('the panel covers the session without ending it', (
      WidgetTester tester,
    ) async {
      // Navigating to messages would tear down the room (`WN-201`); this is drawn over it.
      await tester.pumpWidget(
        session(
          onOpenChat: () {},
          chat: const ColoredBox(
            color: Color(0xFFFFFFFF),
            child: Center(child: Text('panel')),
          ),
        ),
      );
      await tester.pump();
      expect(find.text('panel'), findsOneWidget);
      // The session is still beneath it, not replaced.
      expect(find.text('Notary Session'), findsOneWidget);
    });

    testWidgets('with no unread, no count is announced', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(session(onOpenChat: () {}));
      await tester.pump();
      expect(find.bySemanticsLabel('Messages'), findsOneWidget);
      expect(find.textContaining('unread'), findsNothing);
    });

    testWidgets('where messaging is unavailable, no control is drawn', (
      WidgetTester tester,
    ) async {
      // WN-089 — never a control that cannot succeed.
      await tester.pumpWidget(session());
      await tester.pump();
      expect(find.byIcon(Icons.forum_outlined), findsNothing);
    });
  });

  group('VID2-T12 — the shared screen says so, and can be swapped (`WN-204`)', () {
    testWidgets('a screen on the stage is announced, not inferred', (
      WidgetTester tester,
    ) async {
      // A shared document and a camera pointed at a desk look alike on a phone, and SF-07
      // forbids leaving meaning to the picture.
      await tester.pumpWidget(
        session(
          isShowingScreenShare: true,
          secondaryView: const SizedBox(key: ValueKey<String>('tile')),
          onSwapView: () {},
          swapLabel: 'Show your notary instead',
        ),
      );
      await tester.pump();
      expect(find.text('Your notary is sharing their screen'), findsOneWidget);
    });

    testWidgets('the tile swaps, and says what it will show', (
      WidgetTester tester,
    ) async {
      int swaps = 0;
      await tester.pumpWidget(
        session(
          isShowingScreenShare: true,
          secondaryView: const SizedBox(key: ValueKey<String>('tile')),
          onSwapView: () => swaps++,
          swapLabel: 'Show your notary instead',
        ),
      );
      await tester.pump();

      // SF-28 — the action is labelled, not left to be discovered by touching things.
      final Finder swapControl = find.bySemanticsLabel(
        'Show your notary instead',
      );
      expect(
        tester.getSemantics(swapControl),
        matchesSemantics(label: 'Show your notary instead', isButton: true),
      );
      expect(swapControl.hitTestable(), findsOneWidget);
      await tester.tap(swapControl);
      await tester.pump();
      expect(swaps, 1);
    });

    testWidgets('with nobody sharing, no tile and no notice', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(session());
      await tester.pump();
      expect(find.textContaining('sharing their screen'), findsNothing);
      expect(find.byKey(const ValueKey<String>('tile')), findsNothing);
    });
  });

  group('VID2-T11 — not joined yet is not a dropped connection (`WN-202`)', () {
    testWidgets('an empty room says the notary has not joined', (
      WidgetTester tester,
    ) async {
      // Reported: the app said "Your notary\'s connection dropped" while the notary was
      // sitting in the meeting. That copy claims an incident. Nobody arriving yet is not
      // one, and telling a client their notary dropped invites them to leave.
      await tester.pumpWidget(
        session(
          state: const NotarialSessionState(
            phase: ConnectionPhase.notaryNotJoinedYet,
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Waiting for your notary to join'), findsOneWidget);
      expect(find.textContaining('has left the room'), findsNothing);
      // Confirms the user\'s own side first: the thing they doubt is whether they joined
      // correctly, and leaving is the failure this screen exists to prevent.
      expect(find.textContaining("You're connected"), findsOneWidget);
      expect(find.textContaining('stay on this screen'), findsOneWidget);
    });

    testWidgets('a notary who was here and left still reads as having left', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        session(
          state: const NotarialSessionState(
            phase: ConnectionPhase.waitingForNotary,
          ),
        ),
      );
      await tester.pump();
      expect(find.textContaining('has left the room'), findsOneWidget);
    });

    test('the two phases are distinct, and every one is mapped', () {
      expect(
        ConnectionPhase.notaryNotJoinedYet,
        isNot(ConnectionPhase.waitingForNotary),
      );
      expect(ConnectionPhase.values, hasLength(6));
    });
  });

  testWidgets('media recovery and ENP document controls fit on a phone', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    var retries = 0;
    var settings = 0;
    await tester.pumpWidget(
      session(
        hasCamera: false,
        hasMicrophone: false,
        onRetryMedia: () => retries++,
        onMediaSettings: () => settings++,
        onManageDocuments: () {},
      ),
    );
    await tester.pump();
    await tester.tap(find.text('Retry media access'));
    await tester.tap(find.text('App settings'));
    expect(retries, 1);
    expect(settings, 1);
    expect(find.byKey(const Key('session-enp-documents')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  group('VID2-T10 — a device with no microphone is told so (`WN-200`)', () {
    testWidgets('the mute control names the device, not a choice', (
      WidgetTester tester,
    ) async {
      // Observed on the simulator: AudioProcessingException(applyFailed), error -4010.
      // A "Unmute" button on a microphone that never published does nothing, for ever.
      bool tapped = false;
      await tester.pumpWidget(
        session(
          hasMicrophone: false,
          onToggle: (SessionControl _) => tapped = true,
        ),
      );
      await tester.pump();

      expect(find.text('No microphone'), findsOneWidget);
      await tester.tap(find.text('No microphone'));
      await tester.pump();
      expect(tapped, isFalse);
    });

    testWidgets(
      'losing both reports failed media without misidentifying the participant',
      (WidgetTester tester) async {
        // Hearing the notary while unable to answer is not a session someone should be
        // left alone in (SF-26).
        await tester.pumpWidget(
          session(hasCamera: false, hasMicrophone: false),
        );
        await tester.pump();
        expect(
          find.textContaining('Camera and microphone did not start'),
          findsOneWidget,
        );
        expect(
          find.textContaining('You can still receive the call'),
          findsOneWidget,
        );
        expect(
          find.textContaining('Audio only'),
          findsNothing,
          reason: 'there is no audio either — that notice would be a lie',
        );
      },
    );
  });

  group('VID2-T09 — a device with no camera still holds a session (`WN-198`)', () {
    testWidgets('the camera control names the device, not a choice', (
      WidgetTester tester,
    ) async {
      // "Camera off" is a choice the user made and can undo. "No camera" is the device.
      // Offering the first for the second is a control that cannot succeed (WN-089).
      bool tapped = false;
      await tester.pumpWidget(
        session(
          hasCamera: false,
          onToggle: (SessionControl _) => tapped = true,
        ),
      );
      await tester.pump();

      expect(find.text('No camera'), findsOneWidget);
      expect(find.text('Camera off'), findsNothing);

      await tester.tap(find.text('No camera'));
      await tester.pump();
      expect(
        tapped,
        isFalse,
        reason: 'retrying a publish that already failed cannot succeed',
      );
    });

    testWidgets('a camera failure explains what others cannot receive', (
      WidgetTester tester,
    ) async {
      // A client mid-notarisation needs to know audio alone is still a valid session.
      await tester.pumpWidget(session(hasCamera: false));
      await tester.pump();
      expect(find.textContaining('Camera did not start'), findsOneWidget);
      expect(
        find.textContaining('Other participants cannot see you'),
        findsOneWidget,
      );
    });

    testWidgets('with a camera, nothing changes', (WidgetTester tester) async {
      bool tapped = false;
      await tester.pumpWidget(
        session(onToggle: (SessionControl _) => tapped = true),
      );
      await tester.pump();

      expect(find.text('No camera'), findsNothing);
      expect(find.textContaining('Audio only'), findsNothing);
      await tester.tap(find.textContaining('Camera'));
      await tester.pump();
      expect(tapped, isTrue);
    });
  });
}
