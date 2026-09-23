import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/http_session_runtime.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/data/socket_session_events.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// The `session end` fix, following `PAL-20` — observed live on 2026-09-23, appointment
/// `f7bf1f3f`: the notary ended the session from the web, the server flipped
/// `appointments.status` to `ended` and `session_rooms.ended_at`, and `GET /sessions/{id}`
/// answered `completed` — but the phone never left "Your notary's connection dropped".
///
/// **Root cause, verified against the code.** The backend does not delete the LiveKit
/// room when a session ends (not ours to fix), so `_onRoomChanged`
/// (`notarial_session_route.dart`) never sees `VideoPhase.disconnected` — the room state
/// stays `VideoPhase.connected` with no remotes, which maps to `ConnectionPhase.
/// waitingForNotary`. The only thing that re-asks the server in that phase is the
/// `appointments:updated` socket event (`socket_session_events.dart`'s
/// `_handleAppointment`), and on this appointment it evidently never arrived. `_clock` is
/// the only `Timer` the route ever ran, and it only advances the elapsed-time display —
/// nothing re-reads `SessionRuntime.state()` on its own.
///
/// This proves the fix: a bounded poll while parked in `waitingForNotary` (and the other
/// two waiting phases) reaches the same `_readState()` the socket event already triggers,
/// so a missed notification is no longer fatal.
void main() {
  const String uuid = '11111111-2222-3333-4444-555555555555';
  const JoinTicket ticket = JoinTicket(
    token: 'jwt',
    livekitUrl: 'wss://livekit.example',
    roomName: 'qlegal-apt-$uuid',
    sessionRoomId: uuid,
    displayName: 'Client',
  );

  late Directory tempRoot;

  setUp(() async {
    tempRoot = await Directory.systemTemp.createTemp('session-end-poll');
    PathProviderPlatform.instance = _FakePathProvider(tempRoot);
  });

  tearDown(() async {
    if (tempRoot.existsSync()) await tempRoot.delete(recursive: true);
  });

  Widget harness({
    required SessionVideo video,
    required SessionRuntime runtime,
    required SocketSessionEvents events,
    required Duration pollInterval,
    String? appointmentId,
    IenSigningReader? reader,
    ProfileClient? profile,
    IenSigningClient? signingClient,
    EnbSigningClient? enb,
    IenAttestationClient? attestation,
  }) => ProviderScope(
    overrides: [
      sessionRuntimeProvider.overrideWithValue(runtime),
      sessionVideoProvider.overrideWithValue(video),
      sessionEventsProvider.overrideWithValue(events),
      sessionStatusPollIntervalProvider.overrideWithValue(pollInterval),
      if (reader != null) ienSigningReaderProvider.overrideWithValue(reader),
      if (profile != null) profileClientProvider.overrideWithValue(profile),
      if (signingClient != null)
        ienSigningClientProvider.overrideWithValue(signingClient),
      if (enb != null) enbSigningClientProvider.overrideWithValue(enb),
      if (attestation != null)
        ienAttestationClientProvider.overrideWithValue(attestation),
      shareSheetProvider.overrideWithValue(_FakeShareSheet()),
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
        child: NotarialSessionRoute(
          ticket: ticket,
          appointmentId: appointmentId,
        ),
      ),
    ),
  );

  /// Real wall-clock time, the same shape `pal20_completion_route_test.dart`'s
  /// `settleRealWork` uses and for the same reason: `pumpWidget` below runs inside
  /// `runAsync` so the room and signing listeners bind to the real zone, and the periodic
  /// poll timer this fix adds is created in that same zone (`initState` -> `_start`), so
  /// it is a genuine `Timer`, not one `tester.pump(duration)` can fast-forward.
  Future<void> waitReal(WidgetTester tester, Duration duration) async {
    await tester.runAsync(() => Future<void>.delayed(duration));
    await tester.pump();
  }

  testWidgets(
    'a poll catches the notary ending the session on the web, with no socket event',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final _StreamingVideo video = _StreamingVideo();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);
      final _PollCountingRuntime runtime = _PollCountingRuntime();

      await tester.runAsync(() async {
        await tester.pumpWidget(
          harness(
            video: video,
            runtime: runtime,
            events: events,
            pollInterval: const Duration(milliseconds: 20),
          ),
        );
      });
      await tester.pumpAndSettle();

      // The notary was here and left — the LiveKit room itself says nothing more than
      // that; it is never told the session is over (the backend defect this fix works
      // around).
      video.emit(
        const VideoRoomState(phase: VideoPhase.connected, hasSeenAnyone: true),
      );
      await tester.pumpAndSettle();
      expect(find.text(l10n.vidNotaryDroppedTitle), findsOneWidget);
      expect(find.text(l10n.vidEndedTitle), findsNothing);

      // The server now reports it ended. No socket event fires — this is the whole point.
      runtime.status = RemoteSessionStatus.completed;
      await waitReal(tester, const Duration(milliseconds: 150));
      await tester.pumpAndSettle();

      expect(
        find.text(l10n.vidEndedTitle),
        findsOneWidget,
        reason: 'the poll reached _readState on its own, with no socket event',
      );
      expect(
        runtime.calls,
        greaterThan(1),
        reason: 'more than the one unconditional read _start already made',
      );
    },
  );

  testWidgets(
    'the poll also reaches the completion screen once the seal is already on the '
    'document',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final _StreamingVideo video = _StreamingVideo();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);
      final _PollCountingRuntime runtime = _PollCountingRuntime();

      await tester.runAsync(() async {
        await tester.pumpWidget(
          harness(
            video: video,
            runtime: runtime,
            events: events,
            pollInterval: const Duration(milliseconds: 20),
            appointmentId: 'apt-1',
            reader: const _FakeReader('doc-1'),
            profile: const _FakeProfile('me@example.com'),
            signingClient: _FakeSigningClient(
              roster: _completeRoster(notarizedPdfReady: true),
            ),
            enb: const _FakeEnb(
              EnbSigningStatus(
                phase: EnbPhase.completed,
                myPending: <EnbSignatureRequest>[],
                usesProviderSignature: true,
              ),
            ),
            attestation: const _FakeAttestation(),
          ),
        );
      });
      await tester.pumpAndSettle();

      video.emit(
        const VideoRoomState(phase: VideoPhase.connected, hasSeenAnyone: true),
      );
      await tester.pumpAndSettle();

      runtime.status = RemoteSessionStatus.completed;
      await waitReal(tester, const Duration(milliseconds: 150));
      await tester.pumpAndSettle();

      expect(
        find.text(l10n.delCompletedTitle),
        findsOneWidget,
        reason:
            'the same ended -> complete-and-sealed gate PAL-20 already wired, reached '
            'this time through the poll instead of a disconnect or a socket event',
      );
    },
  );

  testWidgets('no polling while connected with the notary present', (
    WidgetTester tester,
  ) async {
    final _StreamingVideo video = _StreamingVideo();
    final _FeedEvents events = _FeedEvents();
    addTearDown(video.dispose);
    addTearDown(events.shutDown);
    final _PollCountingRuntime runtime = _PollCountingRuntime();

    await tester.runAsync(() async {
      await tester.pumpWidget(
        harness(
          video: video,
          runtime: runtime,
          events: events,
          pollInterval: const Duration(milliseconds: 20),
        ),
      );
    });
    await tester.pumpAndSettle();

    video.emit(
      VideoRoomState(
        phase: VideoPhase.connected,
        hasSeenAnyone: true,
        participants: const <VideoParticipant>[
          VideoParticipant(
            identity: 'notary',
            name: 'Atty. Reyes',
            isLocal: false,
            isSpeaking: false,
            hasVideo: false,
            isMuted: false,
          ),
        ],
      ),
    );
    await tester.pumpAndSettle();

    final int baseline = runtime.calls;
    await waitReal(tester, const Duration(milliseconds: 150));
    await tester.pumpAndSettle();

    expect(
      runtime.calls,
      baseline,
      reason: 'a live call with the notary present must not be polled',
    );
  });

  testWidgets('the poll stops once the phase reaches ended', (
    WidgetTester tester,
  ) async {
    final _StreamingVideo video = _StreamingVideo();
    final _FeedEvents events = _FeedEvents();
    addTearDown(video.dispose);
    addTearDown(events.shutDown);
    final _PollCountingRuntime runtime = _PollCountingRuntime();

    await tester.runAsync(() async {
      await tester.pumpWidget(
        harness(
          video: video,
          runtime: runtime,
          events: events,
          pollInterval: const Duration(milliseconds: 20),
        ),
      );
    });
    await tester.pumpAndSettle();

    video.emit(
      const VideoRoomState(phase: VideoPhase.connected, hasSeenAnyone: true),
    );
    await tester.pump();

    runtime.status = RemoteSessionStatus.completed;
    await waitReal(tester, const Duration(milliseconds: 150));
    await tester.pumpAndSettle();

    final int atEnded = runtime.calls;
    await waitReal(tester, const Duration(milliseconds: 150));
    await tester.pumpAndSettle();

    expect(
      runtime.calls,
      atEnded,
      reason: 'a session that is already over does not need to keep asking',
    );
  });

  testWidgets('the poll stops on dispose, with no error', (
    WidgetTester tester,
  ) async {
    final _StreamingVideo video = _StreamingVideo();
    final _FeedEvents events = _FeedEvents();
    addTearDown(video.dispose);
    addTearDown(events.shutDown);
    final _PollCountingRuntime runtime = _PollCountingRuntime();

    await tester.runAsync(() async {
      await tester.pumpWidget(
        harness(
          video: video,
          runtime: runtime,
          events: events,
          pollInterval: const Duration(milliseconds: 20),
        ),
      );
    });
    await tester.pumpAndSettle();

    video.emit(
      const VideoRoomState(phase: VideoPhase.connected, hasSeenAnyone: true),
    );
    await tester.pump();

    // Leaves the route entirely — the same as `dispose` firing from a real navigation.
    await tester.pumpWidget(const SizedBox());
    await tester.pumpAndSettle();

    final int atDispose = runtime.calls;
    await waitReal(tester, const Duration(milliseconds: 150));

    expect(tester.takeException(), isNull);
    expect(
      runtime.calls,
      atDispose,
      reason: 'a cancelled timer must not keep firing after the route is gone',
    );
  });

  testWidgets('overlapping ticks are skipped rather than queued', (
    WidgetTester tester,
  ) async {
    final _StreamingVideo video = _StreamingVideo();
    final _FeedEvents events = _FeedEvents();
    addTearDown(video.dispose);
    addTearDown(events.shutDown);
    final Completer<RemoteSessionState> slow = Completer<RemoteSessionState>();
    // The very first read is `_start`'s own unconditional one, made before the room ever
    // reports `waitingForNotary` — it must resolve normally, or `_start` never finishes
    // setting up and the scenario under test (a poll tick racing an in-flight poll tick)
    // never arises. Every read after that one hangs on `slow`, standing in for the
    // server taking its time to answer.
    final _PollCountingRuntime runtime = _PollCountingRuntime(
      answer: (int callNumber) => callNumber == 1
          ? Future<RemoteSessionState>.value(
              const RemoteSessionState(
                id: 'sr-1',
                status: RemoteSessionStatus.active,
              ),
            )
          : slow.future,
    );

    await tester.runAsync(() async {
      await tester.pumpWidget(
        harness(
          video: video,
          runtime: runtime,
          events: events,
          pollInterval: const Duration(milliseconds: 10),
        ),
      );
    });
    await tester.pumpAndSettle();
    expect(runtime.calls, 1, reason: "_start's own read, answered already");

    video.emit(
      const VideoRoomState(phase: VideoPhase.connected, hasSeenAnyone: true),
    );
    // Real time, not `pumpAndSettle`: the periodic poll is a genuine `Timer` bound to the
    // real zone (see `waitReal`'s note), so it needs actual wall-clock time to tick even
    // once.
    await waitReal(tester, const Duration(milliseconds: 30));

    // One poll tick has started a read and is now hanging on `slow`.
    final int inFlightSince = runtime.calls;
    expect(inFlightSince, 2);
    await waitReal(tester, const Duration(milliseconds: 80));
    expect(
      runtime.calls,
      inFlightSince,
      reason:
          'several 10ms ticks passed while the one outstanding read never answered — '
          'none of them should have started a second one',
    );

    slow.complete(
      const RemoteSessionState(id: 'sr-1', status: RemoteSessionStatus.active),
    );
    await waitReal(tester, const Duration(milliseconds: 50));
    expect(
      runtime.calls,
      greaterThan(inFlightSince),
      reason: 'once the in-flight read resolves, the next tick reads again',
    );
  });
}

/// Fakes `getApplicationDocumentsDirectory()` onto a temp folder — needed only by the
/// completion-screen test above, which fetches and writes the sealed PDF.
class _FakePathProvider extends PathProviderPlatform {
  _FakePathProvider(this.root);
  final Directory root;

  @override
  Future<String?> getApplicationDocumentsPath() async => root.path;
}

class _FakeShareSheet implements ShareSheet {
  @override
  Future<bool> shareFile(String path, {required String title}) async => true;

  @override
  Future<bool> shareText(String text) async => true;
}

/// A room whose state this test drives by hand (same shape as the PAL-20 route tests).
class _StreamingVideo implements SessionVideo {
  final StreamController<VideoRoomState> _feed =
      StreamController<VideoRoomState>.broadcast();
  VideoRoomState _state = const VideoRoomState();

  void emit(VideoRoomState next) {
    _state = next;
    _feed.add(next);
  }

  void dispose() => unawaited(_feed.close());

  @override
  Stream<VideoRoomState> get changes => _feed.stream;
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

/// The realtime channel — never fires anything in these tests, which is the entire point:
/// the fix must not depend on it.
class _FeedEvents extends SocketSessionEvents {
  _FeedEvents() : super(readToken: () async => 'jwt');

  final StreamController<SessionEvent> feed =
      StreamController<SessionEvent>.broadcast();

  void shutDown() => unawaited(feed.close());

  @override
  Stream<SessionEvent> get events => feed.stream;

  @override
  Stream<SessionMessage> get chat => const Stream<SessionMessage>.empty();

  @override
  Future<void> connect(String roomName) async {}

  @override
  Future<void> disconnect() async {}
}

/// Counts every `state()` read, and answers with whatever [status] currently holds —
/// mutable so a test can flip it after the route has already settled, the same way the
/// real server's status changed under this route mid-session. Starts `active`, which
/// every caller here relies on rather than passing explicitly.
class _PollCountingRuntime implements SessionRuntime {
  _PollCountingRuntime({
    Future<RemoteSessionState> Function(int callNumber)? answer,
  }) : _answer = answer;

  RemoteSessionStatus status = RemoteSessionStatus.active;
  final Future<RemoteSessionState> Function(int callNumber)? _answer;
  int calls = 0;

  @override
  Future<List<SessionMessage>> messages(String sessionRoomId) async =>
      const <SessionMessage>[];

  @override
  Future<SessionMessage> sendMessage(String sessionRoomId, String body) async =>
      SessionMessage(
        id: 'm-1',
        senderId: 'me',
        senderName: 'You',
        body: body,
        sentAt: DateTime.utc(2026),
      );

  @override
  Future<RemoteSessionState> state(String sessionRoomId) async {
    calls++;
    if (_answer != null) return _answer(calls);
    return RemoteSessionState(id: 'sr-1', status: status);
  }

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

MeetingDocumentSigners _completeRoster({required bool notarizedPdfReady}) =>
    MeetingDocumentSigners(
      signers: const <DocumentSigner>[
        DocumentSigner(
          userId: 'u-notary',
          email: 'notary@example.com',
          displayName: 'Atty. Reyes',
          role: 'notary',
          sequence: 1,
          turn: SignerTurn.signed,
        ),
        DocumentSigner(
          userId: 'u-me',
          email: 'me@example.com',
          displayName: 'Ana Cruz',
          role: 'principal',
          sequence: 2,
          turn: SignerTurn.signed,
        ),
      ],
      signedCount: 2,
      totalCount: 2,
      completed: true,
      declined: false,
      notarizedPdfReady: notarizedPdfReady,
    );

class _FakeReader implements IenSigningReader {
  const _FakeReader(this.documentFileId);
  final String? documentFileId;

  @override
  Future<AppointmentSigning> read(String appointmentId) async =>
      AppointmentSigning(
        isActive: true,
        notarisationType: 'acknowledgment',
        sessionMode: 'remote',
        documentFileId: documentFileId,
      );
}

class _FakeProfile implements ProfileClient {
  const _FakeProfile(this.email);
  final String email;

  @override
  Future<UserProfile> me() async =>
      UserProfile(id: 'u-me', name: 'Ana Cruz', email: email);

  @override
  Future<UserProfile> updateName(String name) async =>
      throw UnsupportedError('not part of this fix');

  @override
  Future<void> ensureClientProfile() async {}

  @override
  Future<void> updateNameParts({
    required String firstName,
    required String middleName,
    required String lastName,
  }) async {}
}

class _FakeAttestation implements IenAttestationClient {
  const _FakeAttestation();

  @override
  Future<SignerAttestation> read({
    required String appointmentId,
    required String documentFileId,
  }) async => const SignerAttestation.notRequired();

  @override
  Future<SignerAttestation> record({
    required String appointmentId,
    required String documentFileId,
    required String role,
  }) async => throw UnsupportedError('not part of this fix');
}

class _FakeEnb implements EnbSigningClient {
  const _FakeEnb(this.status_);
  final EnbSigningStatus status_;

  @override
  Future<EnbSigningStatus> status(String meetingId) async => status_;

  @override
  Future<EnbSigningStatus> sign({
    required String meetingId,
    required String requestId,
    required String acknowledgment,
    String? signatureImageData,
  }) async => throw UnsupportedError('not part of this fix');
}

class _FakeSigningClient implements IenSigningClient {
  _FakeSigningClient({required this.roster});
  MeetingDocumentSigners roster;
  int pdfCalls = 0;

  @override
  Future<MeetingDocumentSigners> signers({
    required String meetingId,
    required String documentId,
    bool awaitProviderSync = false,
  }) async => roster;

  @override
  Future<List<int>> notarizedPdf({
    required String meetingId,
    required String documentId,
  }) async {
    pdfCalls++;
    return const <int>[1, 2, 3];
  }

  @override
  Future<String> openSigningLink({
    required String meetingId,
    required String documentId,
    required String email,
  }) async => throw UnsupportedError('not part of this fix');

  @override
  Future<void> markSigned({
    required String meetingId,
    required String documentId,
  }) async {}

  @override
  Future<SigningStep> appointmentSignUrl({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  }) async => throw UnsupportedError('not part of this fix');
}
