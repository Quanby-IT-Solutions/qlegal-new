import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/presentation/widgets/request_sent_screen.dart';
import 'package:mobile/features/session/presentation/widgets/session_exit_dialog.dart';

import '../../support/harness.dart';

/// The consultation copy sweep from the PAL-72 device pass (2026-10-07).
///
/// The gate cannot see copy, so these assert the sentences themselves: a consultation
/// reads as a consultation, and a notarisation reads exactly as it did.
void main() {
  group('CON copy sweep — a consultation is not called a notarization', () {
    test(
      'CONCOPY-T01: the sent request carries the purpose the server recorded',
      () {
        expect(
          SubmittedRequest.fromJson(<String, Object?>{
            'id': 'r-1',
            'appointmentPurpose': 'consultation',
          })!.purpose,
          AppointmentPurpose.consultation,
        );
        expect(
          SubmittedRequest.fromJson(<String, Object?>{'id': 'r-2'})!.purpose,
          AppointmentPurpose.notarization,
        );
      },
    );

    testWidgets('CONCOPY-T02: the sent screen names a consultation request', (
      WidgetTester tester,
    ) async {
      await pumpComponentRaw(
        tester,
        RequestSentScreen(
          request: const SubmittedRequest(
            id: 'r-1',
            purpose: AppointmentPurpose.consultation,
          ),
          onDone: () {},
        ),
      );
      expect(
        find.text('Your consultation request has been submitted successfully.'),
        findsOneWidget,
      );
      expect(find.textContaining('notarization request'), findsNothing);
      expect(find.textContaining('notary'), findsNothing);
    });

    testWidgets('CONCOPY-T03: a notarisation sent screen is unchanged', (
      WidgetTester tester,
    ) async {
      await pumpComponentRaw(
        tester,
        RequestSentScreen(
          request: const SubmittedRequest(id: 'r-1'),
          onDone: () {},
        ),
      );
      expect(
        find.text('Your notarization request has been submitted successfully.'),
        findsOneWidget,
      );
    });

    testWidgets(
      'CONCOPY-T04: the lawyer exit dialog on a consultation has no notarization to finish',
      (WidgetTester tester) async {
        await pumpComponentRaw(
          tester,
          SessionExitDialog(onEndSession: () async {}, isConsultation: true),
        );
        expect(
          find.text(
            'Leave to exit this call, or end the consultation for everyone '
            'when you are done.',
          ),
          findsOneWidget,
        );
        expect(find.textContaining('notarization'), findsNothing);
      },
    );

    testWidgets('CONCOPY-T05: the notarisation exit dialog is unchanged', (
      WidgetTester tester,
    ) async {
      await pumpComponentRaw(
        tester,
        SessionExitDialog(onEndSession: () async {}),
      );
      expect(
        find.text(
          'Leave to exit this call, or end the session for everyone once '
          'notarization is finished.',
        ),
        findsOneWidget,
      );
    });

    test('CONCOPY-T06: an open consultation awaits a lawyer, not a notary', () {
      EnpRecord open(String purpose) => EnpRecord(<String, dynamic>{
        'id': 'a-1',
        'status': 'open',
        'appointmentPurpose': purpose,
      });
      expect(open('consultation').statusLabel, 'Awaiting lawyer');
      expect(open('notarization').statusLabel, 'Awaiting notary');
    });
  });
}
