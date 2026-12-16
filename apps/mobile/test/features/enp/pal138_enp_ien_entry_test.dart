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
import 'package:mobile/features/session/data/edst_receipts_client.dart';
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

/// One stamped document; the receipt is saved when [saved].
Map<String, Object?> _edst({required bool saved}) => {
  'editable': true,
  'documents': [
    {
      'fileObjectId': 'f1',
      'displayName': 'Affidavit',
      'amountPhp': 30,
      if (saved) ...{
        'atcCode': 'DO110',
        'transactionNo': 'T-1',
        'paidAt': '2026-12-01T02:00:00Z',
      },
    },
  ],
};

Dio _dio(
  List<RequestOptions> calls, {
  Map<String, Object?> edst = const {
    'editable': true,
    'documents': <Object?>[],
  },
  bool reviewed = false,
}) => Dio()
  ..interceptors.add(
    InterceptorsWrapper(
      onRequest: (o, h) {
        calls.add(o);
        final Object body;
        if (o.path.endsWith('/edst-documents')) {
          body = edst;
        } else if (o.path.endsWith('/appointments/apt-1')) {
          body = {
            'id': 'apt-1',
            'status': 'confirmed',
            'sessionMode': 'in_person',
            'kind': 'standard',
            'enpId': 'enp-1',
          };
        } else if (o.path.endsWith('/quicksign/p1')) {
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
          body = [
            {..._approvedQuicksign(), 'quoteAppointmentId': 'apt-1'},
          ];
        } else if (o.path.endsWith('/document-review-requests/review-1')) {
          body = {
            ..._approvedQuicksign(),
            if (reviewed) 'detailsReviewedAt': '2026-12-01T02:05:00Z',
          };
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
        reviewEdstReceiptsClientProvider.overrideWithValue(
          EdstReceiptsClient(dio, resource: 'document-review-requests'),
        ),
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

EnpAppointmentDetailScreen _detail({
  String id = 'review-1',
  bool review = true,
}) => EnpAppointmentDetailScreen(
  id: id,
  review: review,
  profile: _enp,
  onClaim: (_) async {},
  onQuote: (_) async {},
  onCancel: (_) async {},
  fileBuilder: (_) => const SizedBox(),
);

FilledButton _openButton(WidgetTester tester) => tester.widget<FilledButton>(
  find.widgetWithText(FilledButton, 'Open IEN session'),
);

void main() {
  testWidgets('an unsaved eDST receipt keeps Open IEN session closed', (
    tester,
  ) async {
    final calls = <RequestOptions>[];
    await _mount(tester, _dio(calls, edst: _edst(saved: false)), _detail());
    expect(_openButton(tester).onPressed, isNull);
    // The entry card says why instead of "Ready" (spec section 4.17 screen 1).
    expect(find.byKey(const Key('enp-ien-entry-card')), findsOneWidget);
    expect(find.text('Ready'), findsNothing);
    expect(
      find.textContaining('Review details and EDST in View Details first'),
      findsOneWidget,
    );
    final add = find.widgetWithText(OutlinedButton, 'Add eDST details');
    await tester.ensureVisible(add);
    await tester.pumpAndSettle();
    await tester.tap(add);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-edst-sheet')), findsOneWidget);
    expect(
      calls.any(
        (c) => c.path.endsWith(
          '/document-review-requests/review-1/edst-documents',
        ),
      ),
      isTrue,
    );
  });

  testWidgets('saved and reviewed eDST receipts open it', (tester) async {
    await _mount(
      tester,
      _dio([], edst: _edst(saved: true), reviewed: true),
      _detail(),
    );
    expect(_openButton(tester).onPressed, isNotNull);
    expect(find.text('Edit eDST details'), findsOneWidget);
    expect(find.text('Ready'), findsOneWidget);
  });

  testWidgets('the paid IEN booking offers it too', (tester) async {
    await _mount(tester, _dio([]), _detail(id: 'apt-1', review: false));
    expect(_openButton(tester).onPressed, isNotNull);
  });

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
