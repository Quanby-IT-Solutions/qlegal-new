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
import 'package:mobile/features/enp/presentation/enp_external_payment_card.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

import 'enp_appointments_test.dart' show review;

const UserProfile _enp = UserProfile(
  id: 'enp-1',
  name: 'Test ENP',
  email: 'test@example.com',
  role: 'enp',
  appointmentsModuleEnabled: true,
);

const String _note = 'CTC requests are handled on the web for now.';

Map<String, dynamic> _ctc(String status, String stage) => review({
  'status': status,
  'enpId': 'enp-1',
  'title': 'Deed copy',
  'sessionMode': 'in_person',
  'quoteAppointmentId': 'apt-ctc',
  'ctc': {'stage': stage, 'referenceNo': 'CTC-1'},
});

/// The appointment the CTC quote created: nothing on it says it is a CTC.
final Map<String, dynamic> _shell = {
  'id': 'apt-ctc',
  'title': 'Deed copy',
  'status': 'quote_sent',
  'enpId': 'enp-1',
  'clientName': 'Ana',
  'sessionMode': 'in_person',
  'appointmentPurpose': 'notarization',
};

Dio _backend(Map<String, dynamic> row, List<RequestOptions> calls) {
  final dio = Dio();
  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (o, h) {
        calls.add(o);
        final Object body;
        if (o.path.endsWith('/document-review-requests')) {
          body = [row];
        } else if (o.path.endsWith('/review-1')) {
          body = row;
        } else if (o.path.endsWith('/appointments/apt-ctc')) {
          body = _shell;
        } else if (o.path.endsWith('/appointments')) {
          body = {
            'items': [_shell],
            'meta': {'totalPages': 1},
            'statusCounts': {'all': 1},
          };
        } else if (o.path.contains('review-request-estimate')) {
          body = {'totalTokens': 1, 'availableTokens': 3, 'tokenDebt': 0};
        } else {
          body = <String, dynamic>{};
        }
        h.resolve(Response(requestOptions: o, data: body, statusCode: 200));
      },
    ),
  );
  return dio;
}

Future<void> _mount(WidgetTester tester, Dio dio, Widget home) async {
  tester.view.physicalSize = const Size(390, 2400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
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
        home: home,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Widget _detail(String id, {required bool review}) => EnpAppointmentDetailScreen(
  id: id,
  review: review,
  profile: _enp,
  onClaim: (_) async {},
  onQuote: (_) async {},
  onCancel: (_) async {},
  fileBuilder: (_) => const SizedBox.shrink(),
);

void _expectNoActions() {
  for (final label in [
    'Send quote',
    'Reject',
    'Cancel quote',
    'Cancel appointment',
    'Approve',
  ]) {
    expect(find.text(label), findsNothing, reason: label);
  }
  expect(find.byType(EnpExternalPaymentCard), findsNothing);
}

void main() {
  test('CTC rows are labelled and filtered as on the web', () {
    final waiting = EnpRecord(_ctc('awaiting_enp_approval', 'received'));
    final approved = EnpRecord(_ctc('pending', 'approved_awaiting_payment'));
    final plain = EnpRecord(review({'status': 'pending'}));

    expect(waiting.statusLabel, 'For decision');
    expect(approved.statusLabel, 'Pending');
    expect(plain.isCtc, isFalse);
    expect(filterReviews([waiting, approved, plain], status: 'pending'), [
      approved,
      plain,
    ]);
    expect(
      filterReviews([
        waiting,
        approved,
        plain,
      ], status: 'awaiting_enp_approval'),
      [waiting],
    );
    expect(ctcLinkedIds([approved, plain]), {'apt-ctc'});
  });

  for (final (status, stage) in [
    ('awaiting_enp_approval', 'received'),
    ('pending', 'approved_awaiting_payment'),
    ('quote_sent', 'approved_awaiting_payment'),
  ]) {
    testWidgets('a $status CTC offers no action in list or detail', (
      tester,
    ) async {
      final calls = <RequestOptions>[];
      final dio = _backend(_ctc(status, stage), calls);

      await _mount(tester, dio, const EnpAppointmentsScreen(profile: _enp));
      expect(find.text('Certified copy request'), findsOneWidget);
      expect(find.text(_note), findsOneWidget);
      _expectNoActions();

      await _mount(tester, dio, _detail('review-1', review: true));
      expect(find.text(_note), findsWidgets);
      _expectNoActions();
      expect(calls.where((o) => o.method != 'GET'), isEmpty);
    });
  }

  testWidgets('the CTC quote appointment offers no action either', (
    tester,
  ) async {
    final calls = <RequestOptions>[];
    final dio = _backend(
      _ctc('quote_sent', 'approved_awaiting_payment'),
      calls,
    );

    await _mount(
      tester,
      dio,
      const EnpAppointmentsScreen(profile: _enp, initialTab: 0),
    );
    expect(find.text(_note), findsOneWidget);
    _expectNoActions();

    await _mount(tester, dio, _detail('apt-ctc', review: false));
    expect(find.text(_note), findsOneWidget);
    _expectNoActions();
    expect(calls.where((o) => o.method != 'GET'), isEmpty);
  });
}
