import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dio/dio.dart';
import 'package:mobile/core/l10n/ph_formats.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/session/data/consultation_share.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/features/session/presentation/widgets/consultation_share_controller.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_view.dart';
import 'package:mobile/features/session/presentation/widgets/session_processing_panel.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../request/wir14_test.dart' show shellLike;

class _Con8Answer implements HttpClientAdapter {
  _Con8Answer(this.body);

  final Map<String, Object?> body;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    jsonEncode(body),
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}

class _Con8Fail implements HttpClientAdapter {
  const _Con8Fail();

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    '{"message":"boom"}',
    500,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}

/// Answers every request and keeps what was asked, so a test can read the multipart body.
class _Recorder implements HttpClientAdapter {
  _Recorder(this.answer);

  final ResponseBody Function(RequestOptions) answer;
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    return answer(options);
  }
}

ResponseBody _json(Object? body, [int status = 200]) => ResponseBody.fromString(
  jsonEncode(body),
  status,
  headers: <String, List<String>>{
    Headers.contentTypeHeader: <String>[Headers.jsonContentType],
  },
);

/// A picker that hands back one fixed answer, so no platform dialog is needed.
class _FixedPicker implements DocumentPicker {
  _FixedPicker(this.choice);

  DocumentChoice choice;
  final List<DocumentSource> asked = <DocumentSource>[];

  @override
  Future<DocumentChoice> choose(DocumentSource source) async {
    asked.add(source);
    return choice;
  }
}

/// The share client with the network taken out: it records what would be sent.
class _FakeShareClient extends ConsultationShareClient {
  _FakeShareClient() : super(Dio());

  List<BookedDocumentType> booked = const <BookedDocumentType>[];
  ConsultationShareFailure? failWith;
  final List<String?> sentTypeIds = <String?>[];
  final List<String> sentNames = <String>[];
  Completer<void>? hold;

  @override
  Future<List<BookedDocumentType>> bookedTypes(String appointmentId) async =>
      booked;

  @override
  Future<void> share(
    String appointmentId,
    ChosenDocument file, {
    String? enpDocumentTypeId,
    void Function(int sent, int total)? onProgress,
  }) async {
    onProgress?.call(1, 4);
    await hold?.future;
    final ConsultationShareFailure? failure = failWith;
    if (failure != null) throw ConsultationShareException(failure);
    sentTypeIds.add(enpDocumentTypeId);
    sentNames.add(ConsultationShareClient.nameOf(file));
  }
}

const ChosenDocument _contract = ChosenDocument(
  path: '/tmp/contract.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 2048,
  displayName: 'Lease contract.pdf',
);

/// The consultation session: purpose, view-only room, window, ended panel (CON-20, PAL-71).
///
/// One file per area of the consultation flow, as CON-20 lays it out. Each group below is
/// one ticket's tests, opened by that ticket's own note: what was wrong, the server rule it
/// follows, and the file that rule or arithmetic was transcribed from. The `CONn-Tnn` ids
/// are the audit's, unchanged.
void main() {
  // CON-8 (PAL-59) — the session can tell a consultation from a notarisation.
  //
  // Read from `GET /appointments/{id}` (see [SessionAppointment] for why not the lobby
  // check), and every failure resolves to a notarisation, the stricter presentation.
  group(
    'CON-8 (PAL-59) — the session can tell a consultation from a notarisation.',
    () {
      Map<String, Object?> appointment({Object? purpose}) => <String, Object?>{
        'id': 'apt-1',
        'status': 'confirmed',
        'scheduledAt': '2026-10-06T07:00:00.000Z',
        'durationMinutes': 60,
        'appointmentPurpose': ?purpose,
      };

      ProviderContainer containerAnswering(HttpClientAdapter adapter) =>
          ProviderContainer(
            overrides: [
              sessionJoinClientProvider.overrideWithValue(
                HttpSessionJoinClient(shellLike(adapter)),
              ),
            ],
          );

      group('CON8-T01: the purpose is read from the appointment', () {
        test('a consultation reads as one, with its time and length', () async {
          final ProviderContainer c = containerAnswering(
            _Con8Answer(appointment(purpose: 'consultation')),
          );
          addTearDown(c.dispose);
          final SessionAppointment facts = await c.read(
            sessionAppointmentProvider('apt-1').future,
          );
          expect(facts.isConsultation, isTrue);
          expect(facts.scheduledAt, DateTime.utc(2026, 10, 6, 7));
          expect(facts.durationMinutes, 60);
          expect(facts.status, 'confirmed');
        });

        test('no purpose reads as a notarisation', () {
          expect(
            SessionAppointment.fromJson(appointment()).purpose,
            AppointmentPurpose.notarization,
          );
        });
      });

      test(
        'CON8-T02: an unrecognised purpose is a notarisation, not an error',
        () {
          expect(
            SessionAppointment.fromJson(
              appointment(purpose: 'webinar'),
            ).purpose,
            AppointmentPurpose.notarization,
          );
          expect(
            SessionAppointment.fromJson(appointment(purpose: 42)).purpose,
            AppointmentPurpose.notarization,
          );
        },
      );

      test(
        'CON8-T03: a failed read is a notarisation and does not throw',
        () async {
          final ProviderContainer c = containerAnswering(const _Con8Fail());
          addTearDown(c.dispose);
          final SessionAppointment facts = await c.read(
            sessionAppointmentProvider('apt-1').future,
          );
          expect(facts.isConsultation, isFalse);
          expect(facts.scheduledAt, isNull);
        },
      );
    },
  );

  // CON-9 (PAL-61) — a consultation session is not a notarisation session.
  //
  // The server refuses signing, the book entry and the attestation for a consultation
  // ("Documents are view-only"). So the journey resolves to [SigningStage.viewOnly] before
  // anything is read, never passing through [SigningStage.unknown] (which deliberately still
  // offers "Sign now" for a notarisation, `WN-210`), and the live view words the session as a
  // consultation and lists its documents view-only.
  // CON9-T04 (the existing notarisation suites pass unmodified) is a property of the
  // history, not a test: across Waves A-E no consultation commit removed or changed a line
  // of any non-CON test (`git log --author` over `apps/mobile/test`; CON-13 only appended
  // CON13-T05), and the full suite is green apart from the pre-existing wn242 failure.
  group('CON-9 (PAL-61) — a consultation session is not a notarisation session.', () {
    TestWidgetsFlutterBinding.ensureInitialized();

    SigningJourney journey({
      required bool isConsultation,
      String? documentFileId = 'file-1',
    }) => SigningJourney.from(
      documentFileId: documentFileId,
      roster: null,
      enb: const EnbSigningStatus.notStarted(),
      email: 'client@example.com',
      isConsultation: isConsultation,
    );

    group('CON9-T01: a consultation journey never offers signing', () {
      test('before the roster is read', () {
        final SigningJourney j = journey(isConsultation: true);
        expect(j.stage, SigningStage.viewOnly);
        expect(j.canSignDocument, isFalse);
        expect(j.canSignBookEntry, isFalse);
        expect(j.needsAcknowledgement, isFalse);
      });

      test('with no document either', () {
        expect(
          journey(isConsultation: true, documentFileId: null).stage,
          SigningStage.viewOnly,
        );
      });

      test('while a notarisation with the same unread roster still does '
          '(WN-210)', () {
        final SigningJourney j = journey(isConsultation: false);
        expect(j.stage, SigningStage.unknown);
        expect(j.canSignDocument, isTrue);
      });
    });

    Future<void> pumpLive(
      WidgetTester tester, {
      required bool isConsultation,
      List<ConsultationDocumentEntry> documents =
          const <ConsultationDocumentEntry>[],
      VoidCallback? onSign,
      NotarialSessionState state = const NotarialSessionState(),
      ConsultationShareController? share,
    }) => pumpComponent(
      tester,
      NotarialSessionScreen(
        state: state,
        notaryName: 'Atty. Maria Reyes',
        onToggle: (_) {},
        onHelp: () {},
        onLeave: () {},
        onRejoin: () {},
        onDone: () {},
        isConsultation: isConsultation,
        consultationDocuments: documents,
        consultationShare: share,
        consultationEntryOf: share == null
            ? null
            : (SessionDocument doc) => ConsultationDocumentEntry(
                name: doc.name,
                onOpen: doc.isPdf ? () {} : null,
              ),
        onSign: onSign,
        signingStatus: isConsultation
            ? "This is a consultation. Your lawyer goes through your documents "
                  "with you, and there's nothing to sign."
            : null,
      ),
      chrome: PumpChrome.page,
      theme: AppTheme.light(),
    );

    testWidgets('CON9-T02: the consultation live view has no sign action and '
        'is worded as a consultation', (WidgetTester tester) async {
      await pumpLive(
        tester,
        isConsultation: true,
        state: const NotarialSessionState(
          phase: ConnectionPhase.notaryNotJoinedYet,
        ),
      );
      expect(find.text('Sign now'), findsNothing);
      expect(find.text('Consultation'), findsOneWidget);
      expect(find.text('Notary Session'), findsNothing);
      expect(find.text('Waiting for your lawyer to join'), findsOneWidget);
      expect(find.textContaining('notary', findRichText: true), findsNothing);
    });

    testWidgets('CON9-T03: two attached documents are listed view-only, and '
        'one opens', (WidgetTester tester) async {
      final List<String> opened = <String>[];
      await pumpLive(
        tester,
        isConsultation: true,
        documents: <ConsultationDocumentEntry>[
          ConsultationDocumentEntry(
            name: 'Lease contract',
            onOpen: () => opened.add('Lease contract'),
          ),
          const ConsultationDocumentEntry(name: 'Photo of title'),
        ],
      );
      // One control in the live view; the list is in its sheet.
      expect(find.text('Open Lease contract'), findsNothing);
      final Finder button = find.byKey(
        const Key('session-consultation-documents'),
      );
      await tester.ensureVisible(button);
      await tester.pumpAndSettle();
      await tester.tap(button);
      await tester.pumpAndSettle();
      expect(find.text('Documents'), findsWidgets);
      final Finder open = find.text('Open Lease contract');
      await tester.ensureVisible(open);
      await tester.pumpAndSettle();
      expect(
        find.text(
          "Photo of title can't be opened here. You'll find it in My requests.",
        ),
        findsOneWidget,
      );
      await tester.tap(open);
      await tester.pumpAndSettle();
      expect(opened, <String>['Lease contract']);
    });

    test('a session document is a PDF only by its MIME type', () {
      expect(
        const SessionDocument(
          fileObjectId: 'f',
          name: 'x',
          mimeType: 'application/pdf',
        ).isPdf,
        isTrue,
      );
      expect(
        const SessionDocument(
          fileObjectId: 'f',
          name: 'x',
          mimeType: 'image/jpeg',
        ).isPdf,
        isFalse,
      );
    });

    // CON-10 (PAL-60) — the booking client shares a document mid-session.
    //
    // Decided yes, and built on `POST /appointments/{id}/meeting-documents/principal-upload`:
    // the route web's client uses (`uploadPrincipalMeetingDocumentFile`). The earlier note
    // that the client upload 403s was about the ENP's `linkMeetingDocument`, which web never
    // calls for a client. The server stores the file and links it in one call for the
    // booking client of an `in_session` appointment, converts JPEG, PNG and Word to PDF
    // (`CONVERTIBLE_MIMES`) and caps the file at 25 MB (`SIGNABLE_DOCUMENT_MAX_BYTES`).
    group('CON-10 (PAL-60) — the client shares a document during the consultation.', () {
      late _FakeShareClient client;
      late _FixedPicker picker;
      late List<SessionDocument> onServer;

      setUp(() {
        client = _FakeShareClient();
        picker = _FixedPicker(_contract);
        onServer = <SessionDocument>[
          const SessionDocument(
            fileObjectId: 'booked-1',
            name: 'Photo of title',
            mimeType: 'image/jpeg',
          ),
        ];
      });

      ConsultationShareController controller({
        bool canShare = true,
      }) => ConsultationShareController(
        appointmentId: 'apt-1',
        canShare: canShare,
        client: client,
        picker: picker,
        // What the server would now list: the booked file, and the shared one.
        loadDocuments: () async => <SessionDocument>[
          ...onServer,
          for (final String name in client.sentNames)
            SessionDocument(
              fileObjectId: 'shared-$name',
              name: name,
              mimeType: 'application/pdf',
            ),
        ],
      );

      Future<void> openSheet(WidgetTester tester) async {
        final Finder button = find.byKey(
          const Key('session-consultation-documents'),
        );
        await tester.ensureVisible(button);
        await tester.pumpAndSettle();
        await tester.tap(button);
        await tester.pumpAndSettle();
      }

      Future<void> shareFromFiles(WidgetTester tester) async {
        final Finder share = find.byKey(
          const Key('consultation-share-document'),
        );
        await tester.ensureVisible(share);
        await tester.pumpAndSettle();
        await tester.tap(share);
        await tester.pumpAndSettle();
        await tester.tap(
          find.byKey(const Key('consultation-share-source-file')),
        );
        await tester.pumpAndSettle();
      }

      testWidgets(
        'CON10-T01: the client sees "Share a document"; sharing sends '
        'the file and the new document appears in the sheet',
        (WidgetTester tester) async {
          final ConsultationShareController c = controller();
          c.setDocuments(onServer);
          await pumpLive(tester, isConsultation: true, share: c);
          await openSheet(tester);
          expect(find.text('Share a document'), findsOneWidget);
          expect(find.text('Open Lease contract.pdf'), findsNothing);

          await shareFromFiles(tester);

          expect(picker.asked, <DocumentSource>[DocumentSource.deviceFile]);
          expect(client.sentNames, <String>['Lease contract.pdf']);
          // The same sheet, without leaving the screen.
          expect(find.text('Open Lease contract.pdf'), findsOneWidget);
          expect(
            find.text(
              'Lease contract.pdf is shared. Your lawyer can see it now.',
            ),
            findsOneWidget,
          );
          expect(
            find.text(
              "Photo of title can't be opened here. You'll find it in My requests.",
            ),
            findsOneWidget,
          );
        },
      );

      test(
        'CON10-T01b: the upload is a multipart POST to principal-upload with '
        'the right fields, and none of the optional ones',
        () async {
          final Directory dir = Directory.systemTemp.createTempSync('con10');
          addTearDown(() => dir.deleteSync(recursive: true));
          final File file = File('${dir.path}/Lease contract.pdf')
            ..writeAsBytesSync(<int>[0x25, 0x50, 0x44, 0x46]);
          final _Recorder server = _Recorder(
            (RequestOptions o) => o.method == 'GET'
                ? _json(<Object?>[])
                : _json(<String, Object?>{}),
          );
          final ConsultationShareClient real = ConsultationShareClient(
            Dio()..httpClientAdapter = server,
          );

          expect(await real.bookedTypes('apt-1'), isEmpty);
          await real.share(
            'apt-1',
            ChosenDocument(
              path: file.path,
              mimeType: 'application/pdf',
              sizeBytes: 4,
              displayName: '  Lease contract.pdf ',
            ),
          );

          final RequestOptions post = server.sent.last;
          expect(post.method, 'POST');
          expect(
            post.uri.path,
            endsWith('/appointments/apt-1/meeting-documents/principal-upload'),
          );
          final FormData form = post.data as FormData;
          final Map<String, String> fields = <String, String>{
            for (final MapEntry<String, String> f in form.fields)
              f.key: f.value,
          };
          expect(fields['document_name'], 'Lease contract.pdf');
          expect(fields['document_type'], 'Lease contract.pdf');
          expect(fields.containsKey('enp_document_type_id'), isFalse);
          expect(form.files.single.key, 'file');
          expect(
            form.files.single.value.contentType.toString(),
            'application/pdf',
          );
        },
      );

      test(
        'CON10-T04: a booking with document types sends the chosen id',
        () async {
          final Directory dir = Directory.systemTemp.createTempSync('con10');
          addTearDown(() => dir.deleteSync(recursive: true));
          final File file = File('${dir.path}/a.pdf')
            ..writeAsBytesSync(<int>[1, 2, 3]);
          final _Recorder server = _Recorder(
            (RequestOptions o) => o.method == 'GET'
                ? _json(<Object?>[
                    <String, Object?>{
                      'id': 'type-7',
                      'name': 'Lease',
                      'pricePhpSnapshot': 500,
                    },
                  ])
                : _json(<String, Object?>{}),
          );
          final ConsultationShareClient real = ConsultationShareClient(
            Dio()..httpClientAdapter = server,
          );
          final List<BookedDocumentType> booked = await real.bookedTypes(
            'apt-1',
          );
          expect(booked.single.id, 'type-7');
          expect(
            server.sent.single.uri.path,
            endsWith('/appointments/apt-1/booked-document-types'),
          );

          await real.share(
            'apt-1',
            ChosenDocument(
              path: file.path,
              mimeType: 'application/pdf',
              sizeBytes: 3,
              displayName: 'a.pdf',
            ),
            enpDocumentTypeId: booked.single.id,
          );
          final FormData form = server.sent.last.data as FormData;
          expect(
            form.fields
                .where(
                  (MapEntry<String, String> f) =>
                      f.key == 'enp_document_type_id',
                )
                .single
                .value,
            'type-7',
          );
        },
      );

      testWidgets('CON10-T04b: one booked type is used without asking; several '
          'are asked, and the choice is what is sent', (
        WidgetTester tester,
      ) async {
        client.booked = const <BookedDocumentType>[
          BookedDocumentType(id: 'only', name: 'Lease'),
        ];
        final ConsultationShareController c = controller();
        await pumpLive(tester, isConsultation: true, share: c);
        await openSheet(tester);
        await shareFromFiles(tester);
        expect(client.sentTypeIds, <String?>['only']);
        expect(find.text('What is this document?'), findsNothing);

        client.booked = const <BookedDocumentType>[
          BookedDocumentType(id: 'lease', name: 'Lease'),
          BookedDocumentType(id: 'poa', name: 'Power of attorney'),
        ];
        await shareFromFiles(tester);
        expect(client.sentTypeIds, <String?>['only']);
        expect(find.text('What is this document?'), findsOneWidget);
        await tester.tap(find.byKey(const Key('consultation-share-type-poa')));
        await tester.pumpAndSettle();
        expect(client.sentTypeIds, <String?>['only', 'poa']);
        expect(find.text('What is this document?'), findsNothing);
      });

      testWidgets('CON10-T04c: no booked types means no type is sent', (
        WidgetTester tester,
      ) async {
        final ConsultationShareController c = controller();
        await pumpLive(tester, isConsultation: true, share: c);
        await openSheet(tester);
        await shareFromFiles(tester);
        expect(client.sentTypeIds, <String?>[null]);
      });

      testWidgets('CON10-T08: progress shows while it uploads, and the button '
          'cannot be pressed twice', (WidgetTester tester) async {
        client.hold = Completer<void>();
        final ConsultationShareController c = controller();
        await pumpLive(tester, isConsultation: true, share: c);
        await openSheet(tester);
        await tester.tap(find.byKey(const Key('consultation-share-document')));
        await tester.pumpAndSettle();
        await tester.tap(
          find.byKey(const Key('consultation-share-source-file')),
        );
        await tester.pumpAndSettle();
        expect(find.text('Sending your document'), findsOneWidget);
        final LinearProgressIndicator bar = tester.widget(
          find.byKey(const Key('consultation-share-progress')),
        );
        expect(bar.value, 0.25);
        client.hold!.complete();
        await tester.pumpAndSettle();
        expect(find.text('Sending your document'), findsNothing);
        expect(client.sentNames, hasLength(1));
      });

      testWidgets('CON10-T02: the action is absent for the lawyer and absent on '
          'a notarisation', (WidgetTester tester) async {
        // The lawyer: the same controller, sharing off.
        await pumpLive(
          tester,
          isConsultation: true,
          share: controller(canShare: false),
        );
        await openSheet(tester);
        expect(find.text('Share a document'), findsNothing);
        expect(
          find.text(
            'Documents your client shares during the consultation appear here.',
          ),
          findsOneWidget,
        );

        // A notarisation has no consultation button at all.
        await pumpLive(tester, isConsultation: false, share: controller());
        expect(
          find.byKey(const Key('session-consultation-documents')),
          findsNothing,
        );
        expect(find.text('Share a document'), findsNothing);
      });

      testWidgets('CON10-T03: the sheet tells the client they can share now, '
          'and no longer says documents come only from booking', (
        WidgetTester tester,
      ) async {
        await pumpLive(tester, isConsultation: true, share: controller());
        await openSheet(tester);
        expect(
          find.text(
            'Share a document with your lawyer while you talk. You can send a PDF, '
            'a Word (.docx) file or a photo (JPG or PNG), up to 25 MB.',
          ),
          findsOneWidget,
        );
        expect(
          find.textContaining('when the consultation is booked'),
          findsNothing,
        );
      });

      group('CON10-T05: every failure has its own sentence', () {
        final Map<ConsultationShareFailure, String>
        sentences = <ConsultationShareFailure, String>{
          ConsultationShareFailure.notInSession:
              'Documents can only be shared while the consultation is in progress.',
          ConsultationShareFailure.tooLarge:
              'That file is bigger than 25 MB. Compress it or choose a smaller one.',
          ConsultationShareFailure.duplicate:
              'That document is already in this consultation.',
          ConsultationShareFailure.rateLimit:
              "You're sharing too quickly. Wait a minute, then try again.",
          ConsultationShareFailure.unsupported:
              'Share a PDF, a Word (.docx) file or a JPG or PNG photo.',
          ConsultationShareFailure.generic:
              "We couldn't share that document. Check your connection and try again.",
        };

        for (final MapEntry<ConsultationShareFailure, String> e
            in sentences.entries) {
          testWidgets('${e.key.name} shows its message', (
            WidgetTester tester,
          ) async {
            client.failWith = e.key;
            await pumpLive(tester, isConsultation: true, share: controller());
            await openSheet(tester);
            await shareFromFiles(tester);
            expect(find.text(e.value), findsOneWidget);
            expect(find.textContaining('Failed query'), findsNothing);
            expect(find.text('Open Lease contract.pdf'), findsNothing);
          });
        }
      });

      group(
        'CON10-T06: the server\'s answer picks the sentence, and is never shown',
        () {
          Future<ConsultationShareFailure> failureOf(
            int status,
            Object? body,
          ) async {
            final Directory dir = Directory.systemTemp.createTempSync('con10');
            addTearDown(() => dir.deleteSync(recursive: true));
            final File file = File('${dir.path}/a.pdf')
              ..writeAsBytesSync(<int>[1]);
            final ConsultationShareClient real = ConsultationShareClient(
              Dio()..httpClientAdapter = _Recorder((_) => _json(body, status)),
            );
            try {
              await real.share(
                'apt-1',
                ChosenDocument(
                  path: file.path,
                  mimeType: 'application/pdf',
                  sizeBytes: 1,
                  displayName: 'a.pdf',
                ),
              );
            } on ConsultationShareException catch (e) {
              return e.failure;
            }
            fail('expected a failure');
          }

          test('not in session', () async {
            expect(
              await failureOf(400, <String, Object?>{
                'message':
                    'Documents can only be uploaded while the meeting is in session',
              }),
              ConsultationShareFailure.notInSession,
            );
          });
          test('too large', () async {
            expect(
              await failureOf(413, <String, Object?>{'message': 'x'}),
              ConsultationShareFailure.tooLarge,
            );
          });
          test('duplicate', () async {
            expect(
              await failureOf(400, <String, Object?>{
                'message':
                    'This document is already attached to the session (from your review).',
              }),
              ConsultationShareFailure.duplicate,
            );
          });
          test('rate limit', () async {
            expect(
              await failureOf(429, <String, Object?>{
                'message': 'File upload rate limit exceeded.',
              }),
              ConsultationShareFailure.rateLimit,
            );
          });
          test(
            'a raw Drizzle message is generic, so it can never be shown',
            () async {
              expect(
                await failureOf(500, <String, Object?>{
                  'message':
                      'Failed query: insert into "appointment_documents" params: secret',
                }),
                ConsultationShareFailure.generic,
              );
            },
          );
        },
      );

      group('CON10-T07: refused on the phone, before anything is sent', () {
        Future<ConsultationShareFailure?> refused(ChosenDocument file) async {
          picker.choice = file;
          final ConsultationShareController c = controller();
          await c.share(DocumentSource.deviceFile);
          expect(client.sentNames, isEmpty);
          return c.failure;
        }

        test('over 25 MB', () async {
          expect(
            await refused(
              const ChosenDocument(
                path: '/x.pdf',
                mimeType: 'application/pdf',
                sizeBytes: 25 * 1024 * 1024 + 1,
                displayName: 'x.pdf',
              ),
            ),
            ConsultationShareFailure.tooLarge,
          );
        });
        test('exactly 25 MB is allowed', () async {
          picker.choice = const ChosenDocument(
            path: '/x.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 25 * 1024 * 1024,
            displayName: 'x.pdf',
          );
          final ConsultationShareController c = controller();
          await c.share(DocumentSource.deviceFile);
          expect(c.stage, ConsultationShareStage.done);
        });
        test('an old Word file', () async {
          expect(
            await refused(
              const ChosenDocument(
                path: '/x.doc',
                mimeType: 'application/msword',
                sizeBytes: 5,
                displayName: 'x.doc',
              ),
            ),
            ConsultationShareFailure.legacyWord,
          );
        });
        test('a WEBP photo the server cannot convert', () async {
          expect(
            await refused(
              const ChosenDocument(
                path: '/x.webp',
                mimeType: 'image/webp',
                sizeBytes: 5,
                displayName: 'x.webp',
              ),
            ),
            ConsultationShareFailure.unsupported,
          );
        });
        test('an empty file', () async {
          expect(
            await refused(
              const ChosenDocument(
                path: '/x.pdf',
                mimeType: 'application/pdf',
                sizeBytes: 0,
                displayName: 'x.pdf',
              ),
            ),
            ConsultationShareFailure.empty,
          );
        });
        test('backing out of the picker is not an error', () async {
          picker.choice = const DocumentChoiceCancelled();
          final ConsultationShareController c = controller();
          await c.share(DocumentSource.deviceFile);
          expect(c.stage, ConsultationShareStage.idle);
          expect(c.failure, isNull);
        });
      });
    });
  });

  // CON-11 (PAL-62) — the consultation window, stated in the lobby.
  //
  // The rule is `computeCanStart`'s: a confirmed consultation may start any time until
  // `scheduledAt + durationMinutes`, with no lead-minutes rule. A closed window offers what
  // the app can actually do (book again, message the lawyer), not the server's "Reschedule
  // to continue", which names a route a consultation cannot use.
  group('CON-11 (PAL-62) — the consultation window, stated in the lobby.', () {
    TestWidgetsFlutterBinding.ensureInitialized();

    final DateTime now = DateTime.utc(2026, 10, 6, 6);

    SessionAppointment appointment({
      required AppointmentPurpose purpose,
      required DateTime at,
      int minutes = 60,
    }) => SessionAppointment(
      purpose: purpose,
      scheduledAt: at,
      durationMinutes: minutes,
      status: 'confirmed',
    );

    test('CON11-T01: a consultation confirmed for three hours from now is '
        'startable; the same notarisation is not modelled as startable', () {
      final DateTime later = now.add(const Duration(hours: 3));
      expect(
        appointment(
          purpose: AppointmentPurpose.consultation,
          at: later,
        ).consultationCanStart(now),
        isTrue,
      );
      expect(
        appointment(
          purpose: AppointmentPurpose.notarization,
          at: later,
        ).consultationCanStart(now),
        isFalse,
      );
    });

    test('CON11-T02: a consultation whose window ended is closed', () {
      final SessionAppointment ended = appointment(
        purpose: AppointmentPurpose.consultation,
        at: now.subtract(const Duration(hours: 2)),
      );
      expect(ended.consultationCanStart(now), isFalse);
      expect(ended.consultationWindowClosed(now), isTrue);
    });

    test('CON11-T03: the boundary — the end itself is closed, a minute before '
        'is open', () {
      final SessionAppointment a = appointment(
        purpose: AppointmentPurpose.consultation,
        at: now.subtract(const Duration(minutes: 60)),
      );
      expect(a.windowClosesAt, now);
      expect(a.consultationWindowClosed(now), isTrue);
      final DateTime minuteBefore = now.subtract(const Duration(minutes: 1));
      expect(a.consultationCanStart(minuteBefore), isTrue);
      expect(a.consultationWindowClosed(minuteBefore), isFalse);
    });

    group('CON11-T04: the lobby says it in catalogue copy', () {
      Future<void> pumpLobby(
        WidgetTester tester,
        LobbyConsultation consultation,
      ) => pumpComponent(
        tester,
        SessionLobbyScreen(
          readiness: SessionReadiness(
            results: const <CheckResult>[
              CheckResult.passed(ReadinessCheck.camera),
              CheckResult.passed(ReadinessCheck.microphone),
            ],
            hasConfirmedSelfView: true,
            hasConfirmedAudio: true,
          ),
          scheduledAt: now,
          onJoin: () {},
          onReschedule: () {},
          onRecheck: () {},
          onConfirmSelfView: () {},
          onConfirmAudio: () {},
          onBack: () {},
          consultation: consultation,
          onMessage: () {},
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );

      testWidgets('open: names the end of the window and the booked length', (
        WidgetTester tester,
      ) async {
        final DateTime closes = now.add(const Duration(hours: 1));
        await pumpLobby(
          tester,
          LobbyConsultation(closesAt: closes, minutes: 60),
        );
        expect(find.text('Your consultation'), findsOneWidget);
        expect(
          find.text(
            'Your lawyer can start it any time until '
            '${PhFormats.dateTime(closes)}.',
          ),
          findsOneWidget,
        );
        expect(find.text('Booked for 1 hour.'), findsOneWidget);
        expect(find.text('Your notary session is ready!'), findsNothing);
        expect(find.text('Reschedule'), findsNothing);
        expect(find.text('Book a new consultation'), findsOneWidget);
      });

      testWidgets('CONDEV17-T01 started: the lawyer is waiting, never "can '
          'start it" (CON-DEV-17 item 3)', (WidgetTester tester) async {
        final SemanticsHandle semantics = tester.ensureSemantics();
        final DateTime closes = now.add(const Duration(hours: 1));
        await pumpLobby(
          tester,
          LobbyConsultation(closesAt: closes, minutes: 60, hasStarted: true),
        );
        expect(find.text('Your lawyer is waiting for you.'), findsOneWidget);
        expect(find.textContaining('can start it'), findsNothing);
        // A screen reader hears the same line the card shows.
        expect(
          find.bySemanticsLabel(RegExp('Your lawyer is waiting for you')),
          findsOneWidget,
        );
        expect(find.bySemanticsLabel(RegExp('can start it')), findsNothing);
        semantics.dispose();
      });

      testWidgets('closed: what the client can do, never "Reschedule to '
          'continue"', (WidgetTester tester) async {
        final DateTime closed = now.subtract(const Duration(minutes: 5));
        await pumpLobby(
          tester,
          LobbyConsultation(closesAt: closed, minutes: 60, isClosed: true),
        );
        expect(
          find.text('The time for this consultation has passed'),
          findsOneWidget,
        );
        expect(
          find.text(
            'It was booked until ${PhFormats.dateTime(closed)}. A consultation '
            "can't be moved to a new time, but you can book a new one or "
            'message your lawyer.',
          ),
          findsOneWidget,
        );
        expect(
          find.byKey(const Key('lobby-consultation-book-new')),
          findsOneWidget,
        );
        expect(
          find.byKey(const Key('lobby-consultation-message')),
          findsOneWidget,
        );
        expect(find.textContaining('Reschedule to continue'), findsNothing);
      });
    });
  });

  // CON-12 (PAL-63) — an ended consultation promises nothing that will not arrive.
  //
  // A consultation has no signing project, so the notarised PDF never exists and the
  // notarisation panel's "the notary is completing your document" was a promise nobody
  // would keep, beside a spinner that never stopped (FR-VID-10).
  group(
    'CON-12 (PAL-63) — an ended consultation promises nothing that will not arrive.',
    () {
      TestWidgetsFlutterBinding.ensureInitialized();

      Future<void> pumpEnded(
        WidgetTester tester, {
        required bool isConsultation,
      }) => pumpComponent(
        tester,
        NotarialSessionScreen(
          state: const NotarialSessionState().ended(),
          notaryName: 'Atty. Maria Reyes',
          onToggle: (_) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: () {},
          isConsultation: isConsultation,
          endedOutcome: SessionOutcome.signed,
          // Everything the notarisation block would draw, supplied anyway: the consultation
          // branch must ignore it rather than merely not receive it.
          notarizedPdfReady: true,
          documentPassword: 'secret',
          documentReadyWindow: 'within 24 hours',
          onViewDocument: () {},
          onDownloadDocument: () {},
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );

      testWidgets('CON12-T01: a consultation shows its own copy and no document '
          'block', (WidgetTester tester) async {
        await pumpEnded(tester, isConsultation: true);
        expect(
          find.text('This consultation session is complete.'),
          findsOneWidget,
        );
        expect(
          find.text(
            "Your receipt and the session details stay available. You'll find "
            'this consultation in My requests.',
          ),
          findsOneWidget,
        );
        expect(find.byType(SessionProcessingPanel), findsNothing);
        expect(find.byKey(const Key('session-read-document')), findsNothing);
        expect(
          find.byKey(const Key('session-processing-action')),
          findsNothing,
        );
        expect(
          find.byKey(const Key('session-consultation-ended-action')),
          findsOneWidget,
        );
        expect(find.textContaining('notary is completing'), findsNothing);
        expect(find.textContaining('within 24 hours'), findsNothing);
      });

      testWidgets('CON12-T02: a notarisation ended panel is unchanged', (
        WidgetTester tester,
      ) async {
        await pumpEnded(tester, isConsultation: false);
        expect(find.byType(SessionProcessingPanel), findsOneWidget);
        expect(
          find.byKey(const Key('session-processing-action')),
          findsOneWidget,
        );
        expect(
          find.text('This consultation session is complete.'),
          findsNothing,
        );
      });

      testWidgets(
        'CON12-T03: a consultation shows no document password panel',
        (WidgetTester tester) async {
          await pumpEnded(tester, isConsultation: true);
          expect(find.byType(QDocumentPasswordPanel), findsNothing);
        },
      );
    },
  );
}
