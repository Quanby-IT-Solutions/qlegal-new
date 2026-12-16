import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

import 'enp_appointments_test.dart' show review;

/// A quoted request card says "Proof submitted" while the client's receipt waits.
/// MQA-13 I (iOS walk, 2026-11-06; measured again 11/9): the notary's Dashboard and
/// Appointments put the header 16 pt from the top, every other tab 24 pt
/// (`AppLayout.pagePadding`), so the profile button jumped 8 pt between tabs.
void main() {
  const enp = UserProfile(
    id: 'enp-1',
    name: 'Test ENP',
    email: 'test@example.com',
    role: 'enp',
    appointmentsModuleEnabled: true,
  );

  Future<void> mount(
    WidgetTester tester,
    String proofStatus, {
    bool paid = false,
  }) async {
    tester.view.physicalSize = const Size(402, 874);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            final Object body;
            if (o.path.contains('booking-quote/payment')) {
              body = {
                'paid': paid,
                'externalPayment': {'proofStatus': proofStatus},
              };
            } else if (o.path.endsWith('/document-review-requests')) {
              body = [
                review({
                  'status': 'quote_sent',
                  'enpId': 'enp-1',
                  'quoteAppointmentId': 'quote-appt',
                }),
              ];
            } else if (o.path.contains('review-request-estimate')) {
              body = {'totalTokens': 0, 'availableTokens': 0, 'tokenDebt': 0};
            } else {
              body = {
                'items': [],
                'meta': {'totalPages': 1},
                'statusCounts': {'all': 0},
              };
            }
            h.resolve(Response(requestOptions: o, data: body, statusCode: 200));
          },
        ),
      );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          enpAppointmentEventsProvider.overrideWith(
            (ref) => const Stream.empty(),
          ),
          enpAppointmentsClientProvider.overrideWithValue(
            EnpAppointmentsClient(dio),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          theme: AppTheme.light(),
          home: const EnpAppointmentsScreen(profile: enp),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'MQA13-I Appointments starts its header where every other tab does',
    (tester) async {
      await mount(tester, 'none');
      final Rect toggle = tester.getRect(
        find.byKey(const Key('enp-appts-view-toggle')),
      );
      // The title row's controls are 48 dp tall, centred on the first row.
      expect(toggle.top, lessThan(AppLayout.pagePadding.top + 48));
      expect(toggle.top, greaterThanOrEqualTo(AppLayout.pagePadding.top - 1));
      // Let the Qredit estimate request of the review card finish.
      await tester.pumpAndSettle();
    },
  );
}
