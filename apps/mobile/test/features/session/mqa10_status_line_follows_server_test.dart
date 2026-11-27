import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
// The plugin's platform seam: the signing sheet's WebView, faked as in the plotter test.
// ignore: depend_on_referenced_packages
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';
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
import 'package:mobile/services/api/api_client.dart';

/// MQA-10, 2026-11-02: the room's status line follows the server after a notice.
///
/// `wn294_multiple_documents_test.dart` covers the reader, the queue and the card as pure
/// parts. What it cannot reach is the route's own selection logic (`_syncSelection`,
/// `_selectDocument`, `_documentRows`) and the transitions between them, so these tests
/// mount [NotarialSessionRoute] with a fake signing client whose rosters the test moves,
/// and nudge the route the way production does: a `signingChanged` socket event.

class _Runtime implements SessionRuntime {
  @override
  Future<RemoteSessionState> state(String sessionRoomId) async =>
      RemoteSessionState(id: sessionRoomId, status: RemoteSessionStatus.active);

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

class _Events extends SocketSessionEvents {
  _Events() : super(readHeaders: () async => const <String, String>{});

  final StreamController<SessionEvent> feed =
      StreamController<SessionEvent>.broadcast();

  @override
  Stream<SessionEvent> get events => feed.stream;
}

const String _me = 'me@example.com';

/// The server, as far as signing is concerned: the test moves [roster].
class _Server implements IenSigningClient, EnbSigningClient {
  MeetingDocumentSigners roster = _roster(me: 'current', notary: 'pending');

  @override
  Future<MeetingDocumentSigners> signers({
    required String meetingId,
    required String documentId,
    bool awaitProviderSync = false,
  }) async => roster;

  @override
  Future<EnbSigningStatus> status(String meetingId) async =>
      const EnbSigningStatus.notStarted();

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// The client signs first and the notary last, as on stg-qlegal 11/2.
MeetingDocumentSigners _roster({required String me, required String notary}) =>
    MeetingDocumentSigners.fromJson(<String, Object?>{
      'signers': <Object?>[
        <String, Object?>{
          'userId': 'u-me',
          'email': _me,
          'displayName': 'Ana Cruz',
          'role': 'principal',
          'sequence': 1,
          'status': me,
        },
        <String, Object?>{
          'userId': 'u-notary',
          'email': 'notary@example.com',
          'displayName': 'Atty. Reyes',
          'role': 'notary',
          'sequence': 2,
          'status': notary,
        },
      ],
      'signedCount': (me == 'signed' ? 1 : 0) + (notary == 'signed' ? 1 : 0),
      'totalCount': 2,
      'completed': me == 'signed' && notary == 'signed',
      'plotCompletedAt': '2026-01-01T00:00:00.000Z',
    });

class _Reader implements IenSigningReader {
  @override
  Future<AppointmentSigning> read(String appointmentId) async =>
      const AppointmentSigning(
        isActive: true,
        notarisationType: 'acknowledgment',
        sessionMode: 'remote',
        documents: <SigningDocument>[
          SigningDocument(fileObjectId: 'file-1', name: 'Deed of Sale'),
        ],
      );
}

/// Nothing to acknowledge: the statement is not what these tests are about.
class _Attestation implements IenAttestationClient {
  @override
  Future<SignerAttestation> read({
    required String appointmentId,
    required String documentFileId,
  }) async => const SignerAttestation.notRequired();

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Profile implements ProfileClient {
  @override
  Future<UserProfile> me() async =>
      const UserProfile(id: 'u-me', name: 'Ana Cruz', email: _me);

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

const VideoParticipant _self = VideoParticipant(
  identity: 'client',
  name: 'Ana',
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

void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  late _Server server;
  late _Events events;
  late _WebPlatform web;

  setUp(() {
    server = _Server();
    events = _Events();
    web = _WebPlatform();
    WebViewPlatform.instance = web;
  });

  Future<void> settle(WidgetTester tester) async {
    for (int i = 0; i < 6; i++) {
      await tester.pump();
    }
  }

  Future<void> pumpRoute(WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 1400);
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
          sessionEventsProvider.overrideWithValue(events),
          ienSigningReaderProvider.overrideWithValue(_Reader()),
          ienSigningClientProvider.overrideWithValue(server),
          ienAttestationClientProvider.overrideWithValue(_Attestation()),
          enbSigningClientProvider.overrideWithValue(server),
          profileClientProvider.overrideWithValue(_Profile()),
          qsignPagesProvider.overrideWithValue(
            QsignPages(Uri.parse('https://app.example')),
          ),
          qsignSessionCookieProvider.overrideWithValue((Uri _) => null),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: const NotarialSessionRoute(
            appointmentId: 'appt-1',
            ticket: JoinTicket(
              token: 'jwt',
              livekitUrl: 'wss://example.test',
              roomName: 'room',
              sessionRoomId: 'session',
              displayName: 'Ana',
              participantRole: 'client',
            ),
          ),
        ),
      ),
    );
    await settle(tester);
    video.emit(
      const VideoRoomState(
        phase: VideoPhase.connected,
        participants: <VideoParticipant>[_self, _notary],
        hasSeenAnyone: true,
      ),
    );
    await settle(tester);
  }

  /// The server changed its answers; tell the route the way the gateway does.
  Future<void> signingChanged(WidgetTester tester) async {
    events.feed.add(SessionEvent.signingChanged);
    await settle(tester);
  }

  Future<void> tearDownRoute(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 1));
  }

  testWidgets(
    'after "your signature is recorded", the line moves on when the notary signs',
    (WidgetTester tester) async {
      // stg-qlegal 2026-11-02, appointment d46e9641: the notary signed and the act was
      // complete on web, while the phone kept "The next signer can go ahead." The notice
      // set after the client's own signature outranked every later stage.
      await pumpRoute(tester);
      await tester.tap(find.byKey(const Key('session-sign-action')));
      await settle(tester);
      expect(find.byKey(const Key('embedded-webview')), findsOneWidget);

      // The client finishes on the QSIGN page; its fallback navigation closes the
      // sheet and the room asks the server, which now has the client's signature.
      server.roster = _roster(me: 'signed', notary: 'current');
      web.navigation.urlChange!(
        const UrlChange(url: 'https://app.example/appointments/appt-1/meeting'),
      );
      await settle(tester);
      expect(find.byKey(const Key('embedded-webview')), findsNothing);
      expect(find.text(l10n.vidSignRecorded), findsOneWidget);

      // The notary signs. Nothing but the server and its nudge changes.
      server.roster = _roster(me: 'signed', notary: 'signed');
      await signingChanged(tester);
      expect(find.text(l10n.vidSignRecorded), findsNothing);

      await tearDownRoute(tester);
    },
  );

  testWidgets('the last signer is not told the next signer can go ahead', (
    WidgetTester tester,
  ) async {
    // MQA-10, iOS 11/3: the notary signed last and read "The next signer can go ahead."
    // while the client's screen already said everyone had signed.
    await pumpRoute(tester);
    server.roster = _roster(me: 'current', notary: 'signed');
    await signingChanged(tester);
    await tester.tap(find.byKey(const Key('session-sign-action')));
    await settle(tester);

    server.roster = _roster(me: 'signed', notary: 'signed');
    web.navigation.urlChange!(
      const UrlChange(url: 'https://app.example/appointments/appt-1/meeting'),
    );
    await settle(tester);
    expect(find.text(l10n.vidSignRecorded), findsNothing);
    expect(find.text(l10n.vidSignRecordedLast), findsOneWidget);

    await tearDownRoute(tester);
  });
}

class _WebPlatform extends WebViewPlatform {
  final controller = _Controller();
  final navigation = _Navigation();
  @override
  PlatformWebViewController createPlatformWebViewController(
    PlatformWebViewControllerCreationParams params,
  ) => controller;
  @override
  PlatformNavigationDelegate createPlatformNavigationDelegate(
    PlatformNavigationDelegateCreationParams params,
  ) => navigation;
  @override
  PlatformWebViewWidget createPlatformWebViewWidget(
    PlatformWebViewWidgetCreationParams params,
  ) => _WebWidget(params);
}

class _Controller extends PlatformWebViewController {
  _Controller()
    : super.implementation(const PlatformWebViewControllerCreationParams());
  String? agent;
  bool? zoom;
  Completer<void>? userAgentReady;
  final loads = <LoadRequestParams>[];
  final scripts = <String>[];
  JavaScriptChannelParams? channel;
  @override
  Future<void> addJavaScriptChannel(JavaScriptChannelParams params) async {
    channel = params;
  }

  @override
  Future<void> runJavaScript(String script) async {
    scripts.add(script);
  }

  @override
  Future<void> setUserAgent(String? userAgent) async {
    agent = userAgent;
    await userAgentReady?.future;
  }

  @override
  Future<void> enableZoom(bool enabled) async {
    zoom = enabled;
  }

  @override
  Future<void> setJavaScriptMode(JavaScriptMode mode) async {}
  @override
  Future<void> setPlatformNavigationDelegate(
    PlatformNavigationDelegate handler,
  ) async {}
  @override
  Future<void> loadRequest(LoadRequestParams params) async {
    loads.add(params);
  }
}

class _Navigation extends PlatformNavigationDelegate {
  _Navigation()
    : super.implementation(const PlatformNavigationDelegateCreationParams());
  PageEventCallback? pageFinished;
  @override
  Future<void> setOnPageFinished(PageEventCallback callback) async {
    pageFinished = callback;
  }

  NavigationRequestCallback? navigate;
  void Function(UrlChange)? urlChange;
  @override
  Future<void> setOnNavigationRequest(
    NavigationRequestCallback callback,
  ) async {
    navigate = callback;
  }

  @override
  Future<void> setOnUrlChange(void Function(UrlChange) callback) async {
    urlChange = callback;
  }

  @override
  Future<void> setOnWebResourceError(WebResourceErrorCallback callback) async {}
}

class _WebWidget extends PlatformWebViewWidget {
  _WebWidget(super.params) : super.implementation();
  @override
  Widget build(BuildContext context) =>
      const SizedBox(key: Key('embedded-webview'));
}
