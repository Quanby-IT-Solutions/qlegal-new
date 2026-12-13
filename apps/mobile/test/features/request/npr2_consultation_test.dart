import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

import 'dart:typed_data';

import 'package:dio/dio.dart';

import 'package:mobile/features/request/data/request_client.dart';

import '../../support/harness.dart';
import 'wir14_test.dart' show shellLike;

/// NPR2 — booking a consultation, the way the web client books one (FR-REQ-01, FR-REQ-05).
///
/// The request flow sent `appointmentPurpose: 'notarization'` as a constant, so the half of
/// the product that is "talk to a lawyer" could not be booked from a phone at all. The
/// create contract has carried both purposes all along; what follows is the client side of
/// it — the question, the rules it changes, and the price it fixes.
///
/// The arithmetic is checked against `consultation-duration.ts` rather than re-derived: the
/// server prices `quoteFeePhp` from the same ladder, and a client that computed its own
/// would show a total the user agreed to and the server never issued.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('the price ladder matches the shared contract', () {
    test('₱50 per 30 minutes, 30 minutes to 3 hours', () {
      expect(ConsultationDuration.stepMinutes, 30);
      expect(ConsultationDuration.ratePhpPerStep, 50);
      expect(ConsultationDuration.defaultMinutes, 30);
      expect(ConsultationDuration.options, <int>[30, 60, 90, 120, 150, 180]);

      expect(ConsultationDuration.feePhpFor(30), 50);
      expect(ConsultationDuration.feePhpFor(60), 100);
      expect(ConsultationDuration.feePhpFor(90), 150);
      expect(ConsultationDuration.feePhpFor(180), 300);
    });

    test('a length off the ladder is refused, not rounded', () {
      expect(ConsultationDuration.isAllowed(30), isTrue);
      expect(ConsultationDuration.isAllowed(45), isFalse);
      expect(ConsultationDuration.isAllowed(0), isFalse);
      expect(ConsultationDuration.isAllowed(240), isFalse);
    });
  });

  group('the purpose changes the rules of the steps after it', () {
    test('a consultation needs no document; a notarisation does', () {
      const RequestDraft consultation = RequestDraft(
        purpose: AppointmentPurpose.consultation,
        consultationDurationMinutes: 30,
      );
      const RequestDraft notarisation = RequestDraft(
        purpose: AppointmentPurpose.notarization,
      );

      expect(consultation.isComplete(RequestStep.document), isTrue);
      expect(notarisation.isComplete(RequestStep.document), isFalse);
    });

    test('a consultation is remote only', () {
      expect(AppointmentPurpose.consultation.selectableModes, <SessionMode>[
        SessionMode.remote,
      ]);
      expect(
        AppointmentPurpose.notarization.selectableModes,
        SessionMode.principalSelectable,
      );

      const RequestDraft inPerson = RequestDraft(
        purpose: AppointmentPurpose.consultation,
        consultationDurationMinutes: 30,
        mode: SessionMode.inPerson,
        clientRecordingRequested: false,
      );
      expect(
        inPerson.isComplete(RequestStep.mode),
        isFalse,
        reason: 'no lawyer can accept an in-person consultation',
      );
    });

    test('a consultation without a length or a time is not ready to send', () {
      final RequestDraft noLength = RequestDraft(
        purpose: AppointmentPurpose.consultation,
        mode: SessionMode.remote,
        clientRecordingRequested: false,
        scheduledAt: DateTime.now().add(const Duration(days: 1)),
      );
      expect(noLength.isComplete(RequestStep.time), isFalse);

      expect(
        noLength
            .copyWith(consultationDurationMinutes: 60)
            .isComplete(RequestStep.time),
        isTrue,
      );

      // **And without a time** (`WN-288`). The create contract refuses a consultation
      // with anything but exactly one future slot, so a draft that cannot supply one is
      // a draft the Send button must not offer.
      const RequestDraft noTime = RequestDraft(
        purpose: AppointmentPurpose.consultation,
        mode: SessionMode.remote,
        clientRecordingRequested: false,
        consultationDurationMinutes: 60,
      );
      expect(noTime.isComplete(RequestStep.time), isFalse);
      expect(noTime.hasConsultationTime, isFalse);

      // A time that has passed while the wizard was open is no better than none.
      expect(
        noTime
            .copyWith(scheduledAt: DateTime(2020))
            .isComplete(RequestStep.time),
        isFalse,
      );
    });

    test('switching purpose clears what the other answer made invalid', () {
      const RequestDraft notarisation = RequestDraft(
        purpose: AppointmentPurpose.notarization,
        documents: <RequestDocument>[
          RequestDocument(fileObjectIds: <String>['doc-1'], title: ''),
        ],
        mode: SessionMode.inPerson,
        clientRecordingRequested: false,
      );

      final RequestDraft consultation = notarisation.withPurpose(
        AppointmentPurpose.consultation,
      );
      // CON-22: a consultation is remote and no longer asks, so it is set rather than
      // cleared; In person still cannot survive into one.
      expect(
        consultation.mode,
        SessionMode.remote,
        reason: 'In person cannot survive into a consultation',
      );
      expect(
        consultation.consultationDurationMinutes,
        ConsultationDuration.defaultMinutes,
      );
      expect(
        consultation.documentId,
        'doc-1',
        reason: 'a file already attached is still worth reading',
      );

      // …and back again drops the length, which a notarisation has no field for.
      final RequestDraft back = consultation.withPurpose(
        AppointmentPurpose.notarization,
      );
      expect(back.consultationDurationMinutes, isNull);
    });

    test('an unanswered purpose opens the wizard on the question', () {
      expect(const RequestDraft().firstIncomplete, RequestStep.purpose);
      expect(
        const RequestDraft().effectivePurpose,
        AppointmentPurpose.notarization,
        reason:
            'the contract default, for anything that must act before the ask',
      );
    });
  });

  group('a consultation has no aggregate upload cap', () {
    test('the cap applies to a notarisation and not to a consultation', () {
      // `assertClientUploadFiles` is called with `skipTotalSizeLimit: appointmentPurpose
      // === "consultation"` on create, and web passes the same exemption into its upload
      // step. Enforcing one here refused a consultation at 25 MB for an upload the server
      // would have taken — and then offered the 50 MB cap as the fix, putting a Qredit on
      // the ENP's quote to raise a limit that never applied.
      const int thirtyMb = 30 * 1024 * 1024;

      expect(
        UploadConstraints(
          aggregateMaxBytes: uploadLimitMaxBytes(uploadLimitBaseMb),
        ).rejectTotal(thirtyMb),
        UploadRejection.aggregateTooLarge,
        reason: 'a notarisation is still capped',
      );
      expect(
        const UploadConstraints().rejectTotal(thirtyMb),
        isNull,
        reason: 'a consultation states no aggregate cap, so nothing is refused',
      );
    });
  });

  group('the draft survives being put down', () {
    test('a consultation restores as one, with its length and its time', () {
      final RequestDraft draft = RequestDraft(
        purpose: AppointmentPurpose.consultation,
        consultationDurationMinutes: 90,
        mode: SessionMode.remote,
        clientRecordingRequested: true,
        // `WN-288` — the requested time is part of the consultation now, so a draft put
        // down and picked up again has to bring it back with the length.
        scheduledAt: DateTime.now().add(const Duration(days: 2)),
      );

      final RequestDraft back = RequestDraft.fromDraftValues(
        draft.toDraftValues(),
      );
      expect(back.purpose, AppointmentPurpose.consultation);
      expect(back.consultationDurationMinutes, 90);
      expect(back.scheduledAt, isNotNull);
      expect(back.isComplete(RequestStep.mode), isTrue);
    });

    test('a draft from before the question restores unanswered', () {
      final RequestDraft back = RequestDraft.fromDraftValues(
        const RequestDraft(
          documents: <RequestDocument>[
            RequestDocument(fileObjectIds: <String>['doc-1'], title: ''),
          ],
          mode: SessionMode.remote,
          clientRecordingRequested: false,
        ).toDraftValues(),
      );
      expect(
        back.purpose,
        isNull,
        reason: 'silence is not an answer — the wizard asks (SF-25)',
      );
      expect(back.firstIncomplete, RequestStep.purpose);
    });
  });

  group('the screens', () {
    Widget wizard(
      RequestStep step,
      RequestDraft draft, {
      void Function(RequestDraft)? onChanged,
    }) => RequestWizardScreen(
      step: step,
      draft: draft,
      onBack: () {},
      onDraftChanged: onChanged ?? (RequestDraft _) {},
      onAdvance: () {},
    );

    testWidgets('the first step offers both, and nothing is pre-chosen', (
      WidgetTester tester,
    ) async {
      RequestDraft current = const RequestDraft();
      await pumpComponent(
        tester,
        wizard(
          RequestStep.purpose,
          current,
          onChanged: (RequestDraft next) => current = next,
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(RequestWizardScreen)),
      );

      expect(find.text(l10n.reqPurposeNotarization), findsOneWidget);
      expect(find.text(l10n.reqPurposeConsultation), findsOneWidget);

      await tester.tap(
        find.byKey(const Key('request-purpose-option-consultation')),
      );
      await tester.pump();
      expect(current.purpose, AppointmentPurpose.consultation);
      expect(
        current.consultationDurationMinutes,
        ConsultationDuration.defaultMinutes,
        reason: 'the picker opens on a real length rather than on nothing',
      );
    });

    // CON-22: the length moved to the time step with the time it goes with.
    testWidgets('the time step prices the length for a consultation', (
      WidgetTester tester,
    ) async {
      RequestDraft current = const RequestDraft(
        purpose: AppointmentPurpose.consultation,
        consultationDurationMinutes: 30,
      );
      await pumpComponent(
        tester,
        wizard(
          RequestStep.time,
          current,
          onChanged: (RequestDraft next) => current = next,
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(RequestWizardScreen)),
      );

      // No mode is asked for a consultation: it is remote only.
      expect(find.text(l10n.reqModeInPersonLabel), findsNothing);

      // Every option carries its own price, because the length is the price.
      for (final int minutes in ConsultationDuration.options) {
        final Finder row = find.byKey(
          Key('request-consultation-length-$minutes'),
        );
        await tester.ensureVisible(row);
        await tester.pumpAndSettle();
        expect(row, findsOneWidget, reason: '$minutes minutes');
      }

      final Finder hour = find.byKey(
        const Key('request-consultation-length-60'),
      );
      await tester.ensureVisible(hour);
      await tester.pumpAndSettle();
      await tester.tap(hour);
      await tester.pump();
      expect(current.consultationDurationMinutes, 60);
    });

    testWidgets('the mode step keeps both modes for a notarisation', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        wizard(
          RequestStep.mode,
          const RequestDraft(
            purpose: AppointmentPurpose.notarization,
            documents: <RequestDocument>[
              RequestDocument(fileObjectIds: <String>['doc-1'], title: ''),
            ],
          ),
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(RequestWizardScreen)),
      );

      expect(find.text(l10n.reqModeInPersonLabel), findsOneWidget);
      expect(
        find.byKey(const Key('request-consultation-length')),
        findsNothing,
        reason: 'a notarisation is priced by the ENP at quote time',
      );
    });

    testWidgets('the review step shows the length and what it costs', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        wizard(
          RequestStep.review,
          const RequestDraft(
            purpose: AppointmentPurpose.consultation,
            consultationDurationMinutes: 60,
            mode: SessionMode.remote,
            clientRecordingRequested: false,
          ),
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(RequestWizardScreen)),
      );

      expect(find.text(l10n.reqPurposeConsultation), findsWidgets);
      expect(
        find.byKey(const Key('request-review-consultation-fee')),
        findsOneWidget,
      );
      expect(find.text(PhFormats.currency(100)), findsWidgets);
      expect(find.text(l10n.reqConsultationFeeNote), findsOneWidget);
    });
  });

  group('what leaves the phone', () {
    test(
      'a consultation sends its purpose, its length and no documents',
      () async {
        final _Captured captured = _Captured();
        final SubmittedRequest sent =
            await HttpRequestClient(shellLike(captured)).submit(
              const RequestDraft(
                purpose: AppointmentPurpose.consultation,
                consultationDurationMinutes: 90,
                mode: SessionMode.remote,
                clientRecordingRequested: true,
              ),
            );

        final Map<String, Object?> body =
            jsonDecode(jsonEncode(captured.options.single.data))
                as Map<String, Object?>;
        expect(body['appointmentPurpose'], 'consultation');
        expect(body['durationMinutes'], 90);
        expect(body['sessionMode'], 'remote');
        expect(
          body['documents'],
          isEmpty,
          reason: 'the create contract allows a consultation with no files',
        );
        expect(
          body['title'],
          'Consultation',
          reason:
              'the same word `resolveUploadRequestTitle` sends, so the lawyer reads one '
              'name for it on either client',
        );
        expect(sent.displayReference, 'APT-9');
      },
    );

    test(
      'a notarisation over video sends the default session length',
      () async {
        final _Captured captured = _Captured();
        await HttpRequestClient(shellLike(captured)).submit(
          const RequestDraft(
            purpose: AppointmentPurpose.notarization,
            documents: <RequestDocument>[
              RequestDocument(
                fileObjectIds: <String>['file-1'],
                title: 'Deed of Sale',
              ),
            ],
            mode: SessionMode.remote,
            clientRecordingRequested: false,
          ),
        );

        final Map<String, Object?> body =
            jsonDecode(jsonEncode(captured.options.single.data))
                as Map<String, Object?>;
        expect(body['appointmentPurpose'], 'notarization');
        expect(
          body['durationMinutes'],
          30,
          reason: 'the server stores it as quoteDurationMinutes',
        );
      },
    );

    test('a length off the ladder never leaves the phone', () async {
      final _Captured captured = _Captured();
      await expectLater(
        HttpRequestClient(shellLike(captured)).submit(
          const RequestDraft(
            purpose: AppointmentPurpose.consultation,
            consultationDurationMinutes: 45,
            mode: SessionMode.remote,
            clientRecordingRequested: false,
          ),
        ),
        throwsA(isA<Object>()),
      );
      expect(
        captured.options,
        isEmpty,
        reason:
            'refused here rather than sent, so nobody is told a request left that the '
            'server will reject',
      );
    });

    test('a notarisation with no files is still refused', () async {
      final _Captured captured = _Captured();
      await expectLater(
        HttpRequestClient(shellLike(captured)).submit(
          const RequestDraft(
            purpose: AppointmentPurpose.notarization,
            mode: SessionMode.remote,
            clientRecordingRequested: false,
          ),
        ),
        throwsA(isA<Object>()),
      );
      expect(captured.options, isEmpty);
    });
  });
}

/// Records what the client posted, and answers like the server would.
class _Captured implements HttpClientAdapter {
  final List<RequestOptions> options = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    this.options.add(options);
    return ResponseBody.fromString(
      '{"id":"a9","referenceNumber":"APT-9"}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
