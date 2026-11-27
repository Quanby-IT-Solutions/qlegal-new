import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/http_session_runtime.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/data/socket_session_events.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';

/// MUL-8 (PAL-100): what one `signingChanged` event costs.
///
/// The route re-reads a roster and a statement per document on every signing event, and
/// the server sends several events per signature. These count the reads a fake server
/// answers, holding the book-phase read (the last of a pass) open so events can land while
/// a pass is still in flight, the way a burst does on a slow connection.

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

/// The server, counting every read the route makes of it.
class _Server
    implements IenSigningClient, EnbSigningClient, IenAttestationClient {
  final Map<String, MeetingDocumentSigners> rosters =
      <String, MeetingDocumentSigners>{};

  /// Every roster read, as `doc` or `doc+sync` when it asked for a provider sync.
  final List<String> rosterReads = <String>[];
  final List<String> statementReads = <String>[];

  /// While set, the book-phase read waits on it: a pass is held in flight.
  Completer<void>? hold;

  @override
  Future<MeetingDocumentSigners> signers({
    required String meetingId,
    required String documentId,
    bool awaitProviderSync = false,
  }) async {
    rosterReads.add(awaitProviderSync ? '$documentId+sync' : documentId);
    return rosters[documentId]!;
  }

  @override
  Future<SignerAttestation> read({
    required String appointmentId,
    required String documentFileId,
  }) async {
    statementReads.add(documentFileId);
    return const SignerAttestation.notRequired();
  }

  @override
  Future<EnbSigningStatus> status(String meetingId) async {
    await hold?.future;
    return const EnbSigningStatus.notStarted();
  }

  @override
  Future<String> openSigningLink({
    required String meetingId,
    required String documentId,
    required String email,
  }) async => throw StateError('no signing provider in a test');

  @override
  Future<List<int>> notarizedPdf({
    required String meetingId,
    required String documentId,
  }) async => <int>[0x25, 0x50, 0x44, 0x46];

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Reader implements IenSigningReader {
  @override
  Future<AppointmentSigning> read(String appointmentId) async =>
      const AppointmentSigning(
        isActive: true,
        notarisationType: 'acknowledgment',
        sessionMode: 'remote',
        documents: <SigningDocument>[
          SigningDocument(fileObjectId: 'file-1', name: 'Deed of Sale'),
          SigningDocument(fileObjectId: 'file-2', name: 'Affidavit of Loss'),
        ],
      );
}

class _Profile implements ProfileClient {
  @override
  Future<UserProfile> me() async =>
      const UserProfile(id: 'u-me', name: 'Ana Cruz', email: _me);

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Paths extends PathProviderPlatform {
  _Paths(this.root);
  final String root;
  @override
  Future<String?> getApplicationDocumentsPath() async => root;
  @override
  Future<String?> getTemporaryPath() async => root;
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

/// One document's roster. The notary has signed; this signer's own row is [me]. With
/// [sealed], the act is complete and its notarised PDF is ready.
MeetingDocumentSigners _roster({String me = 'current', bool sealed = false}) =>
    MeetingDocumentSigners.fromJson(<String, Object?>{
      'signers': <Object?>[
        <String, Object?>{
          'userId': 'u-notary',
          'email': 'notary@example.com',
          'displayName': 'Atty. Reyes',
          'role': 'notary',
          'sequence': 1,
          'status': 'signed',
        },
        <String, Object?>{
          'userId': 'u-me',
          'email': _me,
          'displayName': 'Ana Cruz',
          'role': 'principal',
          'sequence': 2,
          'status': sealed ? 'signed' : me,
        },
      ],
      'signedCount': sealed || me == 'signed' ? 2 : 1,
      'totalCount': 2,
      'completed': sealed,
      'plotCompletedAt': '2026-01-01T00:00:00.000Z',
      'notarizedPdfReady': sealed,
    });

void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  late _Server server;
  late _Events events;
  late Directory temp;

  setUp(() {
    server = _Server();
    events = _Events();
    temp = Directory.systemTemp.createTempSync('mul8');
    PathProviderPlatform.instance = _Paths(temp.path);
  });
  tearDown(() => temp.deleteSync(recursive: true));

  Future<void> settle(WidgetTester tester) async {
    for (int i = 0; i < 8; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pump(const Duration(milliseconds: 20));
    }
  }

  /// A connected two-document session, with the counters cleared after entry.
  Future<void> pumpSession(WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 1600);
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
          ienAttestationClientProvider.overrideWithValue(server),
          enbSigningClientProvider.overrideWithValue(server),
          profileClientProvider.overrideWithValue(_Profile()),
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
    server.rosterReads.clear();
    server.statementReads.clear();
  }

  Future<void> tearDownRoute(WidgetTester tester) async {
    if (server.hold?.isCompleted == false) server.hold!.complete();
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 1));
  }

  /// The gateway's nudge, delivered without waiting for anything it starts.
  Future<void> nudge(WidgetTester tester) async {
    events.feed.add(SessionEvent.signingChanged);
    await tester.pump();
  }

  testWidgets('MUL8-T01 — a burst of five events while a refresh is in flight '
      'costs two passes, not five', (WidgetTester tester) async {
    server.rosters['file-1'] = _roster();
    server.rosters['file-2'] = _roster(me: 'pending');
    await pumpSession(tester);

    server.hold = Completer<void>();
    for (int i = 0; i < 5; i++) {
      await nudge(tester);
    }
    server.hold!.complete();
    await settle(tester);

    // The pass in flight, then one more for everything that arrived during it: two
    // documents each, where one pass per event would have read ten.
    expect(server.rosterReads, <String>[
      'file-1',
      'file-2',
      'file-1',
      'file-2',
    ]);
    expect(server.statementReads, hasLength(4));
    await tearDownRoute(tester);
  });

  testWidgets('MUL8-T02 — a sealed document is not re-read; the open one is', (
    WidgetTester tester,
  ) async {
    server.rosters['file-1'] = _roster(sealed: true);
    server.rosters['file-2'] = _roster();
    await pumpSession(tester);

    await nudge(tester);
    await settle(tester);

    expect(server.rosterReads, <String>['file-2']);
    expect(server.statementReads, <String>['file-2']);
    await tearDownRoute(tester);
  });

  testWidgets('MUL8-T03 — a change that lands during a pass is still picked up '
      'by the pass after it', (WidgetTester tester) async {
    server.rosters['file-1'] = _roster(me: 'signed');
    server.rosters['file-2'] = _roster();
    await pumpSession(tester);
    expect(
      find.descendant(
        of: find.byKey(const Key('session-document-2')),
        matching: find.text(l10n.vidDocsStateSigned),
      ),
      findsNothing,
    );

    server.hold = Completer<void>();
    await nudge(tester);
    // The pass in flight has already read document 2; it signs now.
    expect(server.rosterReads, contains('file-2'));
    server.rosters['file-2'] = _roster(me: 'signed');
    await nudge(tester);
    server.hold!.complete();
    await settle(tester);

    expect(
      find.descendant(
        of: find.byKey(const Key('session-document-2')),
        matching: find.text(l10n.vidDocsStateSigned),
      ),
      findsOneWidget,
    );
    await tearDownRoute(tester);
  });

  testWidgets('MUL8-T04 — a provider sync asked for during a pass rides on the '
      'next one, once per document', (WidgetTester tester) async {
    server.rosters['file-1'] = _roster();
    server.rosters['file-2'] = _roster(me: 'pending');
    await pumpSession(tester);

    // The signing sheet opens (on a refusal, since a test has no provider page).
    await tester.tap(find.byKey(const Key('session-sign-action')));
    await settle(tester);
    server.rosterReads.clear();

    server.hold = Completer<void>();
    await nudge(tester);
    // The signer closes the provider's page while that pass is in flight.
    tester
        .widget<SessionSigningSheet>(find.byType(SessionSigningSheet))
        .onOutcome(SigningOutcome.declined);
    await tester.pump();
    server.hold!.complete();
    await settle(tester);

    expect(server.rosterReads, <String>[
      'file-1',
      'file-2',
      'file-1+sync',
      'file-2+sync',
    ]);
    await tearDownRoute(tester);
  });
}
