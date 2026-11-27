import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';

/// QA D5 — a QSIGN signing link opened from outside the app (App Links / Universal
/// Links) lands where the same link opened from a message does: the in-app sign page.
void main() {
  group('QSIGN signing link from the OS', () {
    test('keeps the document and role', () {
      final Uri link = Uri.parse(
        'https://merged-notarioph.quanbyit.com/appointments/a1/qsign-sign'
        '?documentFileId=f9&role=witness',
      );
      expect(
        AppRoutes.qsignSignTarget('a1', link),
        '/appointments/a1/ien-sign?documentFileId=f9&role=witness',
      );
    });

    test('without a document or role, the page picks its defaults', () {
      expect(
        AppRoutes.qsignSignTarget(
          'a1',
          Uri.parse('https://x.example/appointments/a1/qsign-sign'),
        ),
        '/appointments/a1/ien-sign',
      );
    });

    test('blank query values are dropped rather than passed on', () {
      expect(
        AppRoutes.qsignSignTarget(
          'a1',
          Uri.parse('/appointments/a1/qsign-sign?documentFileId=%20&role='),
        ),
        '/appointments/a1/ien-sign',
      );
    });

    test('agrees with the in-message parser', () {
      final Uri link = Uri.parse(
        'https://x.example/appointments/a1/qsign-sign?documentFileId=f9&role=enp',
      );
      final AppointmentLink parsed = appointmentLinkFrom(link)!;
      expect(
        AppRoutes.qsignSignTarget('a1', link),
        AppRoutes.ienSignFor(
          parsed.appointmentId,
          documentFileId: parsed.documentFileId,
          role: parsed.role,
        ),
      );
    });

    test('the route pattern is the path the platforms register', () {
      expect(AppRoutes.qsignSign, '/appointments/:id/qsign-sign');
    });
  });
}
