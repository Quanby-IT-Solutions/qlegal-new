import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_appointment_detail_screen.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

import 'enp_appointments_test.dart' show review;

/// FLOW-5 (PAL-192) AC 2, on the notary's phone.
///
/// Walked 10/29 on stg-qlegal (request E5167289): the purpose the client typed showed in
/// the quote sheet, but the notary's request card and appointment detail never named it,
/// and the detail read "Quote: Not quoted yet" for a PHP 0 quote the client had accepted.
const UserProfile _enp = UserProfile(
  id: 'enp-1',
  name: 'Test ENP',
  email: 'test@example.com',
  role: 'enp',
  appointmentsModuleEnabled: true,
);

const String _purpose = 'Bank requirement FLOW-5';

final Map<String, dynamic> _file = <String, dynamic>{
  'fileObjectId': 'file-1',
  'displayName': 'Affidavit-of-Loss',
  'sizeBytes': 51837,
  'feePhp': 0,
  'feeRemarks': 'Pro bono or legal aid',
  'purposeOfNotarization': _purpose,
};

Dio _backend(Map<String, dynamic> record) => Dio()
  ..interceptors.add(
    InterceptorsWrapper(
      onRequest: (RequestOptions o, RequestInterceptorHandler h) {
        final Object body = o.path.endsWith('/document-review-requests')
            ? <Object>[record]
            : o.path.endsWith('/review-1')
            ? record
            : o.path.endsWith('/in-person-sessions')
            ? <Object>[]
            : <String, Object>{
                'items': <Object>[],
                'meta': <String, Object>{'totalPages': 1},
                'statusCounts': <String, Object>{'all': 0},
              };
        h.resolve(Response<Object>(requestOptions: o, data: body));
      },
    ),
  );

Future<void> _mount(WidgetTester tester, Dio dio, Widget home) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        enpAppointmentEventsProvider.overrideWith(
          (Ref ref) => const Stream<int>.empty(),
        ),
        enpAppointmentsClientProvider.overrideWithValue(
          EnpAppointmentsClient(dio),
        ),
      ],
      child: MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: AppTheme.light(),
        home: home,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('FLOW5-E01 the request card names each document\'s purpose', (
    WidgetTester tester,
  ) async {
    await _mount(
      tester,
      _backend(
        review(<String, dynamic>{
          'status': 'pending',
          'enpId': 'enp-1',
          'files': <Object>[_file],
        }),
      ),
      const EnpAppointmentsScreen(profile: _enp),
    );
    expect(find.text('Purpose: $_purpose'), findsOneWidget);
  });

  testWidgets(
    'FLOW5-E02 a sent PHP 0 quote reads PHP 0, not "Not quoted yet"',
    (WidgetTester tester) async {
      await _mount(
        tester,
        _backend(
          review(<String, dynamic>{
            'status': 'quote_sent',
            'enpId': 'enp-1',
            'enpName': 'Test ENP',
            'quoteSentAt': '2026-10-29T09:19:39.528Z',
            'quoteTotalPhp': null,
            'files': <Object>[_file],
          }),
        ),
        EnpAppointmentDetailScreen(
          id: 'review-1',
          review: true,
          profile: _enp,
          onClaim: (_) async {},
          onQuote: (_) async {},
          onCancel: (_) async {},
          fileBuilder: (_) => const Text('File'),
        ),
      );
      expect(find.text('Not quoted yet'), findsNothing);
      expect(find.text('₱0'), findsOneWidget);
    },
  );

  testWidgets('FLOW5-E03 an unsent quote still says so', (
    WidgetTester tester,
  ) async {
    await _mount(
      tester,
      _backend(
        review(<String, dynamic>{
          'status': 'pending',
          'enpId': 'enp-1',
          'files': <Object>[_file],
        }),
      ),
      EnpAppointmentDetailScreen(
        id: 'review-1',
        review: true,
        profile: _enp,
        onClaim: (_) async {},
        onQuote: (_) async {},
        onCancel: (_) async {},
        fileBuilder: (_) => const Text('File'),
      ),
    );
    expect(find.text('Not quoted yet'), findsOneWidget);
  });
}
