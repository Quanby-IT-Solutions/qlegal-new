import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/enp/presentation/enp_appointment_detail_screen.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

import 'enp_appointments_test.dart' show review;

/// IEN-6 (PAL-138): the two doors into the preparation screen.
const _enp = UserProfile(
  id: 'enp-1',
  name: 'Notary One',
  email: 'enp@example.com',
  role: 'enp',
  identityStatus: IdentityStatus.verified,
  appointmentsModuleEnabled: true,
);

Map<String, dynamic> _approvedQuicksign() => review({
  'id': 'review-1',
  'status': 'approved',
  'approvedPath': 'quicksign',
  'sessionMode': 'in_person',
  'enpId': 'enp-1',
  'activeQuicksignProjectId': 'p1',
  'sessionSignerRoles': ['enp', 'principal'],
  'files': [
    {
      'fileObjectId': 'f1',
      'displayName': 'Affidavit',
      'sortOrder': 1,
      'quicksignProjectId': 'p1',
    },
  ],
});

Dio _dio(List<RequestOptions> calls) => Dio()
  ..interceptors.add(
    InterceptorsWrapper(
      onRequest: (o, h) {
        calls.add(o);
        final Object body;
        if (o.path.endsWith('/quicksign/p1')) {
          body = {
            'id': 'p1',
            'title': 'Affidavit',
            'status': 'draft',
            'signingMode': 'live',
            'doconchainProjectUuid': 'dc-1',
            'appointmentId': null,
            'plotCompletedAt': null,
            'signatories': <Object?>[],
          };
        } else if (o.path.endsWith('/in-person-sessions')) {
          body = [
            {
              'id': 'p1',
              'title': 'Affidavit',
              'status': 'draft',
              'appointmentId': null,
              'signatories': <Object?>[],
            },
          ];
        } else if (o.path.endsWith('/document-review-requests')) {
          body = [_approvedQuicksign()];
        } else if (o.path.endsWith('/document-review-requests/review-1')) {
          body = _approvedQuicksign();
        } else {
          body = {
            'items': <Object?>[],
            'meta': {'totalPages': 1},
            'statusCounts': {'all': 0},
          };
        }
        h.resolve(Response(requestOptions: o, data: body, statusCode: 200));
      },
    ),
  );

Future<void> _mount(WidgetTester tester, Dio dio, Widget home) async {
  tester.view.physicalSize = const Size(402, 874);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    ProviderScope(
      retry: (int _, Object _) => null,
      overrides: [
        enpAppointmentEventsProvider.overrideWith(
          (ref) => const Stream.empty(),
        ),
        enpAppointmentsClientProvider.overrideWithValue(
          EnpAppointmentsClient(dio),
        ),
        enpIenSessionClientProvider.overrideWithValue(EnpIenSessionClient(dio)),
      ],
      child: MaterialApp(
        theme: AppTheme.light(),
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        home: home,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('Open IEN session on the detail opens the preparation screen', (
    tester,
  ) async {
    final calls = <RequestOptions>[];
    await _mount(
      tester,
      _dio(calls),
      EnpAppointmentDetailScreen(
        id: 'review-1',
        review: true,
        profile: _enp,
        onClaim: (_) async {},
        onQuote: (_) async {},
        onCancel: (_) async {},
        fileBuilder: (_) => const SizedBox(),
      ),
    );
    final button = find.widgetWithText(FilledButton, 'Open IEN session');
    await tester.ensureVisible(button);
    await tester.pumpAndSettle();
    await tester.tap(button);
    await tester.pumpAndSettle();
    expect(find.text('In-person session'), findsOneWidget);
    expect(find.text('Affidavit'), findsWidgets);
    expect(calls.any((c) => c.path.endsWith('/quicksign/p1')), isTrue);
    // The old path asked for the signing link; preparation must not.
    expect(calls.any((c) => c.path.contains('ien-sign-url')), isFalse);
  });

  testWidgets('a row on the In-person sessions tab opens it by project id', (
    tester,
  ) async {
    final calls = <RequestOptions>[];
    await _mount(
      tester,
      _dio(calls),
      const EnpAppointmentsScreen(profile: _enp),
    );
    await tester.tap(find.text('In-person sessions').first);
    await tester.pumpAndSettle();
    final button = find.widgetWithText(FilledButton, 'Prepare session');
    await tester.ensureVisible(button);
    await tester.pumpAndSettle();
    await tester.tap(button);
    await tester.pumpAndSettle();
    expect(find.text('In-person session'), findsOneWidget);
    expect(calls.any((c) => c.path.endsWith('/quicksign/p1')), isTrue);
  });
}
