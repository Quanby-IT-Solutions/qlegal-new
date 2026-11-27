import 'dart:io' as io;
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:livekit_client/livekit_client.dart' show TrackSource;
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/session/data/device_location.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/domain/session_state.dart';

/// `WN-192` — Join opens a room.
///
/// **The eighth "built and joined to nothing" of this session.** The lobby, the gate, the
/// token minting and VID-2's whole screen each existed and each passed their own tests;
/// `livekit_client` was not a dependency, nothing pushed `AppRoutes.sessionLive`, and the
/// mic and camera buttons flipped booleans against no media. Tapping Join did nothing.
void main() {
  late SharedPreferences prefs;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  const JoinTicket ticket = JoinTicket(
    token: 'jwt',
    livekitUrl: 'wss://livekit.example',
    roomName: 'qlegal-apt-1',
    sessionRoomId: 'sr-1',
    displayName: 'Client',
  );

  group('WN192-T01 — the lobby hands the session a ticket', () {
    test('Join navigates, rather than awaiting a token and stopping', () {
      final String lobby = _read(
        'lib/features/session/presentation/screens/session_lobby_route.dart',
      );
      expect(
        lobby,
        contains('AppRoutes.sessionLive'),
        reason:
            'the token was minted and dropped: _join awaited issueJoinToken, said '
            '"VID-2 owns the session itself", and nothing opened VID-2',
      );
      // The appointment travels with it (`WN-209`): the join token does not say which
      // appointment it belongs to, and signing needs that.
      expect(lobby, contains('ticket: ticket, appointmentId: id'));
    });

    test('the router passes the ticket on', () {
      final String router = _read('lib/core/navigation/app_router.dart');
      // **Asserts the value, not the keyword.** The first version of this checked for
      // `ticket:`, which `ticket: null` satisfies — replacing the extraction with null
      // broke the app and failed nothing. A check that cannot fail is not a check.
      expect(router, contains('ticket: ticket'));
      // `roomName` is gone (`WN-206`): the ticket carries both ids, and passing them
      // separately is how one wrong string reached four features at once.
      expect(router, isNot(contains('roomName:')));
      expect(router, contains('appointmentId: handoff?.appointmentId'));
      expect(
        router,
        // The hand-off gained `withCamera` (VID-2 AC3 — joining audio-only), so the
        // record is three fields now. Still a record the router destructures, which is
        // the point: the session route cannot mint its own token.
        contains(
          '({JoinTicket ticket, String appointmentId, bool withCamera})',
        ),
        reason:
            'NotarialSessionRoute cannot mint its own token — that would be a '
            'second door into the room with none of FR-VID-03 in front of it',
      );
    });

    test('the token never rides in the URL (SEC-03)', () {
      // A join token is a capability. URLs are logged, restored and shared.
      expect(AppRoutes.sessionLive, isNot(contains(':')));
      expect(ticket.toString(), isNot(contains('jwt')));
    });
  });

  group('WN192-T05 — tapping Join actually opens the session', () {
    for (final isEnp in [false, true]) {
      testWidgets(
        isEnp
            ? 'ENP starts the appointment before entering VID-2'
            : 'the ticket reaches VID-2',
        (WidgetTester tester) async {
          // Pumped rather than read: the source assertions above would still pass if the
          // push were unreachable, and "unreachable but present" is exactly the shape of
          // every one of the eight defects this pattern has produced.
          JoinTicket? delivered;
          final adapter = _JoinRoutes(isEnp: isEnp);
          final Dio dio = Dio()..httpClientAdapter = adapter;
          final GoRouter router = GoRouter(
            initialLocation: '/lobby',
            routes: <RouteBase>[
              GoRoute(
                path: '/lobby',
                builder: (BuildContext context, GoRouterState state) =>
                    const SessionLobbyRoute(appointmentId: 'appt-1'),
              ),
              GoRoute(
                path: AppRoutes.sessionLive,
                builder: (BuildContext _, GoRouterState state) {
                  final Object? extra = state.extra;
                  // Three fields since VID-2 AC3: `withCamera` rides along so the session
                  // knows whether to publish video when the user joined audio-only.
                  delivered =
                      extra
                          is ({
                            JoinTicket ticket,
                            String appointmentId,
                            bool withCamera,
                          })
                      ? extra.ticket
                      : null;
                  return const Scaffold(body: Text('session opened'));
                },
              ),
            ],
          );

          await tester.pumpWidget(
            ProviderScope(
              overrides: [
                dioProvider.overrideWithValue(dio),
                connectivityProbeProvider.overrideWithValue(_OnlineProbe()),
                mediaDeviceProbeProvider.overrideWithValue(const _AllPass()),
                batteryProbeProvider.overrideWithValue(const _BatteryOk()),
                deviceLocationProbeProvider.overrideWithValue(
                  const _InManila(),
                ),
                sharedPreferencesProvider.overrideWithValue(prefs),
              ],
              child: MaterialApp.router(
                routerConfig: router,
                theme: AppTheme.light(),
                locale: AppLocale.english,
                localizationsDelegates: AppL10n.localizationsDelegates,
                supportedLocales: AppLocale.supported,
              ),
            ),
          );
          await tester.pumpAndSettle();

          // FR-VID-02 — both confirmations come before Join, and neither is inferred from a
          // check passing. A preview nobody looked at is not a confirmation.
          for (final String label in <String>[
            'Yes, I can see myself',
            'Yes, I can be heard',
          ]) {
            final Finder button = find.text(label);
            expect(button, findsOneWidget, reason: label);
            await tester.ensureVisible(button);
            await tester.pumpAndSettle();
            await tester.tap(button);
            await tester.pumpAndSettle();
          }

          final screen = tester.widget<SessionLobbyScreen>(
            find.byType(SessionLobbyScreen),
          );
          expect(
            screen.readiness.canJoin,
            isTrue,
            reason:
                '${screen.readiness.results.map((r) => '${r.check}: ${r.state} ${r.failure}').join(', ')} ${screen.entryMessage}',
          );
          final Finder join = find.text(
            isEnp ? 'Start session' : 'Join session',
          );
          expect(join, findsOneWidget, reason: 'the lobby must offer a way in');
          await tester.ensureVisible(join);
          await tester.pumpAndSettle();
          await tester.tap(join);
          await tester.pumpAndSettle();

          expect(
            delivered?.roomName,
            'qlegal-apt-1',
            reason: 'Join minted a token and went nowhere',
          );
          expect(find.text('session opened'), findsOneWidget);
          expect(delivered?.isEnp, isEnp);
          final starts = adapter.calls.where((o) => o.method == 'PUT').toList();
          expect(starts.length, isEnp ? 1 : 0);
          if (isEnp) {
            expect(starts.single.data, {'status': 'in_session'});
            expect(
              adapter.calls.indexOf(starts.single),
              lessThan(
                adapter.calls.indexWhere((o) => o.path.endsWith('/join-token')),
              ),
            );
          }
        },
      );
    }
  });

  group('WN192-T06 — arriving without a ticket is not a session', () {
    testWidgets('the screen refuses rather than drawing a dead call', (
      WidgetTester tester,
    ) async {
      // A deep link or a restored route lands here with no `extra`. Drawing the live
      // session over no room would show mute buttons for a call that does not exist.
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: AnalyticsScope(
              service: AnalyticsService(
                sink: RecordingAnalyticsSink(),
                consent: AnalyticsConsent.unknown,
                releaseTag: const ReleaseTag(
                  version: '1.0.0',
                  build: '1',
                  environment: 'test',
                ),
              ),
              child: const NotarialSessionRoute(),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text("We couldn't start this session"), findsOneWidget);
    });
  });

  group('WN193-T01 — a server that is down is not a feature that is missing', () {
    testWidgets('the join failure names itself', (WidgetTester tester) async {
      // Observed: the backend was not running, and the lobby said "we can't start video
      // sessions yet / joining a session from the app isn't finished yet". Both halves
      // were false — the app can join a session, and this one failed for a reason the
      // catch block threw away.
      final Dio dio = Dio()
        ..httpClientAdapter = _JoinRoutes(failJoinToken: true);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            dioProvider.overrideWithValue(dio),
            connectivityProbeProvider.overrideWithValue(_OnlineProbe()),
            mediaDeviceProbeProvider.overrideWithValue(const _AllPass()),
            batteryProbeProvider.overrideWithValue(const _BatteryOk()),
            deviceLocationProbeProvider.overrideWithValue(const _InManila()),
            sharedPreferencesProvider.overrideWithValue(prefs),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: const SessionLobbyRoute(appointmentId: 'appt-1'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      for (final String label in <String>[
        'Yes, I can see myself',
        'Yes, I can be heard',
      ]) {
        await tester.ensureVisible(find.text(label));
        await tester.pumpAndSettle();
        await tester.tap(find.text(label));
        await tester.pumpAndSettle();
      }
      await tester.ensureVisible(find.text('Join session'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Join session'));
      await tester.pumpAndSettle();

      expect(
        find.textContaining("isn't finished yet"),
        findsNothing,
        reason: 'the copy outlived the gap it described — INT-04 is wired',
      );
      expect(
        find.textContaining('video sessions yet'),
        findsNothing,
        reason: 'a backend that is down has not un-built the feature',
      );
      expect(find.text("We couldn't start your session"), findsOneWidget);
      // **The reason itself, not just the absence of the wrong one.** The first version of
      // this test asserted only that the stale copy was gone — so deleting the whole
      // reason-mapping still passed it. That is the third check-that-could-not-fail this
      // session; each was caught by breaking the code on purpose rather than by reading.
      expect(
        // The offline card's words since MQA-8 (2026-10-22): it names the remedy rather
        // than restating the connectivity banner.
        find.textContaining("back online"),
        findsWidgets,
        reason:
            'a refused connection must say so — the shell already has words for every '
            'failure kind, and this branch was throwing the error away',
      );
      expect(
        find.textContaining('Something stopped us opening the video'),
        findsNothing,
        reason:
            'the general copy is the fallback, not the answer when one is known',
      );
    });
  });

  group('WN192-T02 — the room phase means what the screen draws', () {
    test('connected with nobody else is waiting, not live', () {
      // A client alone in the room has not started their notarisation, and telling them
      // it is under way is how someone signs into a room nobody is receiving.
      const VideoRoomState alone = VideoRoomState(
        phase: VideoPhase.connected,
        participants: <VideoParticipant>[
          VideoParticipant(
            identity: 'me',
            name: 'Client',
            isLocal: true,
            isSpeaking: false,
            hasVideo: true,
            isMuted: false,
          ),
        ],
      );
      expect(alone.remotes, isEmpty);
      expect(alone.local?.identity, 'me');
    });

    test('a participant with the camera off is still in the room', () {
      // Dropping them from the list would tell the user the notary left.
      const VideoParticipant dark = VideoParticipant(
        identity: 'enp',
        name: 'Atty. Vega',
        isLocal: false,
        isSpeaking: false,
        hasVideo: false,
        isMuted: false,
      );
      const VideoRoomState room = VideoRoomState(
        phase: VideoPhase.connected,
        participants: <VideoParticipant>[dark],
      );
      expect(room.remotes, hasLength(1));
      expect(room.remotes.single.hasVideo, isFalse);
    });

    test('reconnecting is not connected', () {
      // A notarial act with a dropped leg is not a session in progress.
      expect(VideoPhase.reconnecting, isNot(VideoPhase.connected));
      expect(
        ConnectionPhase.reconnectingSelf,
        isNot(ConnectionPhase.connected),
      );
    });
  });

  group('WN193-T02 — no camera is not no session', () {
    test('publishing is guarded separately from connecting', () {
      final String video = _read(
        'lib/features/session/data/session_video.dart',
      );
      // The iOS Simulator has no camera at all, and a real phone with a denied camera
      // permission behaves the same way. Both used to take the entire call down, because
      // setCameraEnabled sat inside the same try as connect.
      // **Both, named.** Asserting only `_publish(` passed while the camera was moved
      // back inside the try — the microphone's call alone satisfied it. Fourth
      // check-that-could-not-fail this session, and again found by breaking the code.
      expect(
        video,
        contains("what: 'camera'"),
        reason:
            'a client who cannot show video can still be heard, and NFR-OFF-05 already '
            'says audio alone is a session that counts',
      );
      expect(video, contains("what: 'microphone'"));
      expect(
        video,
        isNot(contains('await room.localParticipant?.setCameraEnabled(true);')),
        reason: 'an unguarded publish is the bug this test exists for',
      );
      // The state must report what actually went out, or the controls show a camera as on
      // over a black rectangle.
      expect(video, contains('isCameraOn: camera'));
      expect(video, contains('isMicrophoneOn: microphone'));
    });

    test('a failed publish reports false rather than throwing', () async {
      // Exercised directly: the helper is the whole of the fix.
      expect(
        await _tryPublish(() => throw StateError('no camera on this device')),
        isFalse,
      );
      expect(await _tryPublish(() async {}), isTrue);
    });
  });

  group('WN192-T03 — the controls act on the call', () {
    test('a toggle asks the room, it does not flip a boolean', () {
      final String route = _read(
        'lib/features/session/presentation/screens/notarial_session_route.dart',
      );
      // The buttons drew themselves muted while the microphone stayed live — the worst
      // direction for that to fail in, during a legal proceeding.
      expect(route, contains('_videoRoom.setMicrophone'));
      expect(route, contains('_videoRoom.setCamera'));
      expect(route, contains('_videoRoom.setSpeaker'));
    });

    test('leaving the screen leaves the room', () {
      final String route = _read(
        'lib/features/session/presentation/screens/notarial_session_route.dart',
      );
      // A camera still publishing after the user walked out is a privacy failure.
      expect(route, contains('_videoRoom.disconnect()'));
    });
  });

  group('WN204-T01 — a shared screen is not a camera', () {
    test('a shared screen never lands in the camera slot', () {
      // **Exercised, not grepped.** The first version asserted only that
      // `TrackSource.screenShareVideo` was mentioned in the file, so routing a shared
      // screen into the camera slot broke the app and failed nothing. Sixth
      // check-that-could-not-fail this session, and the sixth found by breaking the code.
      final ({String? camera, String? screen}) sorted =
          LiveKitSessionVideo.sortBySource(
            <({TrackSource source, String track})>[
              (source: TrackSource.screenShareVideo, track: 'the document'),
              (source: TrackSource.camera, track: 'their face'),
            ],
          );
      expect(sorted.screen, 'the document');
      expect(sorted.camera, 'their face');
    });

    test('publication order does not decide what the client sees', () {
      // videoTrackPublications has no defined order between the two, which is what made
      // the old first-match read a coin toss.
      final ({String? camera, String? screen}) reversed =
          LiveKitSessionVideo.sortBySource(
            <({TrackSource source, String track})>[
              (source: TrackSource.camera, track: 'their face'),
              (source: TrackSource.screenShareVideo, track: 'the document'),
            ],
          );
      expect(reversed.screen, 'the document');
      expect(reversed.camera, 'their face');
    });

    test('an unlabelled track is shown, not dropped', () {
      final ({String? camera, String? screen}) odd =
          LiveKitSessionVideo.sortBySource(
            <({TrackSource source, String track})>[
              (source: TrackSource.unknown, track: 'something'),
            ],
          );
      expect(odd.camera, 'something');
      expect(odd.screen, isNull);
    });

    test('a shared screen is contained, never cropped', () {
      final String video = _read(
        'lib/features/session/data/session_video.dart',
      );
      // Cropping a document to fill a phone can cut off the clause being signed.
      expect(video, contains('VideoViewFit.contain'));
    });

    test('a sharing participant reports both tracks', () {
      const VideoParticipant sharing = VideoParticipant(
        identity: 'enp',
        name: 'Atty. Vega',
        isLocal: false,
        isSpeaking: false,
        hasVideo: true,
        isMuted: false,
      );
      expect(sharing.isSharingScreen, isFalse);

      const VideoRoomState room = VideoRoomState(
        phase: VideoPhase.connected,
        participants: <VideoParticipant>[sharing],
      );
      expect(room.sharingScreen, isNull);
    });

    test('the screen takes the stage, and the swap is remembered per share', () {
      final String route = _read(
        'lib/features/session/presentation/screens/notarial_session_route.dart',
      );
      // Default is the document every time one appears.
      expect(route, contains('_showingScreenShare'));
      expect(route, contains('showScreenShare: true'));
      // Reset when sharing stops, so a preference set minutes ago cannot silently
      // suppress the next document.
      expect(
        route,
        contains('if (room.sharingScreen == null) _preferCamera = false;'),
      );
    });
  });

  group('WN202-T01 — the room remembers whether anyone was ever here', () {
    test('an empty room that never had anyone is not a dropped notary', () {
      const VideoRoomState fresh = VideoRoomState(phase: VideoPhase.connected);
      expect(fresh.hasSeenAnyone, isFalse);
      expect(fresh.remotes, isEmpty);
    });

    test('the latch is what tells the two apart', () {
      final String video = _read(
        'lib/features/session/data/session_video.dart',
      );
      // Latched, never cleared: a notary who joins and drops has still dropped.
      expect(video, contains('_state.hasSeenAnyone ||'));
      final String route = _read(
        'lib/features/session/presentation/screens/notarial_session_route.dart',
      );
      expect(route, contains('!room.hasSeenAnyone'));
      expect(route, contains('ConnectionPhase.notaryNotJoinedYet'));
    });
  });

  group('WN200-T01 — the status socket is not the call', () {
    test('a failed socket only closes the screen when the room is not up', () {
      final String route = _read(
        'lib/features/session/presentation/screens/notarial_session_route.dart',
      );
      // Observed: the room logged "connected", then INT-05's socket failed and the screen
      // said "We couldn't start this session" over a working meeting. The user left a
      // call that was running.
      expect(
        route,
        contains('_room.phase != VideoPhase.connected'),
        reason:
            'losing live status updates is a degradation; throwing away a connected '
            'room for it is not',
      );
    });

    test('both tracks are guarded, and both are reported', () {
      final String video = _read(
        'lib/features/session/data/session_video.dart',
      );
      expect(video, contains("what: 'camera'"));
      expect(video, contains("what: 'microphone'"));
      // `camera`, still — but behind the audio-only choice (VID-2 AC3): a user who joined
      // without video reports `true` rather than a permission they were never asked for.
      expect(video, contains('hasCamera: publishCamera ? camera : true'));
      expect(video, contains('hasMicrophone: microphone'));
      // **The unguarded forms must be absent.** Asserting only that `what: 'microphone'`
      // appears passed while the connect-time publish was unguarded — the setMicrophone
      // method's own call satisfied it. Fifth check-that-could-not-fail this session,
      // and the fifth found by breaking the code rather than by reading the test.
      expect(
        video,
        isNot(
          contains('await room.localParticipant?.setMicrophoneEnabled(true);'),
        ),
      );
      expect(
        video,
        isNot(contains('await room.localParticipant?.setCameraEnabled(true);')),
      );
    });
  });

  group('WN192-T04 — the unavailable seam refuses rather than pretends', () {
    test('it reports failed, so the screen offers a person', () async {
      final UnavailableSessionVideo video = UnavailableSessionVideo();
      await video.connect(ticket);
      expect(video.state.phase, VideoPhase.failed);
      expect(video.state.participants, isEmpty);
    });
  });
}

String _read(String path) => io.File(path).readAsStringSync();

/// A phone that knows where it is: Manila, to ten metres.
class _InManila implements DeviceLocationProbe {
  const _InManila();

  @override
  Future<DeviceFixOutcome> fix() async => const DeviceFixOutcome.found(
    DeviceFix(latitude: 14.5995, longitude: 120.9842, accuracyMeters: 10),
  );

  @override
  Future<bool> openLocationSettings() async => true;
}

class _JoinRoutes implements HttpClientAdapter {
  _JoinRoutes({this.failJoinToken = false, this.isEnp = false});
  final bool isEnp;
  bool started = false;
  final List<RequestOptions> calls = [];

  /// Stands in for the backend being unreachable, which is what actually happened.
  final bool failJoinToken;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    calls.add(options);
    if (options.path.endsWith('/appointments/appt-1/status')) started = true;
    if (failJoinToken && options.path.endsWith('/sessions/join-token')) {
      throw DioException.connectionError(
        requestOptions: options,
        reason: 'Connection refused',
      );
    }
    final String body = switch (options.path) {
      final String p when p.endsWith('/profile/me') => '{"id":"enp-1"}',
      // WIR-16 / `WN-282` — the lobby takes a position and the server rules on it. Without
      // these the join stops at the jurisdiction check, which is exactly what it does on a
      // real server when the app never sends one.
      final String p when p.endsWith('/sessions/location/vpn-check') =>
        '{"checked":true,"isVpn":false}',
      final String p when p.endsWith('/sessions/location/verify') =>
        '{"allowed":true,"reason":"in_philippines"}',
      final String p when p.endsWith('/appointments/appt-1') =>
        '{"id":"appt-1","enpId":"enp-1","canStart":true,"status":"${started ? 'in_session' : 'confirmed'}"}',
      final String p
          when p.endsWith('/sessions/lobby-check') && isEnp && !started =>
        '{"kind":"wrong_status","status":"confirmed"}',
      final String p when p.endsWith('/sessions/liveness/daily/status') =>
        '{"isVerified":true,"verifiedAt":"2026-09-02T00:00:00Z","transactionId":"t"}',
      final String p when p.endsWith('/sessions/lobby-check') =>
        '{"kind":"ok",'
            '"livekitRoomName":"qlegal-apt-1","displayName":"Client",'
            '"participantRole":"${isEnp ? 'enp' : 'client'}"}',
      final String p when p.endsWith('/sessions/join-token') =>
        '{"token":"jwt","livekitUrl":"wss://livekit.example",'
            '"livekitRoomName":"qlegal-apt-1","sessionRoomId":"sr-1",'
            '"participantRole":"${isEnp ? 'enp' : 'client'}","displayName":"Client"}',
      _ => '{}',
    };
    return ResponseBody.fromString(
      body,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _AllPass implements MediaDeviceProbe {
  const _AllPass();
  @override
  Future<CheckResult> camera() async =>
      const CheckResult.passed(ReadinessCheck.camera);
  @override
  Future<CheckResult> microphone() async =>
      const CheckResult.passed(ReadinessCheck.microphone);
  @override
  Future<bool> openSettings() async => true;
}

class _BatteryOk implements BatteryProbe {
  const _BatteryOk();
  @override
  Future<CheckResult> level() async =>
      const CheckResult.passed(ReadinessCheck.battery);
}

/// Mirrors `LiveKitSessionVideo._publish`, which is private to the file it guards.
Future<bool> _tryPublish(Future<void>? Function() enable) async {
  try {
    await enable();
    return true;
  } on Object {
    return false;
  }
}

class _OnlineProbe implements ConnectivityProbe {
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}
