import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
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

/// MUL-9 (PAL-101): the route is driven through signing two documents in sequence.
///
/// `wn294_multiple_documents_test.dart` covers the reader, the queue and the card as pure
/// parts. What it cannot reach is the route's own selection logic (`_syncSelection`,
/// `_selectDocument`, `_documentRows`) and the transitions between them, so these tests
/// mount [NotarialSessionRoute] with a fake signing client whose rosters the test moves,
/// and nudge the route the way production does: a `signingChanged` socket event.

class _Runtime implements SessionRuntime {
  RemoteSessionStatus status = RemoteSessionStatus.active;

  @override
  Future<RemoteSessionState> state(String sessionRoomId) async =>
      RemoteSessionState(id: sessionRoomId, status: status);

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

/// The server, as far as signing is concerned. The test edits [rosters] and [enb]; the
/// route reads them only through the same clients production uses.
class _Server implements IenSigningClient, EnbSigningClient {
  final Map<String, MeetingDocumentSigners> rosters =
      <String, MeetingDocumentSigners>{};

  /// Documents whose roster read throws.
  final Set<String> failingRosters = <String>{};

  EnbSigningStatus enb = const EnbSigningStatus.notStarted();

  /// Every document a signing link was asked for, in order.
  final List<String> linksAskedFor = <String>[];

  int rosterReads = 0;

  /// Documents whose sealed-PDF fetch is refused, as `WN-232`'s gate refuses it.
  final Set<String> refusedSeals = <String>{};

  /// Every sealed PDF asked for, in order.
  final List<String> sealsAskedFor = <String>[];

  @override
  Future<List<int>> notarizedPdf({
    required String meetingId,
    required String documentId,
  }) async {
    sealsAskedFor.add(documentId);
    if (refusedSeals.contains(documentId)) {
      throw FailureMapper.of(FailureKind.forbidden);
    }
    return <int>[0x25, 0x50, 0x44, 0x46];
  }

  @override
  Future<MeetingDocumentSigners> signers({
    required String meetingId,
    required String documentId,
    bool awaitProviderSync = false,
  }) async {
    rosterReads++;
    if (failingRosters.contains(documentId)) {
      throw StateError('roster read failed for $documentId');
    }
    return rosters[documentId]!;
  }

  @override
  Future<String> openSigningLink({
    required String meetingId,
    required String documentId,
    required String email,
  }) async {
    linksAskedFor.add(documentId);
    // No web view in a widget test: a refusal draws the sheet without one.
    throw StateError('no signing provider in a test');
  }

  @override
  Future<EnbSigningStatus> status(String meetingId) async => enb;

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

/// A document this signer has finished: everyone signed, the act complete, and the
/// sealed PDF [sealed] or still being produced.
MeetingDocumentSigners _done({required bool sealed, String? password}) =>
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
          'status': 'signed',
        },
      ],
      'signedCount': 2,
      'totalCount': 2,
      'completed': true,
      'plotCompletedAt': '2026-01-01T00:00:00.000Z',
      'notarizedPdfReady': sealed,
      'documentPassword': ?password,
    });

class _Paths extends PathProviderPlatform {
  _Paths(this.root);
  final String root;
  @override
  Future<String?> getApplicationDocumentsPath() async => root;
  @override
  Future<String?> getTemporaryPath() async => root;
}

void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  late _Server server;
  late _Events events;
  late _Runtime runtime;
  late _Video video;
  late Directory temp;

  setUp(() {
    server = _Server();
    events = _Events();
    runtime = _Runtime();
    temp = Directory.systemTemp.createTempSync('mul6');
    PathProviderPlatform.instance = _Paths(temp.path);
  });
  tearDown(() => temp.deleteSync(recursive: true));

  /// Pumps, letting the sealed PDF's real file write finish: disk I/O the test clock
  /// does not advance.
  Future<void> settle(WidgetTester tester) async {
    for (int i = 0; i < 8; i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pump(const Duration(milliseconds: 20));
    }
  }

  /// A two-document session, both signed, then ended by the notary.
  Future<void> pumpEndedSession(WidgetTester tester) async {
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
    video = _Video();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(dio),
          sessionRuntimeProvider.overrideWithValue(runtime),
          sessionVideoProvider.overrideWithValue(video),
          sessionEventsProvider.overrideWithValue(events),
          ienSigningReaderProvider.overrideWithValue(_Reader()),
          ienSigningClientProvider.overrideWithValue(server),
          ienAttestationClientProvider.overrideWithValue(_Attestation()),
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
    // The notary ends it: the room empties and the server says the session is over.
    runtime.status = RemoteSessionStatus.completed;
    video.emit(
      const VideoRoomState(
        phase: VideoPhase.connected,
        participants: <VideoParticipant>[_self],
        hasSeenAnyone: true,
      ),
    );
    await settle(tester);
  }

  Future<void> tearDownRoute(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 1));
  }

  Finder inCard(String doc, Finder matching) => find.descendant(
    of: find.byKey(Key('session-sealed-$doc')),
    matching: matching,
  );

  testWidgets('MUL6-T01 — both sealed documents are handed over, each with its '
      'own Read, Download and password', (WidgetTester tester) async {
    server.rosters['file-1'] = _done(sealed: true, password: 'pw-one');
    server.rosters['file-2'] = _done(sealed: true, password: 'pw-two');
    await pumpEndedSession(tester);

    for (final String doc in <String>['file-1', 'file-2']) {
      expect(find.byKey(Key('session-sealed-$doc')), findsOneWidget);
      expect(
        find.byKey(Key('session-read-document-$doc')),
        findsOneWidget,
        reason: '$doc is sealed and fetched, so it can be read',
      );
      expect(find.byKey(Key('session-download-document-$doc')), findsOneWidget);
    }
    expect(inCard('file-1', find.text('Deed of Sale')), findsOneWidget);
    expect(inCard('file-2', find.text('Affidavit of Loss')), findsOneWidget);
    expect(inCard('file-1', find.text('pw-one')), findsOneWidget);
    expect(inCard('file-2', find.text('pw-two')), findsOneWidget);
    expect(server.sealsAskedFor.toSet(), <String>{'file-1', 'file-2'});
    await tearDownRoute(tester);
  });

  testWidgets(
    'MUL6-T02 — a document still sealing says so without holding back '
    'the one that is ready',
    (WidgetTester tester) async {
      server.rosters['file-1'] = _done(sealed: true);
      server.rosters['file-2'] = _done(sealed: false);
      await pumpEndedSession(tester);

      expect(
        find.byKey(const Key('session-read-document-file-1')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('session-read-document-file-2')),
        findsNothing,
      );
      expect(
        inCard('file-2', find.text(l10n.vidDocumentPreparing)),
        findsOneWidget,
      );
      expect(server.sealsAskedFor, <String>['file-1']);
      await tearDownRoute(tester);
    },
  );

  testWidgets('MUL6-T03 — a refusal on one document does not hide the other', (
    WidgetTester tester,
  ) async {
    server.rosters['file-1'] = _done(sealed: true);
    server.rosters['file-2'] = _done(sealed: true);
    server.refusedSeals.add('file-2');
    await pumpEndedSession(tester);

    expect(
      find.byKey(const Key('session-read-document-file-1')),
      findsOneWidget,
    );
    expect(find.byKey(const Key('session-read-document-file-2')), findsNothing);
    expect(
      inCard(
        'file-2',
        find.text(
          FailureCopy.of(l10n, FailureMapper.of(FailureKind.forbidden)).body,
        ),
      ),
      findsOneWidget,
    );
    await tearDownRoute(tester);
  });
}
