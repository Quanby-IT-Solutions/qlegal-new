import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';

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
import 'package:mobile/services/api/api_client.dart';

/// MUL-10 (PAL-102): the ENP's document panel and the signer's queue agree.
///
/// The ENP opens their panel in a two-document session, chooses a document there, and the
/// route is refreshed the way production refreshes it. The panel's rosters are read through
/// the session's own signing client, so a fake that counts those reads is the one store.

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

const String _me = 'notary@example.com';

/// The server, counting every read the route makes of it.
class _Server
    implements IenSigningClient, EnbSigningClient, IenAttestationClient {
  final Map<String, MeetingDocumentSigners> rosters =
      <String, MeetingDocumentSigners>{};

  /// Every roster read, as `doc` or `doc+sync` when it asked for a provider sync.
  final List<String> rosterReads = <String>[];
  final List<String> statementReads = <String>[];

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
      const UserProfile(id: 'u-notary', name: 'Atty. Reyes', email: _me);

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

/// One document's roster. The principal has signed; the notary (this ENP) is [notary].
/// [complete] has both signed.
MeetingDocumentSigners _roster({
  String notary = 'current',
  bool complete = false,
}) => MeetingDocumentSigners.fromJson(<String, Object?>{
  'signers': <Object?>[
    <String, Object?>{
      'userId': 'u-client',
      'email': 'client@example.com',
      'displayName': 'Ana Cruz',
      'role': 'principal',
      'sequence': 1,
      'status': 'signed',
    },
    <String, Object?>{
      'userId': 'u-notary',
      'email': _me,
      'displayName': 'Atty. Reyes',
      'role': 'notary',
      'sequence': 2,
      'status': complete ? 'signed' : notary,
    },
  ],
  'signedCount': complete ? 2 : 1,
  'totalCount': 2,
  'completed': complete,
  'plotCompletedAt': '2026-01-01T00:00:00.000Z',
  'doconchainProjectUuid': 'project',
});

void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  late _Server server;
  late _Events events;
  late Directory temp;
  late List<String> dioPaths;

  setUp(() {
    server = _Server();
    events = _Events();
    dioPaths = <String>[];
    temp = Directory.systemTemp.createTempSync('mul10');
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

  /// The ENP in a connected two-document session.
  Future<void> pumpSession(WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    // What the panel reads for itself: the documents and their preparation, never a roster.
    final Dio dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (RequestOptions o, RequestInterceptorHandler h) {
            dioPaths.add(o.path);
            h.resolve(
              Response<Object?>(
                requestOptions: o,
                data: o.path.endsWith('/attachments')
                    ? <Object?>[
                        <String, Object?>{
                          'fileObjectId': 'file-1',
                          'documentName': 'Deed of Sale',
                        },
                        <String, Object?>{
                          'fileObjectId': 'file-2',
                          'documentName': 'Affidavit of Loss',
                        },
                      ]
                    : <String, Object?>{},
              ),
            );
          },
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
              displayName: 'Atty. Reyes',
              participantRole: 'enp',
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

  Future<void> tearDownRoute(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 1));
  }

  /// Opens the ENP's panel and chooses document [position]'s signing status.
  Future<void> chooseInPanel(WidgetTester tester, int position) async {
    await tester.tap(find.byKey(const Key('session-enp-documents')));
    await settle(tester);
    final Finder open = find.text('Open signing status');
    expect(open, findsNWidgets(2));
    await tester.ensureVisible(open.at(position - 1));
    await tester.tap(open.at(position - 1));
    await settle(tester);
  }

  testWidgets('MUL10-T01 — the panel draws the session\'s rosters, read through '
      'the session\'s own client', (WidgetTester tester) async {
    server.rosters['file-1'] = _roster();
    server.rosters['file-2'] = _roster(complete: true);
    await pumpSession(tester);
    server.rosterReads.clear();

    await tester.tap(find.byKey(const Key('session-enp-documents')));
    await settle(tester);

    // Reconciled with the provider, as the panel always read them, and through one client.
    expect(server.rosterReads, <String>['file-1+sync', 'file-2+sync']);
    expect(dioPaths.where((String p) => p.endsWith('/signers')), isEmpty);
    // And what it draws is that roster: document 2 is complete, document 1 is not.
    expect(find.text('Signing complete'), findsOneWidget);
    expect(find.text('Signature fields saved'), findsOneWidget);
    expect(find.text('Atty. Reyes · Notary · Current'), findsOneWidget);
    await tearDownRoute(tester);
  });

  testWidgets('MUL10-T02 — a finished document the ENP chose stays on screen '
      'through a refresh', (WidgetTester tester) async {
    // Document 1 still waits on the ENP, so the queue on its own would prefer it.
    server.rosters['file-1'] = _roster();
    server.rosters['file-2'] = _roster(complete: true);
    await pumpSession(tester);
    expect(find.text(l10n.vidDocsQueueTitle(1, 2)), findsOneWidget);

    await chooseInPanel(tester, 2);
    expect(find.text(l10n.vidDocsQueueTitle(2, 2)), findsOneWidget);

    events.feed.add(SessionEvent.signingChanged);
    await settle(tester);
    expect(
      find.text(l10n.vidDocsQueueTitle(2, 2)),
      findsOneWidget,
      reason: 'the queue must not take the ENP\'s choice back',
    );
    await tearDownRoute(tester);
  });

  testWidgets('MUL10-T03 — choosing a row on the card afterwards is an ordinary '
      'selection again', (WidgetTester tester) async {
    server.rosters['file-1'] = _roster();
    server.rosters['file-2'] = _roster(complete: true);
    await pumpSession(tester);
    await chooseInPanel(tester, 2);

    // Back to document 1 from the card, then over to the finished one from the card.
    await tester.tap(find.byKey(const Key('session-document-1')));
    await settle(tester);
    await tester.tap(find.byKey(const Key('session-document-2')));
    await settle(tester);
    events.feed.add(SessionEvent.signingChanged);
    await settle(tester);

    // The card is the client's control too, and its rule is unchanged: a finished
    // document yields to the one still owed.
    expect(find.text(l10n.vidDocsQueueTitle(1, 2)), findsOneWidget);
    await tearDownRoute(tester);
  });
}
