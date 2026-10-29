import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/http_session_runtime.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/data/socket_session_events.dart';
import 'package:mobile/features/session/data/meeting_extension_client.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/services/api/api_client.dart';

/// FLOW-4 (PAL-191) — the "Add 30 minutes" card in a real room: the client sees it when a
/// block is owed and pays from it; the notary is asked once at zero and asks for a block.
class _Runtime implements SessionRuntime {
  /// Set before the room empties; every read after that waits on it.
  Completer<RemoteSessionStatus>? pending;
  int reads = 0;

  /// What the server answers when no read is being held.
  RemoteSessionStatus status = RemoteSessionStatus.active;

  @override
  Future<RemoteSessionState> state(String sessionRoomId) async {
    reads++;
    final RemoteSessionStatus status = pending == null
        ? this.status
        : await pending!.future;
    return RemoteSessionState(id: sessionRoomId, status: status);
  }

  @override
  Future<List<SessionMessage>> messages(String sessionRoomId) async =>
      const <SessionMessage>[];

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Video implements SessionVideo {
  final StreamController<VideoRoomState> _changes =
      StreamController<VideoRoomState>.broadcast();
  VideoRoomState _state = const VideoRoomState(phase: VideoPhase.idle);

  void emit(VideoRoomState next) {
    _state = next;
    _changes.add(next);
  }

  @override
  Stream<VideoRoomState> get changes => _changes.stream;
  @override
  VideoRoomState get state => _state;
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

/// The socket, with its events stream in the test's hands.
class _Events extends SocketSessionEvents {
  _Events() : super(readHeaders: () async => const <String, String>{});

  final StreamController<MeetingTimeBlock> blocks =
      StreamController<MeetingTimeBlock>.broadcast();

  @override
  Stream<MeetingTimeBlock> get meetingTimeBlocks => blocks.stream;
}

const VideoParticipant _me = VideoParticipant(
  identity: 'client',
  name: 'Maria',
  isLocal: true,
  isSpeaking: false,
  hasVideo: true,
  isMuted: false,
);
const VideoParticipant _notary = VideoParticipant(
  identity: 'enp',
  name: 'Atty. Reyes',
  isLocal: false,
  isSpeaking: false,
  hasVideo: true,
  isMuted: false,
);

class _Extension implements MeetingExtensionClient {
  _Extension(this.answer);
  MeetingExtension answer;
  final List<String> writes = <String>[];

  Future<MeetingExtension> _w(String what) async {
    writes.add(what);
    return answer;
  }

  @override
  Future<MeetingExtension> status(String appointmentId) async => answer;
  @override
  Future<MeetingExtension> startOnline(String appointmentId) => _w('online');
  @override
  Future<MeetingExtension> payCash(String appointmentId) => _w('cash');
  @override
  Future<MeetingExtension> startDirect(String appointmentId) => _w('direct');
  @override
  Future<MeetingExtension> submitProof(
    String appointmentId, {
    required String proofFileObjectId,
    required String referenceNo,
  }) => _w('proof');
  @override
  Future<void> requestBlock(String appointmentId) => _w('block');
  @override
  Future<void> confirmCashReceived(String appointmentId) => _w('cash-received');
  @override
  Future<MeetingExtension> confirmDirect(String appointmentId) => _w('confirm');
  @override
  Future<MeetingExtension> rejectDirect(String appointmentId, String reason) =>
      _w('reject');
}

void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  Future<void> pumpRoute(
    WidgetTester tester, {
    required _Extension extension,
    required String role,
    required DateTime meetingEndsAt,
  }) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final Dio dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (RequestOptions o, RequestInterceptorHandler h) =>
              h.resolve(
                Response<Object?>(requestOptions: o, data: <String, Object?>{}),
              ),
        ),
      );
    final _Video video = _Video();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(dio),
          sessionRuntimeProvider.overrideWithValue(_Runtime()),
          sessionVideoProvider.overrideWithValue(video),
          sessionEventsProvider.overrideWithValue(_Events()),
          meetingExtensionClientProvider.overrideWithValue(extension),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: NotarialSessionRoute(
            appointmentId: 'appt-1',
            ticket: JoinTicket(
              token: 'jwt',
              livekitUrl: 'wss://example.test',
              roomName: 'room',
              sessionRoomId: 'session',
              displayName: role == 'enp' ? 'Atty. Reyes' : 'Maria',
              participantRole: role,
              meetingEndsAt: meetingEndsAt,
            ),
          ),
        ),
      ),
    );
    await tester.pump();
    video.emit(
      VideoRoomState(
        phase: VideoPhase.connected,
        participants: role == 'enp'
            ? const <VideoParticipant>[_notary, _me]
            : const <VideoParticipant>[_me, _notary],
        hasSeenAnyone: true,
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
  }

  Future<void> tearDown(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 1));
  }

  testWidgets(
    'FLOW4-R01 an owed block shows the card in the dock; cash is chosen',
    (WidgetTester tester) async {
      final _Extension extension = _Extension(
        const MeetingExtension(
          owed: true,
          amountPhp: 50,
          channel: ExtensionChannel.choose,
        ),
      );
      await pumpRoute(
        tester,
        extension: extension,
        role: 'client',
        meetingEndsAt: DateTime.now().add(const Duration(seconds: 40)),
      );
      await tester.pump();
      expect(find.text(l10n.vidExtTitle(50)), findsOneWidget);

      await tester.ensureVisible(find.text(l10n.vidExtPayCash));
      await tester.tap(find.text(l10n.vidExtPayCash));
      await tester.pump();
      expect(extension.writes, <String>['cash']);
      await tearDown(tester);
    },
  );

  testWidgets('FLOW4-R02 nothing owed, plenty of time: no card', (
    WidgetTester tester,
  ) async {
    await pumpRoute(
      tester,
      extension: _Extension(
        const MeetingExtension(
          owed: true,
          amountPhp: 50,
          channel: ExtensionChannel.choose,
        ),
      ),
      role: 'client',
      meetingEndsAt: DateTime.now().add(const Duration(minutes: 20)),
    );
    await tester.pump();
    expect(find.text(l10n.vidExtTitle(50)), findsNothing);
    await tearDown(tester);
  });

  testWidgets(
    'FLOW4-R03 at zero the notary is asked once, and asks for a block',
    (WidgetTester tester) async {
      final _Extension extension = _Extension(
        const MeetingExtension(
          owed: false,
          amountPhp: 50,
          channel: ExtensionChannel.choose,
        ),
      );
      await pumpRoute(
        tester,
        extension: extension,
        role: 'enp',
        meetingEndsAt: DateTime.now().add(const Duration(seconds: 2)),
      );
      await tester.pump(const Duration(seconds: 3));
      await tester.pump(const Duration(milliseconds: 400));
      expect(find.text(l10n.vidExtPromptTitle), findsOneWidget);

      await tester.tap(find.text(l10n.vidExtPromptAdd));
      await tester.pump(const Duration(milliseconds: 400));
      expect(extension.writes, <String>['block']);

      // Not asked again for the same block.
      await tester.pump(const Duration(seconds: 3));
      expect(find.text(l10n.vidExtPromptTitle), findsNothing);
      await tearDown(tester);
    },
  );
}
