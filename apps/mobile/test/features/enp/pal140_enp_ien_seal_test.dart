import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_ien_links.dart';
import 'package:mobile/features/enp/data/enp_ien_seal.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/enp/presentation/enp_ien_link_handoff.dart';
import 'package:mobile/features/enp/presentation/enp_ien_seal_step.dart';
import 'package:mobile/features/session/data/ien_session_entry.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';

/// IEN-8 (PAL-140): the notary signs and seals, applies the pre-signed seal and starts the
/// notarial book, all from the card. A scripted server keeps state so each lock is
/// derived from what the server said, never from a flag the test sets on the widget.
const _web = 'https://web.example.test';
const _plotted = '2026-10-13T08:00:00Z';

class _Server {
  _Server({this.signingMode = 'live'});

  final String signingMode;
  bool linksSent = true;
  bool principalSigned = false;
  bool witnessSigned = false;
  bool withWitness = false;
  bool notarySigned = false;

  /// Pre-signed: the parties signed the upload (roster viewers). False makes them
  /// `to_sign` signers of this session.
  bool signedUpload = true;
  bool allAttested = false;
  String appointmentStatus = 'in_session';

  String bookPhase = 'not_started';
  bool canStartBook = true;
  bool providerSignature = false;
  bool bookPrincipalSigned = false;
  bool startThrows = false;
  final calls = <RequestOptions>[];

  Map<String, Object?> get project => {
    'id': 'p1',
    'title': 'Affidavit',
    'status': 'pending_signatures',
    'signingMode': signingMode,
    'doconchainProjectUuid': 'dc-1',
    'appointmentId': 'apt-1',
    'documentFileId': 'file-1',
    'plotCompletedAt': _plotted,
    'principalSigningInviteSentAt': linksSent && signingMode == 'live'
        ? '2026-10-13T08:40:00Z'
        : null,
    'signatories': [
      {
        'name': 'Pia Client',
        'email': 'pia@example.test',
        'role': 'principal',
        'order': 1,
      },
      {
        'name': 'Noel Notary',
        'email': 'enp@example.test',
        'role': 'notary',
        'order': 2,
      },
      if (withWitness)
        {
          'name': 'Wes Witness',
          'email': 'wes@example.test',
          'role': 'witness',
          'order': 3,
        },
    ],
  };

  Map<String, Object?> _row(
    String name,
    String email,
    String role,
    bool signed,
  ) {
    final viewer =
        signingMode == 'pre_signed' && role != 'notary' && signedUpload;
    return {
      'userId': 'u-$role',
      'email': email,
      'displayName': name,
      'role': role,
      'sequence': 1,
      'status': signed || viewer ? 'signed' : 'waiting',
      'signedAt': signed ? '2026-10-13T09:00:00Z' : null,
      'isViewer': viewer,
    };
  }

  Map<String, Object?> get roster => {
    'signers': [
      _row('Pia Client', 'pia@example.test', 'principal', principalSigned),
      if (withWitness)
        _row('Wes Witness', 'wes@example.test', 'witness', witnessSigned),
      _row('Noel Notary', 'enp@example.test', 'notary', notarySigned),
    ],
    'signedCount': 0,
    'totalCount': 3,
    'completed': false,
    'plotCompletedAt': _plotted,
  };

  Map<String, Object?> get attestations => {
    'partyAttestations': [
      {
        'role': 'principal',
        'name': 'Pia Client',
        'userId': 'u-principal',
        'attested': allAttested,
      },
      {
        'role': 'witness',
        'name': 'Wes Witness',
        'userId': 'u-witness',
        'attested': true,
      },
    ],
    'partyAttestationsComplete': allAttested,
  };

  Map<String, Object?> get book => {
    'status': bookPhase,
    'canStartEnbSigning': canStartBook,
    'ienLiveUsesDoconchainPrincipalSignature': providerSignature,
    'assignedPrincipalCount': 2,
    'enbSignedPrincipalCount': bookPrincipalSigned ? 1 : 0,
  };

  Map<String, Object?> _request(
    String user,
    String role,
    String name,
    bool signed,
  ) => {
    'id': 'r-$user',
    'signerUserId': user,
    'signerRole': role,
    'signerName': name,
    'status': signed ? 'signed' : 'pending',
  };

  Dio dio() => Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          calls.add(o);
          Object? data = project;
          final path = o.path;
          if (path.endsWith('/documents/file-1/signers')) {
            data = roster;
          } else if (path.endsWith('/appointments/apt-1/ien-attestations')) {
            data = attestations;
          } else if (path.endsWith('/appointments/apt-1')) {
            data = {'status': appointmentStatus};
          } else if (path.endsWith('/quicksign/p1/apply-presigned-seal')) {
            data = {'project': project, 'viewerUrl': 'https://seal.example/v'};
          } else if (path.endsWith('/enb-signing/start')) {
            if (startThrows) {
              h.reject(
                DioException(
                  requestOptions: o,
                  type: DioExceptionType.badResponse,
                  response: Response(
                    requestOptions: o,
                    statusCode: 400,
                    data: {'message': 'A principal must sign first'},
                  ),
                ),
              );
              return;
            }
            bookPhase = 'active';
            data = book;
          } else if (path.endsWith('/enb-signing/requests')) {
            data = [
              _request('u-p', 'principal', 'Pia Client', bookPrincipalSigned),
              _request('u-w', 'witness', 'Wes Witness', false),
            ];
          } else if (path.endsWith('/enb-signing')) {
            data = book;
          }
          h.resolve(Response(requestOptions: o, data: data));
        },
      ),
    );
}

class _Pumped {
  _Pumped(this.router, this.viewed);
  final GoRouter router;
  final List<Uri> viewed;
  String get location => router.state.uri.toString();
}

Future<_Pumped> _pump(
  WidgetTester tester,
  _Server server, {
  int witnessCount = 0,
  VoidCallback? onDone,
}) async {
  tester.view.physicalSize = const Size(402, 874);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  final dio = server.dio();
  final viewed = <Uri>[];
  final project = IenProject.fromJson(server.project);
  final router = GoRouter(
    routes: [
      GoRoute(
        path: '/',
        builder: (_, _) => Scaffold(
          body: SingleChildScrollView(
            child: EnpIenSealStep(
              project: project,
              sessionEnpEmail: 'enp@example.test',
              witnessCount: witnessCount,
              enabled: true,
              onDone: onDone,
              sendResult: const IenSendResult(
                appointmentId: 'apt-1',
                documentFileId: 'file-1',
                clientSignUrl:
                    '$_web/appointments/apt-1/ien-sign?documentFileId=file-1&role=principal',
                enpSignUrl: '',
                witnessLinks: {},
                linksSent: true,
              ),
            ),
          ),
        ),
      ),
      GoRoute(
        path: '/appointments/:id/ien-sign',
        builder: (_, state) => Scaffold(
          body: Column(
            children: [
              Text('SIGN PAGE ${state.uri}'),
              Builder(
                builder: (c) =>
                    TextButton(onPressed: c.pop, child: const Text('Back')),
              ),
            ],
          ),
        ),
      ),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(
    ProviderScope(
      retry: (int _, Object _) => null,
      overrides: [
        enpIenSessionClientProvider.overrideWithValue(EnpIenSessionClient(dio)),
        ienSealViewerRunnerProvider.overrideWithValue((context, page) async {
          viewed.add(page);
        }),
      ],
      child: MaterialApp.router(
        theme: AppTheme.light(),
        routerConfig: router,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
      ),
    ),
  );
  await tester.pumpAndSettle();
  addTearDown(() async {
    await tester.pumpWidget(const SizedBox());
  });
  return _Pumped(router, viewed);
}

Finder _text(String s) => find.text(s);
Finder _button(String label) => find.ancestor(
  of: find.text(label),
  matching: find.bySubtype<ButtonStyleButton>(),
);

bool _enabled(WidgetTester tester, String label) =>
    tester.widget<ButtonStyleButton>(_button(label)).onPressed != null;

Future<void> _tap(WidgetTester tester, String label) async {
  await tester.ensureVisible(_button(label));
  await tester.pumpAndSettle();
  await tester.tap(_button(label));
  await tester.pumpAndSettle();
}

String _qrData(WidgetTester tester) =>
    tester.widget<IenQrCode>(find.byKey(const ValueKey('ienQr'))).data;

IenProject _project(Map<String, Object?> json) => IenProject.fromJson(json);

void main() {
  group('the role is the notary\'s (AC1)', () {
    test(
      'the resolver passes the role it is given, never the principal\'s',
      () async {
        final entry = IenSessionEntry(
          reader: _FakeReader(),
          pages: QsignPages(Uri.parse('https://app.example')),
        );
        final roles = [
          for (final result in [
            await entry.open('apt-1', role: 'enp'),
            await entry.open('apt-1'),
          ])
            (result as IenEntryReady).page.queryParameters['role'],
        ];
        expect(roles, ['enp', 'principal']);
      },
    );

    testWidgets(
      'Sign and seal opens the in-app page with role=enp and the document',
      (tester) async {
        final server = _Server()..principalSigned = true;
        final shell = await _pump(tester, server);
        expect(_enabled(tester, 'Sign and seal'), isTrue);
        await _tap(tester, 'Sign and seal');
        expect(shell.location, startsWith('/appointments/apt-1/ien-sign'));
        final uri = Uri.parse(shell.location);
        expect(uri.queryParameters['role'], 'enp');
        expect(uri.queryParameters['documentFileId'], 'file-1');
      },
    );
  });

  group('sign and seal locks (AC2), derived from the roster', () {
    testWidgets('live: locked with the reason while a client is outstanding', (
      tester,
    ) async {
      final server = _Server();
      await _pump(tester, server);
      expect(
        _text('Waiting for every client to finish signing this document.'),
        findsOneWidget,
      );
      expect(_enabled(tester, 'Sign and seal'), isFalse);
    });

    testWidgets('live: the clients are done but a witness is not', (
      tester,
    ) async {
      final server = _Server()
        ..withWitness = true
        ..principalSigned = true;
      await _pump(tester, server);
      expect(
        _text('Waiting for the witnesses to finish signing this document.'),
        findsOneWidget,
      );
      expect(_enabled(tester, 'Sign and seal'), isFalse);
    });

    testWidgets('live: opens once every party has signed', (tester) async {
      final server = _Server()
        ..withWitness = true
        ..principalSigned = true
        ..witnessSigned = true;
      await _pump(tester, server);
      expect(_enabled(tester, 'Sign and seal'), isTrue);
      expect(_button('Apply seal'), findsNothing);
    });

    testWidgets('locked before the sign links are out', (tester) async {
      final server = _Server()..linksSent = false;
      await _pump(tester, server);
      expect(_text('Send the sign links first.'), findsOneWidget);
      expect(_enabled(tester, 'Sign and seal'), isFalse);
    });

    testWidgets('once the notary has signed, the card says so', (tester) async {
      final server = _Server()
        ..principalSigned = true
        ..notarySigned = true;
      await _pump(tester, server);
      expect(_text('You signed and sealed this document.'), findsOneWidget);
      expect(_button('Sign and seal'), findsNothing);
    });
  });

  group('pre-signed: apply the seal (AC3)', () {
    testWidgets('locked, naming who has not attested', (tester) async {
      final server = _Server(signingMode: 'pre_signed');
      await _pump(tester, server);
      expect(
        _text('Waiting for Pia Client to confirm the notarial statement.'),
        findsOneWidget,
      );
      expect(_enabled(tester, 'Apply seal'), isFalse);
      expect(_enabled(tester, 'Sign and seal'), isFalse);
      expect(
        server.calls.any((c) => c.path.endsWith('apply-presigned-seal')),
        isFalse,
      );
    });

    testWidgets('open after every party attested; seals on the QSIGN page', (
      tester,
    ) async {
      final server = _Server(signingMode: 'pre_signed')..allAttested = true;
      final shell = await _pump(tester, server);
      expect(_enabled(tester, 'Apply seal'), isTrue);
      expect(_enabled(tester, 'Sign and seal'), isTrue);
      await _tap(tester, 'Apply seal');
      // The QSIGN page records the notary's act itself; DocOnChain's pre-signed seal
      // endpoint is not called.
      expect(
        server.calls.any((c) => c.path.endsWith('apply-presigned-seal')),
        isFalse,
      );
      final page = shell.viewed.single;
      expect(page.path, '/appointments/apt-1/qsign-sign');
      expect(page.queryParameters, {'documentFileId': 'file-1', 'role': 'enp'});
    });

    testWidgets('locked while a to-sign client has not signed', (tester) async {
      final server = _Server(signingMode: 'pre_signed')
        ..allAttested = true
        ..signedUpload = false;
      await _pump(tester, server);
      expect(_enabled(tester, 'Apply seal'), isFalse);
      expect(_enabled(tester, 'Sign and seal'), isFalse);
    });

    test('to-sign signers hold the seal after every attestation', () {
      final s = _Server(signingMode: 'pre_signed')
        ..allAttested = true
        ..signedUpload = false
        ..withWitness = true;
      IenSignLock lock() => EnpSealState.derive(
        project: _project(s.project),
        sessionEnpEmail: 'enp@example.test',
        quoteWitnessCount: 0,
        roster: MeetingDocumentSigners.fromJson(s.roster),
        parties: IenPartyAttestations.fromJson(s.attestations),
      ).lock;
      expect(lock(), IenSignLock.partiesPending);
      s.principalSigned = true;
      expect(lock(), IenSignLock.witnessesPending);
      s.witnessSigned = true;
      expect(lock(), IenSignLock.none);
    });

    test('an unread roster is "checking", never open', () {
      final s = _Server(signingMode: 'pre_signed')..allAttested = true;
      final seal = EnpSealState.derive(
        project: _project(s.project),
        sessionEnpEmail: 'enp@example.test',
        quoteWitnessCount: 0,
        parties: IenPartyAttestations.fromJson(s.attestations),
      );
      expect(seal.lock, IenSignLock.unknown);
    });

    test('the attestation read is a GET with the document', () async {
      final server = _Server(signingMode: 'pre_signed')..allAttested = true;
      final result = await EnpIenSealClient(
        server.dio(),
      ).partyAttestations('apt-1', 'file-1');
      final call = server.calls.single;
      expect(call.method, 'GET');
      expect(call.path, endsWith('/appointments/apt-1/ien-attestations'));
      expect(call.queryParameters, {'id': 'apt-1', 'documentFileId': 'file-1'});
      expect(result.complete, isTrue);
      expect(result.pendingNames, isEmpty);
    });
  });

  group('the notarial book (AC5)', () {
    _Server sealed() => _Server(signingMode: 'pre_signed')
      ..allAttested = true
      ..withWitness = true
      ..notarySigned = true;

    testWidgets('before the document is sealed the book says when it opens', (
      tester,
    ) async {
      final server = _Server(signingMode: 'pre_signed')..allAttested = true;
      await _pump(tester, server);
      expect(
        _text('Opens after you have signed and sealed this document.'),
        findsOneWidget,
      );
      expect(_button('Start notarial book'), findsNothing);
    });

    testWidgets('Start is locked with the reason until a client has signed', (
      tester,
    ) async {
      final server = sealed()..canStartBook = false;
      await _pump(tester, server);
      expect(
        _text('Waiting for a client to finish signing the document.'),
        findsOneWidget,
      );
      expect(_enabled(tester, 'Start notarial book'), isFalse);
    });

    testWidgets(
      'start posts to enb-signing/start and each QR equals the party\'s enb-sign link',
      (tester) async {
        final server = sealed();
        await _pump(tester, server, witnessCount: 1);
        expect(_enabled(tester, 'Start notarial book'), isTrue);
        await _tap(tester, 'Start notarial book');

        final start = server.calls.singleWhere(
          (c) => c.path.endsWith('/sessions/meetings/apt-1/enb-signing/start'),
        );
        expect(start.method, 'POST');
        expect(start.data, {'meetingId': 'apt-1'});

        const link = '$_web/appointments/apt-1/enb-sign';
        expect(_text('Hand over the notarial book link'), findsOneWidget);
        expect(_text('Pia Client'), findsWidgets);
        expect(_qrData(tester), link);
        expect(find.text(link), findsWidgets); // the backup link, below the QR
        expect(_text('0 of 2 signed on the notarial book.'), findsOneWidget);

        // The witness waits for the client's book entry, as on the web.
        await _tap(tester, 'Next signer');
        expect(_text('Wes Witness'), findsWidgets);
        expect(
          _text('Unlocks after every client has signed the notarial book.'),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'a refused start shows the server\'s sentence and stays startable',
      (tester) async {
        final server = sealed()..startThrows = true;
        await _pump(tester, server);
        await _tap(tester, 'Start notarial book');
        expect(_text('A principal must sign first'), findsOneWidget);
        expect(_enabled(tester, 'Start notarial book'), isTrue);
      },
    );

    testWidgets('live with provider signatures: nothing to hand over', (
      tester,
    ) async {
      final server = _Server()
        ..principalSigned = true
        ..notarySigned = true
        ..providerSignature = true;
      await _pump(tester, server);
      expect(
        _text(
          'The parties\' signatures are recorded on the notarial book when you seal. There is nothing to hand over.',
        ),
        findsOneWidget,
      );
      expect(_button('Start notarial book'), findsNothing);
    });

    test('participants group by signer and keep the server\'s order', () {
      final people = enpBookParticipants([
        {
          'signerUserId': 'a',
          'signerRole': 'principal',
          'signerName': 'Pia',
          'status': 'signed',
        },
        {
          'signerUserId': 'b',
          'signerRole': 'witness',
          'signerName': 'Wes',
          'status': 'pending',
        },
        {
          'signerUserId': 'a',
          'signerRole': 'principal',
          'signerName': 'Pia',
          'status': 'pending',
        },
      ]);
      expect(people.map((p) => p.name), ['Pia', 'Wes']);
      expect(
        people.first.signed,
        isFalse,
        reason: 'one entry is still pending',
      );
    });

    test('the links are one enb-sign URL per party', () {
      final links = ienBookLinks(
        [
          const EnpBookParticipant(
            key: 'a',
            name: 'Pia',
            role: 'principal',
            signed: false,
          ),
          const EnpBookParticipant(
            key: 'b',
            name: 'Wes',
            role: 'witness',
            signed: false,
          ),
        ],
        origin: '$_web/',
        appointmentId: 'apt 1',
      );
      expect(links.map((l) => l.url).toSet(), {
        '$_web/appointments/apt%201/enb-sign',
      });
      expect(links.map((l) => l.locked), [false, true]);
    });
  });

  group('completed (AC5)', () {
    testWidgets('the card reads completed once the appointment has ended', (
      tester,
    ) async {
      final server = _Server()
        ..principalSigned = true
        ..notarySigned = true
        ..appointmentStatus = 'ended';
      var done = 0;
      await _pump(tester, server, onDone: () => done++);
      expect(_text('Notarisation complete'), findsOneWidget);
      expect(_text('Sign and seal'), findsNothing);
      expect(_text('Notarial book'), findsNothing);
      // Miguel, 2026-10-14: a finished session needs a way back to the appointments.
      await _tap(tester, 'Done');
      expect(done, 1);
    });
  });

  group('the derived state', () {
    final live = _project(_Server().project);
    final preSigned = _project(_Server(signingMode: 'pre_signed').project);

    MeetingDocumentSigners roster(Map<String, Object?> json) =>
        MeetingDocumentSigners.fromJson(json);

    test('no answers yet is "checking", never open', () {
      final seal = EnpSealState.derive(
        project: live,
        sessionEnpEmail: 'enp@example.test',
        quoteWitnessCount: 0,
      );
      expect(seal.lock, IenSignLock.unknown);
      expect(seal.canSign, isFalse);
    });

    test('live order: client, then witness, then open', () {
      IenSignLock lock(_Server s) => EnpSealState.derive(
        project: _project(s.project),
        sessionEnpEmail: 'enp@example.test',
        quoteWitnessCount: 0,
        roster: roster(s.roster),
      ).lock;
      final s = _Server()..withWitness = true;
      expect(lock(s), IenSignLock.partiesPending);
      s.principalSigned = true;
      expect(lock(s), IenSignLock.witnessesPending);
      s.witnessSigned = true;
      expect(lock(s), IenSignLock.none);
    });

    test(
      'a witness the quote asks for holds the notary even if none is listed',
      () {
        final s = _Server()..principalSigned = true;
        final seal = EnpSealState.derive(
          project: live,
          sessionEnpEmail: 'enp@example.test',
          quoteWitnessCount: 1,
          roster: roster(s.roster),
        );
        expect(seal.lock, IenSignLock.witnessesPending);
      },
    );

    test('pre-signed waits on the attestations, not on signatures', () {
      final s = _Server(signingMode: 'pre_signed');
      IenSignLock lock({required bool all}) {
        s.allAttested = all;
        return EnpSealState.derive(
          project: preSigned,
          sessionEnpEmail: 'enp@example.test',
          quoteWitnessCount: 0,
          roster: roster(s.roster),
          parties: IenPartyAttestations.fromJson(s.attestations),
        ).lock;
      }

      expect(lock(all: false), IenSignLock.attestationsPending);
      expect(lock(all: true), IenSignLock.none);
    });

    test('a pre-signed seal that predates the plot does not count', () {
      final s = _Server(signingMode: 'pre_signed')..notarySigned = true;
      final stale = roster({
        ...s.roster,
        'plotCompletedAt': '2026-10-14T00:00:00Z',
      });
      final seal = EnpSealState.derive(
        project: preSigned,
        sessionEnpEmail: 'enp@example.test',
        quoteWitnessCount: 0,
        roster: stale,
      );
      expect(seal.enpSigned, isFalse);
    });
  });
}

class _FakeReader implements IenSigningReader {
  @override
  Future<AppointmentSigning> read(String appointmentId) async =>
      const AppointmentSigning(
        isActive: false,
        notarisationType: 'jurat',
        sessionMode: 'in_person',
        documents: [SigningDocument(fileObjectId: 'file-1', name: 'Affidavit')],
      );
}
