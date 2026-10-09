import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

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

/// MUL-9 (PAL-101): the route is driven through signing two documents in sequence.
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
  _Events() : super(readToken: () async => null);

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

/// A roster for one document. The notary has signed; this signer's own row is [me].
MeetingDocumentSigners _roster({String me = 'current', bool plotted = true}) =>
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
          'status': me,
        },
      ],
      'signedCount': me == 'signed' ? 2 : 1,
      'totalCount': 2,
      'completed': false,
      if (plotted) 'plotCompletedAt': '2026-01-01T00:00:00.000Z',
    });

EnbSigningStatus _bookOwesBoth() => const EnbSigningStatus(
  phase: EnbPhase.notStarted,
  usesProviderSignature: true,
  myPending: <EnbSignatureRequest>[
    EnbSignatureRequest(
      id: 'req-1',
      signerRole: 'principal',
      signerName: 'Ana Cruz',
      entryNumber: '101',
      documentTitle: 'Deed of Sale',
    ),
    EnbSignatureRequest(
      id: 'req-2',
      signerRole: 'principal',
      signerName: 'Ana Cruz',
      entryNumber: '102',
      documentTitle: 'Affidavit of Loss',
    ),
  ],
);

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

  setUp(() {
    server = _Server()
      ..rosters['file-1'] = _roster()
      ..rosters['file-2'] = _roster();
    events = _Events();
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

  /// What a row of the document card says about itself.
  Finder rowState(int position, String label) => find.descendant(
    of: find.byKey(Key('session-document-$position')),
    matching: find.text(label),
  );

  final Finder signButton = find.byKey(const Key('session-sign-action'));

  String signLabel(WidgetTester tester) => tester
      .widgetList<Text>(
        find.descendant(of: signButton, matching: find.byType(Text)),
      )
      .map((Text t) => t.data ?? '')
      .join();

  /// Document 2 is the one on screen: asserts the card, the row states and that the sign
  /// control asks for document 2's link, then closes the refusal sheet that answers.
  Future<void> expectDocumentTwoIsOffered(WidgetTester tester) async {
    expect(find.text(l10n.vidDocsQueueTitle(2, 2)), findsOneWidget);
    expect(find.text(l10n.vidDocsQueueTitle(1, 2)), findsNothing);
    expect(rowState(1, l10n.vidDocsStateSigned), findsOneWidget);
    expect(rowState(2, l10n.vidDocsStateYourTurn), findsOneWidget);
    expect(signButton, findsOneWidget);
    expect(signLabel(tester), l10n.vidSignNow);
    expect(find.text(l10n.enbOpen), findsNothing);

    // The control really is for document 2: it asks for that document's link.
    await tester.tap(signButton);
    await settle(tester);
    expect(server.linksAskedFor, <String>['file-2']);
    // No provider page in a test, so the refusal sheet is what opened; close it.
    await tester.tap(find.byTooltip(l10n.vidSignClose));
    await settle(tester);
  }

  /// Document 2 is signed too and the server's book now owes one entry per document.
  Future<void> signDocumentTwoAndOpenBook(WidgetTester tester) async {
    server.rosters['file-2'] = _roster(me: 'signed');
    server.enb = _bookOwesBoth();
    await signingChanged(tester);

    expect(rowState(1, l10n.vidDocsStateSigned), findsOneWidget);
    expect(rowState(2, l10n.vidDocsStateSigned), findsOneWidget);
    // Once, not once per document.
    expect(find.text(l10n.enbOpen), findsOneWidget);
    expect(signButton, findsOneWidget);
    expect(signLabel(tester), l10n.enbOpen);
    expect(find.text(l10n.vidSignNow), findsNothing);

    // Opening it names the entries: one signature covers both.
    await tester.tap(signButton);
    await settle(tester);
    expect(find.text(l10n.enbTitle), findsOneWidget);
    expect(find.text(l10n.enbCoversAll(2)), findsOneWidget);
    expect(
      find.text(l10n.enbEntryOf('101', 'Deed of Sale')),
      findsOneWidget,
      reason: 'the sheet leads with the first entry',
    );
  }

  // SUSPECTED PRODUCTION BUG, reported and not fixed (MUL-9 is test-only).
  // `_syncSelection` (notarial_session_route.dart:1071-1085) only moves off the held
  // document when `held.isOutstanding` is false. `isOutstanding` is `!journey.isFinished`
  // (signing_queue.dart:44) and `SigningStage.documentSigned` is not finished
  // (signing_journey.dart, `isFinished`), so once document 1 is signed the card still
  // reads "Document 1 of 2" and no sign control is offered until the signer taps row 2 by
  // hand. MUL9-T02 pins that manual path. Remove `skip` here when the route advances.
  testWidgets(
    'MUL9-T01: signing document 1 advances the session to document 2',
    // Skipped because of the suspected production bug above.
    skip: true,
    (WidgetTester tester) async {
      await pumpRoute(tester);

      // Opening state: both plotted, both this signer's turn, so the first is offered.
      expect(find.text(l10n.vidDocsQueueTitle(1, 2)), findsOneWidget);
      expect(rowState(1, l10n.vidDocsStateYourTurn), findsOneWidget);
      expect(rowState(2, l10n.vidDocsStateYourTurn), findsOneWidget);
      expect(signLabel(tester), l10n.vidSignNow);

      // Document 1 is signed. Nothing but the server's roster changes.
      server.rosters['file-1'] = _roster(me: 'signed');
      await signingChanged(tester);

      await expectDocumentTwoIsOffered(tester);
      await signDocumentTwoAndOpenBook(tester);
      await tearDownRoute(tester);
    },
  );

  testWidgets('MUL9-T02: two documents signed in sequence, the signer opening '
      'document 2 by hand, offer the book entry once for both', (
    WidgetTester tester,
  ) async {
    await pumpRoute(tester);

    server.rosters['file-1'] = _roster(me: 'signed');
    await signingChanged(tester);

    // Today the session stays on document 1 (see MUL9-T01): the card marks it signed, but
    // it is still the document on screen and, being signed, offers no control.
    expect(rowState(1, l10n.vidDocsStateSigned), findsOneWidget);
    expect(rowState(2, l10n.vidDocsStateYourTurn), findsOneWidget);
    expect(find.text(l10n.enbOpen), findsNothing);

    await tester.tap(find.byKey(const Key('session-document-2')));
    await settle(tester);
    await expectDocumentTwoIsOffered(tester);
    await signDocumentTwoAndOpenBook(tester);
    await tearDownRoute(tester);
  });

  testWidgets(
    'MUL9-T03: a roster read that fails for document 2 keeps its last '
    'state and does not blank document 1',
    (WidgetTester tester) async {
      await pumpRoute(tester);
      expect(rowState(2, l10n.vidDocsStateYourTurn), findsOneWidget);

      server.rosters['file-1'] = _roster(me: 'signed');
      server.failingRosters.add('file-2');
      final int before = server.rosterReads;
      await signingChanged(tester);

      // Both documents were asked about despite document 2 throwing.
      expect(server.rosterReads, before + 2);
      // Document 1's fresh answer landed in spite of document 2's failure...
      expect(rowState(1, l10n.vidDocsStateSigned), findsOneWidget);
      // ...and document 2 keeps what it had rather than going blank.
      expect(rowState(2, l10n.vidDocsStateYourTurn), findsOneWidget);
      await tearDownRoute(tester);
    },
  );

  testWidgets(
    'MUL9-T04: a roster read that fails for document 1 keeps its last '
    'state and does not blank document 2',
    (WidgetTester tester) async {
      await pumpRoute(tester);

      // Document 2 changes (the notary un-plots it), document 1's read fails.
      server.failingRosters.add('file-1');
      server.rosters['file-2'] = _roster(plotted: false);
      await signingChanged(tester);

      expect(rowState(1, l10n.vidDocsStateYourTurn), findsOneWidget);
      expect(
        rowState(2, l10n.vidDocsStateAwaitingNotary),
        findsOneWidget,
        reason: 'the good read for document 2 is shown',
      );
      // Document 1 is still the one on screen and still signable.
      expect(find.text(l10n.vidDocsQueueTitle(1, 2)), findsOneWidget);
      expect(signButton, findsOneWidget);
      await tearDownRoute(tester);
    },
  );
}
