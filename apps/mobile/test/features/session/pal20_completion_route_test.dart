import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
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
import 'package:mobile/shared/widgets/widgets.dart';

/// `PAL-20` (QA-DEL-1) — the route wires the completion screen from the same signing
/// journey it already reads, and the socket listener it already had keeps working once
/// the call has ended.
///
/// **Why these three and not the callback-invocation case too.** `onViewDocument` /
/// `onDownloadDocument` are computed exactly as before this ticket (`_journey.stage ==
/// SigningStage.complete && _journey.notarizedPdfReady`, unchanged lines) and still call
/// `_shareNotarizedDocument` / `_downloadNotarizedDocument`, unchanged — this ticket only
/// changes *when the screen shows the buttons at all*. `pal20_completion_screen_test.dart`
/// proves the completion screen invokes whatever handler it is given; what only the route
/// can prove is that it now supplies one under the new ended-and-complete-and-sealed
/// condition, which is what these check via the buttons' `onPressed`.
void main() {
  const String uuid = '11111111-2222-3333-4444-555555555555';
  const JoinTicket ticket = JoinTicket(
    token: 'jwt',
    livekitUrl: 'wss://livekit.example',
    roomName: 'qlegal-apt-$uuid',
    sessionRoomId: uuid,
    displayName: 'Client',
  );

  // **No `List<Override>` parameter.** `Override` is `riverpod`'s internal sealed class
  // for what `ProviderScope.overrides` takes — every override list in this codebase's
  // tests is an inline literal, inferred from context, and never spelled out as a type,
  // because the public API does not export the name. This harness follows that: the
  // signing fakes go in by type, and the override list is built inline below.
  Widget harness({
    required SessionVideo video,
    required SessionRuntime runtime,
    required SocketSessionEvents events,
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
      if (reader != null) ienSigningReaderProvider.overrideWithValue(reader),
      if (profile != null) profileClientProvider.overrideWithValue(profile),
      if (signingClient != null)
        ienSigningClientProvider.overrideWithValue(signingClient),
      if (enb != null) enbSigningClientProvider.overrideWithValue(enb),
      if (attestation != null)
        ienAttestationClientProvider.overrideWithValue(attestation),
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

  /// A roster where both signers are done, ready to become `SigningStage.complete` once
  /// the book entry (below) is also settled.
  MeetingDocumentSigners completeRoster({required bool notarizedPdfReady}) =>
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

  MeetingDocumentSigners waitingRoster() => const MeetingDocumentSigners(
    signers: <DocumentSigner>[
      DocumentSigner(
        userId: 'u-notary',
        email: 'notary@example.com',
        displayName: 'Atty. Reyes',
        role: 'notary',
        sequence: 1,
        turn: SignerTurn.current,
      ),
      DocumentSigner(
        userId: 'u-me',
        email: 'me@example.com',
        displayName: 'Ana Cruz',
        role: 'principal',
        sequence: 2,
        turn: SignerTurn.waiting,
      ),
    ],
    signedCount: 1,
    totalCount: 2,
    completed: false,
    declined: false,
    notarizedPdfReady: false,
  );

  const EnbSigningStatus bookCompleted = EnbSigningStatus(
    phase: EnbPhase.completed,
    myPending: <EnbSignatureRequest>[],
    usesProviderSignature: true,
  );

  testWidgets(
    'ended, complete and sealed shows the completion screen with both '
    'controls enabled',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final _StreamingVideo video = _StreamingVideo();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      await tester.pumpWidget(
        harness(
          video: video,
          runtime: _CountingRuntime(),
          events: events,
          appointmentId: 'apt-1',
          reader: const _FakeReader('doc-1'),
          profile: const _FakeProfile('me@example.com'),
          signingClient: _FakeSigningClient(
            roster: completeRoster(notarizedPdfReady: true),
          ),
          enb: const _FakeEnb(bookCompleted),
          attestation: const _FakeAttestation(),
        ),
      );
      await tester.pumpAndSettle();

      video.emit(const VideoRoomState(phase: VideoPhase.disconnected));
      await tester.pumpAndSettle();

      expect(find.text(l10n.delCompletedTitle), findsOneWidget);

      final QButton download = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.delDownload),
      );
      final QButton share = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.delShare),
      );
      expect(
        download.onPressed,
        isNotNull,
        reason: 'the sealed PDF exists, so download is offered',
      );
      expect(share.onPressed, isNotNull);
    },
  );

  testWidgets('an act that is not finished keeps the plain ended state', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final _StreamingVideo video = _StreamingVideo();
    final _FeedEvents events = _FeedEvents();
    addTearDown(video.dispose);
    addTearDown(events.shutDown);

    await tester.pumpWidget(
      harness(
        video: video,
        runtime: _CountingRuntime(),
        events: events,
        appointmentId: 'apt-1',
        reader: const _FakeReader('doc-1'),
        profile: const _FakeProfile('me@example.com'),
        signingClient: _FakeSigningClient(roster: waitingRoster()),
        enb: const _FakeEnb(EnbSigningStatus.notStarted()),
        attestation: const _FakeAttestation(),
      ),
    );
    await tester.pumpAndSettle();

    video.emit(const VideoRoomState(phase: VideoPhase.disconnected));
    await tester.pumpAndSettle();

    expect(find.text(l10n.vidEndedTitle), findsOneWidget);
    expect(find.text(l10n.delCompletedTitle), findsNothing);
  });

  testWidgets(
    'the seal arriving after the call ends swaps the screen to completion',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final _StreamingVideo video = _StreamingVideo();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      final _FakeSigningClient signingClient = _FakeSigningClient(
        roster: completeRoster(notarizedPdfReady: false),
      );

      await tester.pumpWidget(
        harness(
          video: video,
          runtime: _CountingRuntime(),
          events: events,
          appointmentId: 'apt-1',
          reader: const _FakeReader('doc-1'),
          profile: const _FakeProfile('me@example.com'),
          signingClient: signingClient,
          enb: const _FakeEnb(bookCompleted),
          attestation: const _FakeAttestation(),
        ),
      );
      await tester.pumpAndSettle();

      video.emit(const VideoRoomState(phase: VideoPhase.disconnected));
      await tester.pumpAndSettle();

      expect(
        find.text(l10n.vidEndedTitle),
        findsOneWidget,
        reason: 'the act is complete but the notary\'s seal has not landed yet',
      );
      expect(find.text(l10n.delCompletedTitle), findsNothing);

      // The server seals the PDF and the gateway nudges the client — the same
      // `signingChanged` listener the route already had, still live because the widget
      // was never disposed (leaving the screen would drop it, staying on it does not).
      signingClient.roster = completeRoster(notarizedPdfReady: true);
      events.feed.add(SessionEvent.signingChanged);
      await tester.pumpAndSettle();

      expect(
        find.text(l10n.delCompletedTitle),
        findsOneWidget,
        reason:
            'no new poller was added — this is the existing '
            'signingChanged -> _refreshSigning path, still subscribed after the call ended',
      );
      expect(find.text(l10n.vidEndedTitle), findsNothing);
    },
  );
}

/// A room whose state this test drives by hand (same shape as `qa_sess_2_session_truth_test.dart`).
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

/// Answers "the session is still active" so `_readState` never flips the phase on its
/// own — only the video room's own phase does, in these tests.
class _CountingRuntime implements SessionRuntime {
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
  Future<RemoteSessionState> state(String sessionRoomId) async =>
      const RemoteSessionState(id: 'sr-1', status: RemoteSessionStatus.active);

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// The realtime channel, with a hand-fed event stream.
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
      throw UnsupportedError('not part of PAL-20');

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
  }) async => throw UnsupportedError('not part of PAL-20');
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
  }) async => throw UnsupportedError('not part of PAL-20');
}

/// The roster this test drives by hand — mutable so "the seal arrives after the call
/// ends" can move the server's answer while the screen is already up.
class _FakeSigningClient implements IenSigningClient {
  _FakeSigningClient({required this.roster});
  MeetingDocumentSigners roster;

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
  }) async => const <int>[1, 2, 3];

  @override
  Future<String> openSigningLink({
    required String meetingId,
    required String documentId,
    required String email,
  }) async => throw UnsupportedError('not part of PAL-20');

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
  }) async => throw UnsupportedError('not part of PAL-20');
}
