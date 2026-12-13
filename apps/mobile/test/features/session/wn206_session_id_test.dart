import 'dart:async';
import 'package:dio/dio.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/features/session/data/socket_session_events.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/http_session_runtime.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';

/// `WN-206` — the server gets the server's id, not LiveKit's.
///
/// LiveKit's room is `qlegal-apt-<uuid>`; every backend route wants the bare uuid, and the
/// events gateway says so in its own error text — *"join-session expects { roomId: uuid }"*.
/// The app passed the LiveKit name to all four: the socket, the state read, the message
/// history and the send. Chat reported "That message didn't send"; the other three failed
/// inside a `catch` and said nothing at all.
class _RecordingRuntime implements SessionRuntime {
  final List<String> askedFor = <String>[];

  @override
  Future<List<SessionMessage>> messages(String sessionRoomId) async {
    askedFor.add(sessionRoomId);
    return const <SessionMessage>[];
  }

  @override
  Future<SessionMessage> sendMessage(String sessionRoomId, String body) async {
    askedFor.add(sessionRoomId);
    return SessionMessage(
      id: 'm-1',
      senderId: 'me',
      senderName: 'You',
      body: body,
      sentAt: DateTime.utc(2026),
    );
  }

  @override
  Future<RemoteSessionState> state(String sessionRoomId) async {
    askedFor.add(sessionRoomId);
    throw StateError('not needed');
  }

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _IdleVideo implements SessionVideo {
  _IdleVideo({this.connected = false});
  final bool connected;
  @override
  Stream<VideoRoomState> get changes => const Stream<VideoRoomState>.empty();
  @override
  VideoRoomState get state =>
      VideoRoomState(phase: connected ? VideoPhase.connected : VideoPhase.idle);
  @override
  Future<void> connect(JoinTicket ticket, {bool publishCamera = true}) async {}
  @override
  Future<void> disconnect() async {}
  @override
  Future<void> setCamera({required bool on}) async {}
  @override
  Future<void> setScreenShare({
    required bool on,
    required String notificationTitle,
    required String notificationBody,
  }) async {}
  @override
  Future<void> setMicrophone({required bool on}) async {}
  @override
  Future<void> setSpeaker({required bool on}) async {}
  @override
  Future<void> flipCamera() async {}
}

void main() {
  for (final role in ['enp', 'client']) {
    testWidgets('$role sees the correct document controls in the live route', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final List<String> paths = <String>[];
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (o, h) {
              paths.add(o.path);
              h.resolve(
                Response(
                  requestOptions: o,
                  data: o.path.endsWith('/attachments')
                      ? [
                          {'fileObjectId': 'doc', 'documentName': 'Affidavit'},
                        ]
                      : {'signers': [], 'email': 'person@example.test'},
                ),
              );
            },
          ),
        );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            dioProvider.overrideWithValue(dio),
            sessionRuntimeProvider.overrideWithValue(_RecordingRuntime()),
            sessionVideoProvider.overrideWithValue(_IdleVideo(connected: true)),
            sessionEventsProvider.overrideWithValue(
              SocketSessionEvents(
                readHeaders: () async => const <String, String>{},
              ),
            ),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: NotarialSessionRoute(
              appointmentId: 'apt',
              ticket: JoinTicket(
                token: 'jwt',
                livekitUrl: 'wss://example.test',
                roomName: 'room',
                sessionRoomId: 'session',
                displayName: 'Person',
                participantRole: role,
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('session-enp-documents')),
        role == 'enp' ? findsOneWidget : findsNothing,
      );
      if (role == 'enp') {
        expect(
          find.textContaining('The notary is still setting'),
          findsNothing,
        );
        expect(find.text('Waiting for participants'), findsOneWidget);
        await tester.tap(find.byKey(const Key('session-enp-documents')));
        await tester.pumpAndSettle();
        expect(find.text('Affidavit'), findsOneWidget);
        expect(find.text('Create signing project'), findsOneWidget);
      } else {
        expect(
          find.textContaining('The notary is still setting'),
          findsOneWidget,
        );
      }
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
      // The notary leaving posts the pause; a millisecond lets Dio finish it.
      await tester.pump(const Duration(milliseconds: 1));
      expect(
        paths.any((String path) => path.endsWith('/meeting/pause')),
        role == 'enp',
      );
    });
  }

  const String uuid = '11111111-2222-3333-4444-555555555555';
  const JoinTicket ticket = JoinTicket(
    token: 'jwt',
    livekitUrl: 'wss://livekit.example',
    roomName: 'qlegal-apt-$uuid',
    sessionRoomId: uuid,
    displayName: 'Client',
  );

  testWidgets('every server call uses the session id, never the room name', (
    WidgetTester tester,
  ) async {
    final _RecordingRuntime runtime = _RecordingRuntime();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sessionRuntimeProvider.overrideWithValue(runtime),
          sessionVideoProvider.overrideWithValue(_IdleVideo()),
        ],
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
            child: const NotarialSessionRoute(ticket: ticket),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      runtime.askedFor,
      isNotEmpty,
      reason: 'the route reads the session on entry',
    );
    expect(
      runtime.askedFor,
      everyElement(uuid),
      reason:
          'the LiveKit room name is qlegal-apt-<uuid>; no server route accepts it, and '
          'passing it is what made chat report "That message didn\'t send"',
    );
    expect(runtime.askedFor, isNot(contains(ticket.roomName)));
  });
}
