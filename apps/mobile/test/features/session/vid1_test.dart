import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/evidence.dart';
import '../../support/snapshot_harness.dart';
import 'task5_evidence_contract.dart';

/// VID-1 — FR-VID-01..03, NFR-OFF-05, SEC-10, INT-04.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;
  final DateTime scheduled = DateTime.utc(2026, 8, 26, 6);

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

  SessionReadiness readyToJoin({
    List<CheckResult>? results,
    bool selfView = true,
    bool audio = true,
  }) => SessionReadiness(
    results:
        results ??
        const <CheckResult>[
          CheckResult.passed(ReadinessCheck.camera),
          CheckResult.passed(ReadinessCheck.microphone),
          CheckResult.passed(ReadinessCheck.connection),
          CheckResult.passed(ReadinessCheck.battery),
        ],
    hasConfirmedSelfView: selfView,
    hasConfirmedAudio: audio,
  );

  Widget lobby({
    SessionReadiness? readiness,
    bool isAvailable = true,
    VoidCallback? onJoin,
    VoidCallback? onSettings,
    VoidCallback? onAudioOnly,
    VoidCallback? onSelfView,
    VoidCallback? onAudio,
    VoidCallback? onVerify,
    bool isVerifying = false,
    LobbyGate? gate,
    String? gateDetail,
    bool isEntering = false,
    bool entryAllowed = true,
    String? entryMessage,
    String? primaryActionLabel,
    double textScale = 1,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: MediaQuery(
      data: MediaQueryData(
        size: const Size(390, 844),
        textScaler: TextScaler.linear(textScale),
      ),
      child: AnalyticsScope(
        service: analytics,
        child: Scaffold(
          body: SessionLobbyScreen(
            readiness: readiness ?? readyToJoin(),
            scheduledAt: scheduled,
            isAvailable: isAvailable,
            onJoin: onJoin ?? () {},
            onReschedule: () {},
            onRecheck: () {},
            onConfirmSelfView: onSelfView ?? () {},
            onConfirmAudio: onAudio ?? () {},
            onBack: () {},
            onOpenSettings: onSettings,
            onJoinAudioOnly: onAudioOnly,
            onGetHelp: () {},
            onVerifyIdentity: onVerify,
            isVerifying: isVerifying,
            gate: gate,
            gateDetail: gateDetail,
            isEntering: isEntering,
            entryAllowed: entryAllowed,
            entryMessage: entryMessage,
            primaryActionLabel: primaryActionLabel,
          ),
        ),
      ),
    ),
  );

  /// `WN-245` — the join control renders in every state it can be in.
  ///
  /// **Reported from a device: tapping Join put a red screen in front of the user.**
  /// `canJoin` is `… && !isEntering`, so pressing Join nulled the handler, while the
  /// reason was suppressed by its own `|| isEntering` — and SF-08's assertion fires on
  /// exactly that pair. The session opened behind the error.
  ///
  /// **The same shape of test as `WN184-T01` on the quote screen, and for the same
  /// reason.** That one exists because a handler and a reason computed by two expressions
  /// disagreed twice; this screen had no such matrix, so a state nobody pumped was a state
  /// nobody could see was broken. These pump each state rather than reading the source,
  /// because the failure is an assertion at build time.
  group('WN245-T01 — the join control renders in every state', () {
    final Map<String, Widget Function()> states = <String, Widget Function()>{
      'ready to join': () => lobby(),
      'checks outstanding': () =>
          lobby(readiness: readyToJoin(selfView: false)),
      'entering the session': () => lobby(isEntering: true),
      'entering with a poor connection': () => lobby(
        readiness: readyToJoin(
          results: const <CheckResult>[
            CheckResult.passed(ReadinessCheck.camera),
            CheckResult.passed(ReadinessCheck.microphone),
            CheckResult(
              check: ReadinessCheck.connection,
              state: CheckState.failed,
              failure: CheckFailure.connectionWeak,
            ),
            CheckResult.passed(ReadinessCheck.battery),
          ],
        ),
        isEntering: true,
        onAudioOnly: () {},
      ),
      'entry refused with a message': () => lobby(
        entryAllowed: false,
        entryMessage: 'Outside the booked window.',
      ),
      'entry refused with no message': () => lobby(entryAllowed: false),
      'the host must start it': () =>
          lobby(primaryActionLabel: 'Start session'),
      'a closed gate': () => lobby(gate: LobbyGate.notYours),
    };

    states.forEach((String name, Widget Function() build) {
      testWidgets(name, (WidgetTester tester) async {
        await tester.pumpWidget(build());
        await tester.pump();
        expect(
          tester.takeException(),
          isNull,
          reason:
              '$name — a disabled control with no reason trips SF-08 and puts a red screen '
              'in front of the user',
        );
      });
    });

    testWidgets('entering shows progress rather than a dead button', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(lobby(isEntering: true));
      await tester.pump();

      final QButton join = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.vidLobbyEntering),
      );
      expect(join.isLoading, isTrue);
      expect(join.loadingLabel, l10n.vidLobbyEntering);
      expect(
        join.disabledReason,
        isNull,
        reason: 'a control that is working is not a control that is refused',
      );
      expect(find.byType(CircularProgressIndicator), findsWidgets);
    });

    testWidgets('a refused entry still says why', (WidgetTester tester) async {
      await tester.pumpWidget(
        lobby(entryAllowed: false, entryMessage: 'Outside the booked window.'),
      );
      await tester.pump();

      final QButton join = tester.widget<QButton>(
        find.widgetWithText(QButton, 'Join session'),
      );
      expect(join.onPressed, isNull);
      expect(join.disabledReason, 'Outside the booked window.');
    });
    // MQA-10, iOS 11/3: location failed with both confirmations ticked, and the button
    // still asked to "Confirm you can be seen and heard". The screen had stopped using
    // `joinBlockedReasonOf` (lost in `ef69b834b`), which names the failing check.
    testWidgets('a failed check is named under a refused Join', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        lobby(
          readiness: readyToJoin(
            results: const <CheckResult>[
              CheckResult.passed(ReadinessCheck.camera),
              CheckResult.passed(ReadinessCheck.microphone),
              CheckResult.passed(ReadinessCheck.connection),
              CheckResult(
                check: ReadinessCheck.location,
                state: CheckState.failed,
                failure: CheckFailure.outsideJurisdiction,
              ),
            ],
          ),
        ),
      );
      await tester.pump();

      final QButton join = tester.widget<QButton>(
        find.widgetWithText(QButton, 'Join session'),
      );
      expect(join.onPressed, isNull);
      expect(
        join.disabledReason,
        l10n.vidReadinessBlockedBy(ReadinessCheck.location.labelOf(l10n)),
      );
    });
  });

  group('VID1-T01 — four checks, each with a one-line fix (AC 1, FR-VID-01)', () {
    testWidgets('all four are named and report in words', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(lobby());
      await tester.pump();

      for (final String name in <String>[
        'Camera',
        'Microphone',
        'Connection',
        'Battery',
      ]) {
        expect(find.text(name), findsOneWidget, reason: name);
      }
      expect(
        find.text('Ready'),
        findsNWidgets(3),
        reason: 'the state is in words, never a green dot alone (SF-07)',
      );
      expect(find.text('Connected'), findsOneWidget);
    });

    test('every failure reason produces a specific, actionable line', () async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      const Map<CheckFailure, ReadinessCheck> cases =
          <CheckFailure, ReadinessCheck>{
            CheckFailure.permissionDenied: ReadinessCheck.camera,
            CheckFailure.deviceUnavailable: ReadinessCheck.microphone,
            CheckFailure.connectionWeak: ReadinessCheck.connection,
            CheckFailure.offline: ReadinessCheck.connection,
            CheckFailure.batteryLow: ReadinessCheck.battery,
          };

      final Set<String> fixes = <String>{};
      for (final MapEntry<CheckFailure, ReadinessCheck> entry
          in cases.entries) {
        final CheckResult result = CheckResult(
          check: entry.value,
          state: CheckState.failed,
          failure: entry.key,
        );
        final String? fix = result.fixOf(l10n);
        expect(fix, isNotNull, reason: entry.key.name);
        fixes.add(fix!);
        // "Check your camera" helps nobody; a fix names something a person can do.
        expect(
          fix.split(' ').length,
          greaterThan(4),
          reason: '${entry.key.name}: a fix must say what to do',
        );
      }
      expect(
        fixes,
        hasLength(cases.length),
        reason:
            'a shared message for two different causes sends someone to fix the '
            'wrong thing',
      );
    });

    test('a failed check cannot be constructed without its reason', () {
      expect(
        () =>
            CheckResult(check: ReadinessCheck.camera, state: CheckState.failed),
        throwsA(isA<AssertionError>()),
        reason:
            'FR-VID-01: the reason is what makes the one-line fix specific enough to act on',
      );
    });

    testWidgets('a failed check shows its fix on screen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        lobby(
          readiness: readyToJoin(
            results: const <CheckResult>[
              CheckResult(
                check: ReadinessCheck.camera,
                state: CheckState.failed,
                failure: CheckFailure.deviceUnavailable,
              ),
            ],
          ),
        ),
      );
      await tester.pump();

      expect(
        find.textContaining(
          'Close any other app that might be using your camera',
        ),
        findsOneWidget,
      );
      expect(find.text('Needs attention'), findsOneWidget);
    });
  });

  group('VID1-T02 — an unrunnable check never passes and never blocks', () {
    test('unknown is its own state', () {
      const CheckResult unknown = CheckResult.unknown(ReadinessCheck.camera);
      expect(unknown.state, CheckState.unknown);
      expect(unknown.state, isNot(CheckState.passed));
    });

    test('unknown does not block joining', () {
      final SessionReadiness readiness = SessionReadiness(
        results: const <CheckResult>[
          CheckResult.unknown(ReadinessCheck.camera),
          CheckResult.unknown(ReadinessCheck.microphone),
          CheckResult.unknown(ReadinessCheck.connection),
          CheckResult.unknown(ReadinessCheck.battery),
        ],
        hasConfirmedSelfView: true,
        hasConfirmedAudio: true,
      );
      expect(
        readiness.hasBlockingFailure,
        isFalse,
        reason:
            'blocking on a probe that could not run strands a user whose equipment is '
            'perfectly fine',
      );
      expect(readiness.canJoin, isTrue);
    });

    test('the shipped probes report unknown, never a pass', () async {
      const MediaDeviceProbe media = UnavailableMediaDeviceProbe();
      expect((await media.camera()).state, CheckState.unknown);
      expect(
        (await media.microphone()).state,
        CheckState.unknown,
        reason:
            'reporting "Ready" for a camera we never asked about is the failure this '
            'whole screen exists to prevent — the user finds out in front of the notary',
      );
      expect(await media.openSettings(), isFalse);

      const BatteryProbe battery = UnavailableBatteryProbe();
      expect((await battery.level()).state, CheckState.unknown);
    });

    test('checks current connectivity and detects loss and recovery', () async {
      final _Probe probe = _Probe();
      final ConnectivityMonitor monitor = ConnectivityMonitor(probe: probe);
      addTearDown(monitor.dispose);

      expect(
        (await ConnectionCheck(monitor).measure()).state,
        CheckState.passed,
      );

      probe.reachable = false;
      final CheckResult offline = await ConnectionCheck(monitor).measure();
      expect(offline.state, CheckState.failed);
      expect(offline.failure, CheckFailure.offline);
      probe.reachable = true;
      expect(
        (await ConnectionCheck(monitor).measure()).state,
        CheckState.passed,
      );
    });
  });

  group('VID1-T03 — seen and heard, before joining (AC 2, AC 3)', () {
    testWidgets('the join action is unavailable until both are confirmed', (
      WidgetTester tester,
    ) async {
      int joins = 0;
      await tester.pumpWidget(
        lobby(
          readiness: readyToJoin(selfView: false, audio: false),
          onJoin: () => joins++,
        ),
      );
      await tester.pump();

      expect(find.text('Can you see yourself?'), findsOneWidget);
      expect(find.text('Say something — can we hear you?'), findsOneWidget);
      expect(
        find.text('Confirm you can be seen and heard before joining.'),
        findsWidgets,
        reason: 'SF-08 — a disabled control says why',
      );

      await tester.tap(find.text('Join session'), warnIfMissed: false);
      await tester.pumpAndSettle();
      expect(joins, 0);
    });

    test('one confirmation is not enough', () {
      expect(readyToJoin(selfView: true, audio: false).canJoin, isFalse);
      expect(readyToJoin(selfView: false, audio: true).canJoin, isFalse);
      expect(
        readyToJoin().canJoin,
        isTrue,
        reason:
            'the first anyone learns of a dead microphone must not be the notary asking '
            'why they are silent',
      );
    });

    test(
      'confirmation is the user\'s, never inferred from a passing check',
      () {
        final SessionReadiness allPassed = SessionReadiness(
          results: const <CheckResult>[
            CheckResult.passed(ReadinessCheck.camera),
            CheckResult.passed(ReadinessCheck.microphone),
          ],
        );
        expect(
          allPassed.canJoin,
          isFalse,
          reason: 'a preview nobody looked at is not a confirmation',
        );
      },
    );

    testWidgets('joining is one large action, and it fires once confirmed', (
      WidgetTester tester,
    ) async {
      int joins = 0;
      await tester.pumpWidget(lobby(onJoin: () => joins++));
      await tester.pump();

      expect(find.text('Join session'), findsOneWidget);
      await tester.tap(find.text('Join session'));
      await tester.pumpAndSettle();
      expect(joins, 1);
    });

    testWidgets('a confirmation can be given', (WidgetTester tester) async {
      int confirmed = 0;
      await tester.pumpWidget(
        lobby(
          readiness: readyToJoin(selfView: false),
          onSelfView: () => confirmed++,
        ),
      );
      await tester.pump();

      await tester.ensureVisible(find.text('Yes, I can see myself'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Yes, I can see myself'));
      await tester.pumpAndSettle();
      expect(confirmed, 1);
    });
  });

  group('VID1-T04 — a weak connection warns and offers audio-only (AC 4)', () {
    testWidgets('the warning and the fallback appear together', (
      WidgetTester tester,
    ) async {
      int audioOnly = 0;
      await tester.pumpWidget(
        lobby(
          readiness: readyToJoin(
            results: const <CheckResult>[
              CheckResult(
                check: ReadinessCheck.connection,
                state: CheckState.failed,
                failure: CheckFailure.connectionWeak,
              ),
            ],
          ),
          onAudioOnly: () => audioOnly++,
        ),
      );
      await tester.pump();

      expect(find.text('Your connection looks weak'), findsOneWidget);
      expect(
        find.textContaining('the session still counts'),
        findsOneWidget,
        reason:
            'a user offered audio-only will refuse it unless told the session is still '
            'valid',
      );

      await tester.ensureVisible(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      expect(audioOnly, 1);
    });

    testWidgets(
      'no fallback is offered where the provider does not support it',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          lobby(
            readiness: readyToJoin(
              results: const <CheckResult>[
                CheckResult(
                  check: ReadinessCheck.connection,
                  state: CheckState.failed,
                  failure: CheckFailure.connectionWeak,
                ),
              ],
            ),
          ),
        );
        await tester.pump();
        expect(
          find.text('Join with audio only'),
          findsNothing,
          reason: 'the criterion says "where the provider supports it"',
        );
      },
    );

    test('a weak connection warns but does not block; offline does block', () {
      expect(
        readyToJoin(
          results: const <CheckResult>[
            CheckResult(
              check: ReadinessCheck.connection,
              state: CheckState.failed,
              failure: CheckFailure.connectionWeak,
            ),
          ],
        ).hasBlockingFailure,
        isFalse,
      );
      expect(
        readyToJoin(
          results: const <CheckResult>[
            CheckResult(
              check: ReadinessCheck.connection,
              state: CheckState.failed,
              failure: CheckFailure.offline,
            ),
          ],
        ).hasBlockingFailure,
        isTrue,
      );
      expect(
        readyToJoin(
          results: const <CheckResult>[
            CheckResult(
              check: ReadinessCheck.battery,
              state: CheckState.failed,
              failure: CheckFailure.batteryLow,
            ),
          ],
        ).hasBlockingFailure,
        isFalse,
        reason:
            'someone with 15% battery who needs a document notarised today should be '
            'told, not stopped',
      );
    });
  });

  group(
    'VID1-T05 — a denied permission recovers through Settings (AC 5, SEC-10)',
    () {
      testWidgets(
        'the settings route is offered, and only where it is the cause',
        (WidgetTester tester) async {
          int opened = 0;
          await tester.pumpWidget(
            lobby(
              readiness: readyToJoin(
                results: const <CheckResult>[
                  CheckResult(
                    check: ReadinessCheck.camera,
                    state: CheckState.failed,
                    failure: CheckFailure.permissionDenied,
                  ),
                ],
              ),
              onSettings: () => opened++,
            ),
          );
          await tester.pump();

          expect(
            find.textContaining(
              'Turn on camera access for NotarioPH in Settings',
            ),
            findsOneWidget,
          );
          await tester.ensureVisible(find.text('Open Settings'));
          await tester.pumpAndSettle();
          await tester.tap(find.text('Open Settings'));
          await tester.pumpAndSettle();
          expect(opened, 1);
        },
      );

      testWidgets('no settings route for a cause Settings cannot fix', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(
          lobby(
            readiness: readyToJoin(
              results: const <CheckResult>[
                CheckResult(
                  check: ReadinessCheck.camera,
                  state: CheckState.failed,
                  failure: CheckFailure.deviceUnavailable,
                ),
              ],
            ),
            onSettings: () {},
          ),
        );
        await tester.pump();
        expect(
          find.text('Open Settings'),
          findsNothing,
          reason:
              'sending someone to Settings for another app holding the camera wastes the '
              'one instruction they were given',
        );
      });
    },
  );

  group('VID1-T06 — the join handshake, and INT-04 (technical note)', () {
    test('the ticket is transcribed from the real contract', () {
      final JoinTicket? ticket = JoinTicket.fromJson(<String, Object?>{
        'token': 'jwt-value',
        'livekitUrl': 'wss://livekit.example.com',
        'livekitRoomName': 'qlegal-apt-11111111-2222-3333-4444-555555555555',
        'sessionRoomId': '11111111-2222-3333-4444-555555555555',
        'displayName': 'Maria Santos',
      });
      expect(
        ticket!.roomName,
        'qlegal-apt-11111111-2222-3333-4444-555555555555',
      );
      // **Two different ids, and reading only one broke four features** (`WN-206`).
      // LiveKit's room is prefixed; every server route wants the bare uuid, and the
      // gateway says so in its own error text.
      expect(ticket.sessionRoomId, '11111111-2222-3333-4444-555555555555');
      expect(ticket.sessionRoomId, isNot(ticket.roomName));
      expect(ticket.displayName, 'Maria Santos');
      expect(
        JoinTicket.fromJson(<String, Object?>{'token': 'x'}),
        isNull,
        reason: 'a ticket without a room cannot join anything',
      );
      expect(
        JoinTicket.fromJson(<String, Object?>{
          'token': 'jwt-value',
          'livekitUrl': 'wss://livekit.example.com',
          'livekitRoomName': 'room-1',
          'displayName': 'Maria Santos',
        }),
        isNull,
        reason:
            'a ticket with no session id cannot reach any server route, and pretending '
            'otherwise is what produced four silent failures',
      );
    });

    test('the token never reaches a log line', () {
      const JoinTicket ticket = JoinTicket(
        token: 'super-secret-jwt',
        livekitUrl: 'wss://x',
        roomName: 'room-1',
        sessionRoomId: 'sr-1',
        displayName: 'Maria',
      );
      expect(
        ticket.toString(),
        isNot(contains('super-secret-jwt')),
        reason:
            'whoever holds it can join a notarial session; a log line is not where it '
            'belongs (SEC-03)',
      );
    });

    test('the shipped join client refuses', () {
      const SessionJoinClient client = UnavailableSessionJoinClient();
      expect(client.issueJoinToken('appt-1'), throwsA(anything));
    });

    testWidgets('a join that did not go through says so and offers a human', (
      WidgetTester tester,
    ) async {
      // Was "we can't start video sessions yet", written while INT-04 was unwired. It is
      // wired now, so this branch means the join failed rather than that the feature is
      // missing (`WN-193`).
      await tester.pumpWidget(lobby(isAvailable: false));
      await tester.pump();

      expect(find.text("We couldn't start your session"), findsOneWidget);
      expect(find.text('Join session'), findsNothing);
      expect(find.text('Reschedule'), findsOneWidget);
    });
  });

  group('VID1-T07 — the funnel, and every scale', () {
    testWidgets('390x844 lobby keeps readiness above its pinned actions', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(lobby());
      await tester.pump();

      final Finder root = find.byKey(const Key('lobby-root'));
      final Finder summary = find.byKey(const Key('lobby-session-summary'));
      final Finder microphone = find.byKey(const Key('lobby-microphone-check'));
      final Finder actions = find.byKey(const Key('lobby-actions'));

      expect(tester.getSize(root), const Size(390, 844));
      expect(tester.getTopLeft(summary).dx, AppLayout.pageGutter);
      expect(
        tester.getRect(microphone).bottom,
        lessThanOrEqualTo(tester.getRect(actions).top),
      );
      expect(actions.hitTestable(), findsOneWidget);
    });

    testWidgets(
      'the final readiness row scrolls fully above actions at every scale',
      (WidgetTester tester) async {
        await tester.binding.setSurfaceSize(const Size(390, 844));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        for (final double scale in <double>[1, 1.5, 2, 3.1]) {
          await tester.pumpWidget(const SizedBox.shrink());
          await tester.pump();
          await tester.pumpWidget(lobby(textScale: scale));
          await tester.pump();

          final Finder lastReadiness = find.byKey(
            const Key('lobby-last-readiness-check'),
          );
          final Finder actions = find.byKey(const Key('lobby-actions'));
          await tester.ensureVisible(lastReadiness);
          await tester.pumpAndSettle();
          final double overlap =
              tester.getRect(lastReadiness).bottom -
              tester.getRect(actions).top;
          if (overlap > 0) {
            final ScrollableState scrollable = tester.state<ScrollableState>(
              find.descendant(
                of: find.byKey(const Key('q-form-content-scroll')),
                matching: find.byType(Scrollable),
              ),
            );
            scrollable.position.jumpTo(
              (scrollable.position.pixels + overlap + AppSpacing.sm).clamp(
                0,
                scrollable.position.maxScrollExtent,
              ),
            );
            await tester.pump();
          }

          expect(
            lastReadiness.hitTestable(),
            findsOneWidget,
            reason: '$scale×',
          );
          expect(
            tester.getRect(lastReadiness).bottom,
            lessThanOrEqualTo(tester.getRect(actions).top),
            reason: '$scale×',
          );
        }
      },
    );

    testWidgets('captures the final readiness row above the footer', (
      WidgetTester tester,
    ) async {
      const Key captureKey = Key('lobby-last-readiness-evidence');
      final String? fontFamily = await ensureEvidenceFonts(tester);
      await pumpComponent(
        tester,
        RepaintBoundary(
          key: captureKey,
          child: ColoredBox(
            color: AppTheme.light().colorScheme.surface,
            child: SessionLobbyScreen(
              readiness: readyToJoin(),
              scheduledAt: scheduled,
              onJoin: () {},
              onReschedule: () {},
              onRecheck: () {},
              onConfirmSelfView: () {},
              onConfirmAudio: () {},
              onBack: () {},
            ),
          ),
        ),
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        theme: AppTheme.light(fontFamily: fontFamily),
      );

      final Finder lastReadiness = find.byKey(
        const Key('lobby-last-readiness-check'),
      );
      final Finder actions = find.byKey(const Key('lobby-actions'));
      await tester.ensureVisible(lastReadiness);
      await tester.pumpAndSettle();
      final double overlap =
          tester.getRect(lastReadiness).bottom - tester.getRect(actions).top;
      if (overlap > 0) {
        final ScrollableState scrollable = tester.state<ScrollableState>(
          find.descendant(
            of: find.byKey(const Key('q-form-content-scroll')),
            matching: find.byType(Scrollable),
          ),
        );
        scrollable.position.jumpTo(
          (scrollable.position.pixels + overlap + AppSpacing.sm).clamp(
            0,
            scrollable.position.maxScrollExtent,
          ),
        );
        await tester.pump();
      }
      expect(
        tester.getRect(lastReadiness).bottom,
        lessThanOrEqualTo(tester.getRect(actions).top),
      );
      await captureEvidence(
        tester,
        captureKey,
        'vid-1/lobby-last-readiness@100-scrolled',
      );
      await expectTask5EvidenceFrames(tester, const <String>[
        'vid-1/lobby-last-readiness@100-scrolled',
      ]);
    });

    testWidgets('the lobby reports itself', (WidgetTester tester) async {
      await tester.pumpWidget(lobby());
      await tester.pump();
      expect(
        sink.payloads.firstWhere(
          (Map<String, Object> p) => p['event'] == 'step_viewed',
        ),
        containsPair('step', 'lobby'),
      );
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'vid-1/lobby',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => SessionLobbyScreen(
          readiness: readyToJoin(),
          scheduledAt: scheduled,
          onJoin: () {},
          onReschedule: () {},
          onRecheck: () {},
          onConfirmSelfView: () {},
          onConfirmAudio: () {},
          onBack: () {},
        ),
      );
      await expectTask5EvidenceFrames(tester, task5ScaleFrames('vid-1/lobby'));
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'vid-1/lobby-pseudo',
        chrome: PumpChrome.page,
        surfaceSize: task5SurfaceSize,
        builder: (BuildContext context) => SessionLobbyScreen(
          readiness: readyToJoin(selfView: false, audio: false),
          scheduledAt: scheduled,
          onJoin: () {},
          onReschedule: () {},
          onRecheck: () {},
          onConfirmSelfView: () {},
          onConfirmAudio: () {},
          onBack: () {},
        ),
      );
      await expectTask5EvidenceFrames(
        tester,
        task5ScaleFrames('vid-1/lobby-pseudo-pseudo'),
      );
    });

    testWidgets(
      'checking, failed, and unavailable states keep the exact frame',
      (WidgetTester tester) async {
        final Map<String, ({SessionReadiness readiness, bool available})>
        states = <String, ({SessionReadiness readiness, bool available})>{
          'checking': (
            readiness: SessionReadiness(
              results: const <CheckResult>[
                CheckResult.checking(ReadinessCheck.camera),
                CheckResult.checking(ReadinessCheck.microphone),
                CheckResult.checking(ReadinessCheck.connection),
                CheckResult.checking(ReadinessCheck.battery),
              ],
              hasConfirmedSelfView: true,
              hasConfirmedAudio: true,
            ),
            available: true,
          ),
          'failed': (
            readiness: readyToJoin(
              results: const <CheckResult>[
                CheckResult(
                  check: ReadinessCheck.microphone,
                  state: CheckState.failed,
                  failure: CheckFailure.permissionDenied,
                ),
              ],
            ),
            available: true,
          ),
          'unavailable': (readiness: readyToJoin(), available: false),
        };

        for (final MapEntry<
              String,
              ({SessionReadiness readiness, bool available})
            >
            entry
            in states.entries) {
          await tester.pumpWidget(const SizedBox.shrink());
          await tester.pump();
          await SnapshotHarness.verify(
            tester,
            name: 'vid-1/lobby-${entry.key}',
            chrome: PumpChrome.page,
            surfaceSize: const Size(390, 844),
            builder: (BuildContext context) => SessionLobbyScreen(
              readiness: entry.value.readiness,
              scheduledAt: scheduled,
              isAvailable: entry.value.available,
              onJoin: () {},
              onReschedule: () {},
              onRecheck: () {},
              onConfirmSelfView: () {},
              onConfirmAudio: () {},
              onBack: () {},
              onOpenSettings: () {},
              onGetHelp: () {},
            ),
          );
          await expectTask5EvidenceFrames(
            tester,
            task5ScaleFrames('vid-1/lobby-${entry.key}'),
          );
        }
      },
    );
  });

  group('VID1-T12 — the identity check the server has always required (`WN-191`)', () {
    CheckResult liveness(CheckFailure? failure) => failure == null
        ? const CheckResult.passed(ReadinessCheck.liveness)
        : CheckResult(
            check: ReadinessCheck.liveness,
            state: CheckState.failed,
            failure: failure,
          );

    SessionReadiness withLiveness(CheckFailure? failure) => SessionReadiness(
      results: <CheckResult>[
        const CheckResult.passed(ReadinessCheck.camera),
        const CheckResult.passed(ReadinessCheck.microphone),
        const CheckResult.passed(ReadinessCheck.connection),
        const CheckResult.passed(ReadinessCheck.battery),
        liveness(failure),
      ],
      hasConfirmedSelfView: true,
      hasConfirmedAudio: true,
    );

    testWidgets('an unmet check names itself and offers the way out', (
      WidgetTester tester,
    ) async {
      // The server refuses every join without a liveness pass for this appointment, and
      // the lobby never asked. The row must both say so and do something about it —
      // stating a blocker with no action is the wall this replaces.
      bool asked = false;
      await tester.pumpWidget(
        lobby(
          readiness: withLiveness(CheckFailure.livenessRequired),
          onVerify: () => asked = true,
        ),
      );
      await tester.pump();

      expect(find.text('Identity check'), findsOneWidget);
      // The lobby is a long scroll; the row sits below the fold on a small screen.
      await tester.ensureVisible(find.text('Verify my identity'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Verify my identity'));
      await tester.pump();
      expect(asked, isTrue);
    });

    test('join is blocked while it is unmet (WN-089)', () {
      // Drawing a Join the server will refuse is drawing a control that cannot succeed.
      expect(withLiveness(CheckFailure.livenessRequired).canJoin, isFalse);
      expect(withLiveness(CheckFailure.livenessRefused).canJoin, isFalse);
      expect(withLiveness(null).canJoin, isTrue);
    });

    testWidgets('a refusal is a different sentence from "not done yet"', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        lobby(
          readiness: withLiveness(CheckFailure.livenessRefused),
          onVerify: () {},
        ),
      );
      await tester.pump();

      // Telling someone who has already tried to try is how a screen loses their trust.
      expect(find.textContaining("didn't pass"), findsOneWidget);
      // Still offered: a lighting problem is not a permanent verdict on the person.
      expect(find.text('Verify my identity'), findsOneWidget);
    });

    testWidgets('the control says it is working', (WidgetTester tester) async {
      await tester.pumpWidget(
        lobby(
          readiness: withLiveness(CheckFailure.livenessRequired),
          onVerify: () {},
          isVerifying: true,
        ),
      );
      await tester.pump();
      expect(find.text('Opening…'), findsOneWidget);
      expect(find.text('Verify my identity'), findsNothing);
    });

    testWidgets("the server's own reason beats the general copy", (
      WidgetTester tester,
    ) async {
      // `identity_required` arrives with a detail naming exactly what is missing, and it
      // was being thrown away in favour of "Something about this session…".
      await tester.pumpWidget(
        lobby(
          isAvailable: false,
          gate: LobbyGate.identityRequired,
          gateDetail: 'Complete the session liveness check in the lobby.',
        ),
      );
      await tester.pump();

      expect(
        find.text('Complete the session liveness check in the lobby.'),
        findsOneWidget,
      );
      expect(find.textContaining('Something about this session'), findsNothing);
    });

    testWidgets('a gate with no detail keeps the general copy', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        lobby(isAvailable: false, gate: LobbyGate.wrongStatus),
      );
      await tester.pump();
      expect(
        find.textContaining('Something about this session'),
        findsOneWidget,
      );
    });

    test('a decision reads the detail the server sent', () {
      final LobbyDecision refused = LobbyDecision.fromJson(<String, Object?>{
        'kind': 'identity_required',
        'detail': 'Complete the session liveness check in the lobby.',
      });
      expect(refused.gate, LobbyGate.identityRequired);
      expect(
        refused.detail,
        'Complete the session liveness check in the lobby.',
      );

      // Blank is not a sentence; the general copy is better than an empty panel.
      expect(
        LobbyDecision.fromJson(<String, Object?>{
          'kind': 'wrong_status',
          'detail': '   ',
        }).detail,
        isNull,
      );
    });
  });
}

class _Probe implements ConnectivityProbe {
  bool reachable = true;

  @override
  Future<bool> isReachable() async => reachable;

  /// These doubles stand in for a device-level probe, which cannot see service health —
  /// so they answer with the two states such a probe can genuinely distinguish (WIR-2).
  @override
  Future<Reachability> probe() async =>
      await isReachable() ? Reachability.reachable : Reachability.deviceOffline;
}
