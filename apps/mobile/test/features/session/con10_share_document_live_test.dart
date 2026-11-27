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
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';

/// CON-10 (PAL-60): the lawyer sees the client's shared document live.
///
/// The server emits `appointments:meeting-document-added` to the ENP after a principal
/// upload (`linkPrincipalMeetingDocument`). The route must act on it only for its own
/// appointment, and both places the lawyer reads documents must pick it up: the session
/// documents panel and the consultation documents sheet.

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
  final StreamController<String> added = StreamController<String>.broadcast();

  @override
  Stream<String> get documentAdded => added.stream;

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

/// A socket that never touches a network, so a test can deliver an event as the gateway would.
class _FakeSocket implements io.Socket {
  final Map<String, void Function(Object?)> handlers =
      <String, void Function(Object?)>{};

  @override
  bool connected = false;

  void deliver(String event, Object? data) => handlers[event]?.call(data);

  @override
  Function() on(String event, dynamic Function(dynamic) handler) {
    handlers[event] = (Object? data) => handler(data);
    return () {};
  }

  @override
  io.Socket connect() {
    connected = true;
    return this;
  }

  @override
  void emit(String event, [dynamic data]) {}

  @override
  void dispose() {}

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

void main() {
  late _Server server;
  late _Events events;
  late Directory temp;
  late List<String> attachmentReads;
  late List<Map<String, Object?>> attachments;

  setUp(() {
    server = _Server();
    events = _Events();
    attachmentReads = <String>[];
    attachments = <Map<String, Object?>>[
      <String, Object?>{
        'fileObjectId': 'file-1',
        'documentName': 'Deed of Sale',
      },
    ];
    temp = Directory.systemTemp.createTempSync('con10');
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

  /// The lawyer in a connected session of [purpose].
  Future<void> pumpEnp(WidgetTester tester, {required String purpose}) async {
    tester.view.physicalSize = const Size(390, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final Dio dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (RequestOptions o, RequestInterceptorHandler h) {
            final Object? data;
            if (o.path.endsWith('/attachments')) {
              attachmentReads.add(o.path);
              data = attachments;
            } else if (o.path.endsWith('/appointments/appt-1')) {
              data = <String, Object?>{
                'id': 'appt-1',
                'status': 'in_session',
                'appointmentPurpose': purpose,
              };
            } else {
              data = <String, Object?>{};
            }
            h.resolve(Response<Object?>(requestOptions: o, data: data));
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

  group('CON10-T09: the socket says which appointment got a document', () {
    test('the event carries its appointment id out of the gateway', () async {
      late _FakeSocket socket;
      final SocketSessionEvents live = SocketSessionEvents(
        readHeaders: () async => const <String, String>{
          'Authorization': 'Bearer tok',
        },
        connect: (String url, Map<String, Object?> options) =>
            socket = _FakeSocket(),
      );
      final List<String> heard = <String>[];
      final StreamSubscription<String> sub = live.documentAdded.listen(
        heard.add,
      );
      await live.connect('room-1');

      socket.deliver(LiveEvents.meetingDocumentAdded, <String, Object?>{
        'appointmentId': 'appt-1',
        'fileObjectId': 'f',
        'uploadedByUserId': 'u',
      });
      // A payload with no appointment is not a nudge for anyone.
      socket.deliver(LiveEvents.meetingDocumentAdded, <String, Object?>{});
      socket.deliver(LiveEvents.meetingDocumentAdded, 'nonsense');
      await Future<void>.delayed(Duration.zero);

      expect(
        LiveEvents.meetingDocumentAdded,
        'appointments:meeting-document-added',
      );
      expect(heard, <String>['appt-1']);
      await sub.cancel();
      await live.dispose();
    });
  });

  testWidgets(
    'CON10-T10: an open lawyer panel re-reads its documents when the '
    'client shares one for this appointment, and ignores another appointment\'s',
    (WidgetTester tester) async {
      server.rosters['file-1'] = _roster();
      server.rosters['file-2'] = _roster();
      await pumpEnp(tester, purpose: 'notarization');
      await tester.tap(find.byKey(const Key('session-enp-documents')));
      await settle(tester);
      expect(find.text('Open signing status'), findsOneWidget);
      final int before = attachmentReads.length;

      // Another appointment's document: nothing is read.
      events.added.add('appt-other');
      await settle(tester);
      expect(attachmentReads.length, before);

      // This appointment's: the list is read again and the new document is drawn.
      attachments.add(<String, Object?>{
        'fileObjectId': 'file-2',
        'documentName': 'Client lease',
      });
      events.added.add('appt-1');
      await settle(tester);
      expect(attachmentReads.length, greaterThan(before));
      expect(find.text('Open signing status'), findsNWidgets(2));
      await tearDownRoute(tester);
    },
  );

  testWidgets('CON10-T11: a consultation lawyer\'s documents sheet gains the '
      'client\'s document live, and has no share action', (
    WidgetTester tester,
  ) async {
    await pumpEnp(tester, purpose: 'consultation');
    final Finder button = find.byKey(
      const Key('session-consultation-documents'),
    );
    await tester.ensureVisible(button);
    await tester.pump();
    await tester.tap(button);
    await settle(tester);
    expect(find.text('Share a document'), findsNothing);
    expect(
      find.text(
        'Documents your client shares during the consultation appear here.',
      ),
      findsOneWidget,
    );
    expect(
      find.text(
        'Client lease can\'t be opened here. You\'ll find it in My requests.',
      ),
      findsNothing,
    );

    // The server now lists the client's file; another appointment's event changes nothing.
    attachments.add(<String, Object?>{
      'fileObjectId': 'file-9',
      'documentName': 'Client lease',
      'mimeType': 'application/pdf',
    });
    events.added.add('appt-other');
    await settle(tester);
    expect(find.text('Open Client lease'), findsNothing);

    events.added.add('appt-1');
    await settle(tester);
    expect(find.text('Open Client lease'), findsOneWidget);
    await tearDownRoute(tester);
  });
}
