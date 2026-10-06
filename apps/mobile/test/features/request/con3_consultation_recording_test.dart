import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

import '../../support/harness.dart';
import 'wir14_test.dart' show shellLike;

/// CON-3 (PAL-54) — a consultation is never asked about recording.
///
/// The server refuses to record a consultation (`sessions.service.ts`, "Server recording is
/// not used for consultation sessions") and still adds a Qredit for the opt-in
/// (`estimateConsultationSessionTokenCharge`). So the question on the phone could only ever
/// buy nothing. These pin the client half: the question is not drawn, the draft does not
/// wait for an answer to it, and `true` never leaves the phone for a consultation.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Widget modeStep(RequestDraft draft) => RequestWizardScreen(
    step: RequestStep.mode,
    draft: draft,
    onBack: () {},
    onDraftChanged: (RequestDraft _) {},
    onAdvance: () {},
  );

  testWidgets(
    'CON3-T01: the mode step asks about recording for a remote notarisation only',
    (WidgetTester tester) async {
      await pumpComponent(
        tester,
        modeStep(
          const RequestDraft(
            purpose: AppointmentPurpose.consultation,
            consultationDurationMinutes: 30,
            mode: SessionMode.remote,
          ),
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      expect(
        find.byKey(const Key('request-mode-recording')),
        findsNothing,
        reason: 'the server never records a consultation',
      );

      await pumpComponent(
        tester,
        modeStep(
          const RequestDraft(
            purpose: AppointmentPurpose.notarization,
            mode: SessionMode.remote,
          ),
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      expect(find.byKey(const Key('request-mode-recording')), findsOneWidget);
    },
  );

  test('CON3-T02: a remote consultation is complete at the mode step with no '
      'recording answer', () {
    const RequestDraft draft = RequestDraft(
      purpose: AppointmentPurpose.consultation,
      consultationDurationMinutes: 30,
      mode: SessionMode.remote,
    );
    expect(draft.clientRecordingRequested, isNull);
    expect(draft.isComplete(RequestStep.mode), isTrue);

    // A remote notarisation still waits for the answer.
    expect(
      const RequestDraft(
        purpose: AppointmentPurpose.notarization,
        mode: SessionMode.remote,
      ).isComplete(RequestStep.mode),
      isFalse,
    );
  });

  test('CON3-T03: switching a recording opt-in to a consultation drops it', () {
    const RequestDraft notarisation = RequestDraft(
      purpose: AppointmentPurpose.notarization,
      mode: SessionMode.remote,
      clientRecordingRequested: true,
    );
    final RequestDraft consultation = notarisation.withPurpose(
      AppointmentPurpose.consultation,
    );
    expect(consultation.clientRecordingRequested, isNull);
    expect(consultation.recordingPreferenceToSend, isFalse);
  });

  test(
    'CON3-T04: a consultation submit never carries clientRecordingRequested: true',
    () async {
      final _Captured captured = _Captured();
      // A draft restored from before this change can still hold `true`.
      await HttpRequestClient(shellLike(captured)).submit(
        const RequestDraft(
          purpose: AppointmentPurpose.consultation,
          consultationDurationMinutes: 30,
          mode: SessionMode.remote,
          clientRecordingRequested: true,
        ),
      );
      final Map<String, Object?> body =
          jsonDecode(jsonEncode(captured.options.single.data))
              as Map<String, Object?>;
      expect(body.containsKey('clientRecordingRequested'), isTrue);
      expect(body['clientRecordingRequested'], isFalse);
    },
  );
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
