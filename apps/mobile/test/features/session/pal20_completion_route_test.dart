import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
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
import 'package:mobile/shared/widgets/widgets.dart';

/// `PAL-20` (QA-DEL-1) — the route wires the completion screen from the same signing
/// journey it already reads, and it fetches the sealed PDF exactly once, on entering the
/// completion state.
///
/// **The backend gate this reacts to, verified against the code, not the ticket text
/// quoting it.** `WN-232`'s governance note (2026-09-18) describes
/// `assertMeetingNotarizedPdfViewAllowed` refusing a client both on unpaid session fees
/// AND on a missing certified-true-copy (CTC) grant. Reading the function as it exists on
/// `origin/mobile` today (`apps/backend/src/modules/v1/appointments/lib/
/// meeting-payment-gates.ts`), the CTC half is gone — commit `f7f141dc5` ("DEL-1: a party
/// to the act may read the act", 2026-09-22, on `origin/mobile`) removed it, with the
/// function's own doc comment explaining why: "This used to additionally require the
/// booking client to hold a granted certified-true-copy request... FR-DEL-01..05 promise
/// the client can view, download and share their notarized document... a gate on viewing
/// contradicted all four." The function now throws exactly one code —
/// `session_fee_payment_required` — never `certified_true_copy_required` or
/// `certified_true_copy_payment_required`. Those two codes are dead as a *view* refusal;
/// `certifiedTrueCopy` survives elsewhere in the backend as the unrelated third-party
/// access feature. So the mechanism below is deliberately code-generic (it reads
/// `FailureCopy.of` and `QFailure.recovery`, never a hardcoded CTC string), and the tests
/// exercise the one refusal the server can actually send plus a generic transient one —
/// not the two dead codes, which `wn232_view_refusal_test.dart` already covers at the
/// mapper level and which would misrepresent the server as still gating on CTC today.
///
/// **Why route-level tests for the fetch, when the first PAL-20 commit deliberately
/// stayed at the screen level for the file-write plumbing.** That plumbing was pre-existing
/// and unchanged; the caching this file adds — one fetch shared by the automatic prefetch
/// and every tap — is genuinely new, so it is exercised here with `PathProviderPlatform`
/// faked to a temp directory.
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
    tempRoot = await Directory.systemTemp.createTemp('pal20-notarized');
    PathProviderPlatform.instance = _FakePathProvider(tempRoot);
  });

  tearDown(() async {
    if (tempRoot.existsSync()) await tempRoot.delete(recursive: true);
  });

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
      // Share isn't exercised by every test, but a real `PlatformShareSheet` would hit a
      // platform channel this environment has none of — always fake it.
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

  /// Gives whatever real file I/O the completion prefetch just started a genuine moment
  /// of wall-clock time to finish, then lets Flutter pick up the `setState` that follows
  /// it. See `enterCompletion`'s note for why this is necessary at all.
  Future<void> settleRealWork(WidgetTester tester) async {
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 100)),
    );
    await tester.pump();
    await tester.pumpAndSettle();
  }

  /// Drives a harness straight to "ended, complete and sealed" — every test below starts
  /// from here and then varies what the PDF fetch itself does.
  ///
  /// **`pumpWidget` runs inside `runAsync`, and that is load-bearing, not incidental.**
  /// `AutomatedTestWidgetsFlutterBinding` fakes `Timer`/microtask delivery for whatever
  /// zone is active when a listener subscribes; `_videoRoom.changes.listen(...)` and the
  /// signing socket's listener both subscribe during `initState`, so if `pumpWidget` runs
  /// in the test's ordinary (fake) zone, every callback that listener ever fires —
  /// including, three calls later, the real `dart:io` write inside
  /// `_fetchNotarizedFile` — is bound to that same fake zone and its `Future` never
  /// resolves; `pumpAndSettle` returns having genuinely waited forever for nothing,
  /// because Flutter's own frame scheduler sees no pending frame to wait for. Proved by
  /// direct experiment before writing this: the identical write hung under a bare
  /// `pumpWidget`, and completed in milliseconds once `pumpWidget` itself moved inside
  /// `runAsync`. `settleRealWork` (above) is what lets the *later* real I/O this triggers
  /// actually elapse in wall-clock time once that binding is in place.
  Future<void> enterCompletion(
    WidgetTester tester, {
    required _StreamingVideo video,
    required _FeedEvents events,
    required IenSigningClient signingClient,
  }) async {
    await tester.runAsync(() async {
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
    });
    await tester.pumpAndSettle();
    video.emit(const VideoRoomState(phase: VideoPhase.disconnected));
    await settleRealWork(tester);
  }

  testWidgets(
    '(a) the fetched bytes are cached — enabled controls, one fetch for the '
    'prefetch and every tap after it',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final _StreamingVideo video = _StreamingVideo();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      final _FakeSigningClient signingClient = _FakeSigningClient(
        roster: completeRoster(notarizedPdfReady: true),
      );
      await enterCompletion(
        tester,
        video: video,
        events: events,
        signingClient: signingClient,
      );
      await tester.pumpAndSettle();

      expect(find.text(l10n.delCompletedTitle), findsOneWidget);
      expect(
        signingClient.pdfCalls,
        1,
        reason: 'entering completion prefetches once, on its own',
      );

      final QButton download = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.delDownload),
      );
      final QButton share = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.delShare),
      );
      expect(download.onPressed, isNotNull);
      expect(share.onPressed, isNotNull);

      await tester.tap(find.text(l10n.delDownload));
      await tester.pumpAndSettle();
      expect(
        signingClient.pdfCalls,
        1,
        reason: 'Download reuses the prefetched bytes — no second network read',
      );

      await tester.tap(find.text(l10n.delShare));
      await tester.pumpAndSettle();
      expect(
        signingClient.pdfCalls,
        1,
        reason: 'Share reuses the same cached file Download just used',
      );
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

  testWidgets('the seal arriving after the call ends swaps the screen to completion, '
      'and then fetches', (WidgetTester tester) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final _StreamingVideo video = _StreamingVideo();
    final _FeedEvents events = _FeedEvents();
    addTearDown(video.dispose);
    addTearDown(events.shutDown);

    final _FakeSigningClient signingClient = _FakeSigningClient(
      roster: completeRoster(notarizedPdfReady: false),
    );
    await enterCompletion(
      tester,
      video: video,
      events: events,
      signingClient: signingClient,
    );
    await tester.pumpAndSettle();

    expect(
      find.text(l10n.vidEndedTitle),
      findsOneWidget,
      reason: 'the act is complete but the notary\'s seal has not landed yet',
    );
    expect(find.text(l10n.delCompletedTitle), findsNothing);
    expect(signingClient.pdfCalls, 0, reason: 'nothing to fetch yet');

    // The server seals the PDF and the gateway nudges the client — the same
    // `signingChanged` listener the route already had, still live because the widget
    // was never disposed (leaving the screen would drop it, staying on it does not).
    signingClient.roster = completeRoster(notarizedPdfReady: true);
    events.feed.add(SessionEvent.signingChanged);
    await settleRealWork(tester);

    expect(
      find.text(l10n.delCompletedTitle),
      findsOneWidget,
      reason:
          'no new poller was added — this is the existing '
          'signingChanged -> _refreshSigning path, still subscribed after the call ended',
    );
    expect(find.text(l10n.vidEndedTitle), findsNothing);
    expect(
      signingClient.pdfCalls,
      1,
      reason: 'the flip to notarizedPdfReady triggers the one prefetch',
    );
  });

  testWidgets(
    '(e) while the fetch is in flight, both controls are unavailable with a '
    'fetching reason',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final _StreamingVideo video = _StreamingVideo();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      final Completer<List<int>> pdf = Completer<List<int>>();
      final _FakeSigningClient signingClient = _FakeSigningClient(
        roster: completeRoster(notarizedPdfReady: true),
        pdfResult: () => pdf.future,
      );
      await enterCompletion(
        tester,
        video: video,
        events: events,
        signingClient: signingClient,
      );
      // `enterCompletion` already settled real work once; the prefetch it started is
      // still pending because `pdf` (above) has not been completed yet, so the screen
      // is caught mid-fetch — exactly the state under test.

      expect(find.text(l10n.delCompletedTitle), findsOneWidget);
      expect(find.text(l10n.vidDocumentPreparing), findsWidgets);

      final QButton download = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.delDownload),
      );
      final QButton share = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.delShare),
      );
      final QButton view = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.delViewDocument),
      );
      expect(download.onPressed, isNull);
      expect(share.onPressed, isNull);
      expect(view.onPressed, isNull);

      pdf.complete(const <int>[1, 2, 3]);
      await settleRealWork(tester);
      expect(
        tester
            .widget<QButton>(find.widgetWithText(QButton, l10n.delDownload))
            .onPressed,
        isNotNull,
      );
    },
  );

  testWidgets(
    '(b) session_fee_payment_required refuses the fetch, names why, and '
    'offers no retry',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final _StreamingVideo video = _StreamingVideo();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      final _FakeSigningClient signingClient = _FakeSigningClient(
        roster: completeRoster(notarizedPdfReady: true),
        pdfResult: () async => throw FailureMapper.of(
          FailureKind.forbidden,
          serverCode: 'session_fee_payment_required',
        ),
      );
      await enterCompletion(
        tester,
        video: video,
        events: events,
        signingClient: signingClient,
      );
      await tester.pumpAndSettle();

      expect(find.text(l10n.delCompletedTitle), findsOneWidget);
      expect(
        find.text(l10n.vidDocSessionFeeRequired),
        findsWidgets,
        reason: 'the same catalogue copy WN-232 approved for this refusal',
      );

      final QButton download = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.delDownload),
      );
      expect(download.onPressed, isNull);
      expect(
        find.text(l10n.shellRetryAction),
        findsNothing,
        reason:
            'FailureKind.forbidden maps to FailureRecovery.contactSupport — '
            'asking again gets the identical refusal',
      );
    },
  );

  testWidgets('(d) a retryable failure offers retry, and retrying fetches again', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final _StreamingVideo video = _StreamingVideo();
    final _FeedEvents events = _FeedEvents();
    addTearDown(video.dispose);
    addTearDown(events.shutDown);

    bool shouldFail = true;
    final _FakeSigningClient signingClient = _FakeSigningClient(
      roster: completeRoster(notarizedPdfReady: true),
      pdfResult: () async {
        if (shouldFail) {
          throw DioException(
            requestOptions: RequestOptions(path: '/notarized-pdf'),
            type: DioExceptionType.connectionTimeout,
          );
        }
        return const <int>[1, 2, 3];
      },
    );
    await enterCompletion(
      tester,
      video: video,
      events: events,
      signingClient: signingClient,
    );
    await tester.pumpAndSettle();

    expect(signingClient.pdfCalls, 1);
    expect(
      tester
          .widget<QButton>(find.widgetWithText(QButton, l10n.delDownload))
          .onPressed,
      isNull,
    );
    expect(find.text(l10n.shellRetryAction), findsOneWidget);

    shouldFail = false;
    // The tap itself, not only the wait after it, needs the real zone: `onPressed` is
    // an ordinary closure, bound to whatever zone is current when Flutter actually
    // invokes it — the fake one, if `tap` is called from plain test code — unlike the
    // stream listeners `enterCompletion`'s note covers, which bind their zone once, at
    // `initState`, regardless of where the event that fires them comes from.
    await tester.runAsync(() => tester.tap(find.text(l10n.shellRetryAction)));
    await settleRealWork(tester);

    expect(
      signingClient.pdfCalls,
      2,
      reason: 'retry asks the server again, exactly once',
    );
    expect(
      tester
          .widget<QButton>(find.widgetWithText(QButton, l10n.delDownload))
          .onPressed,
      isNotNull,
    );
    expect(find.text(l10n.shellRetryAction), findsNothing);
  });
}

/// Fakes `getApplicationDocumentsDirectory()` onto a temp folder, so the completion
/// prefetch and every tap can genuinely write and re-read the sealed PDF (`PAL-20`).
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
/// ends" can move the server's answer while the screen is already up. `pdfResult`, when
/// set, replaces the default success so a test can make the fetch fail, hang, or fail
/// once and then succeed (`PAL-20`).
class _FakeSigningClient implements IenSigningClient {
  _FakeSigningClient({required this.roster, this.pdfResult});
  MeetingDocumentSigners roster;
  final Future<List<int>> Function()? pdfResult;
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
    return pdfResult != null ? await pdfResult!() : const <int>[1, 2, 3];
  }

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
