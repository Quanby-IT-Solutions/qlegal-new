import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dio/dio.dart';
import 'package:mobile/core/l10n/ph_formats.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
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
      expect(find.text('Documents (view only)'), findsWidgets);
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

    // CON10-T01 and T02 are the "if yes" branch: the client sharing a document mid-session.

    // Decided yes (CON-10), but the server refuses it until PAL-76 (CON-BE-3) lands, so this

    // pins the interim: no client upload control.

    testWidgets(
      'CON10-T03: a consultation offers the client no upload control, '
      'and says where documents come from',
      (WidgetTester tester) async {
        await pumpLive(tester, isConsultation: true);
        await tester.tap(
          find.byKey(const Key('session-consultation-documents')),
        );
        await tester.pumpAndSettle();
        expect(
          find.text(
            'Documents are shared by attaching them when the consultation is '
            'booked.',
          ),
          findsOneWidget,
        );
        expect(find.textContaining('Upload'), findsNothing);
        expect(find.textContaining('upload'), findsNothing);
      },
    );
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
