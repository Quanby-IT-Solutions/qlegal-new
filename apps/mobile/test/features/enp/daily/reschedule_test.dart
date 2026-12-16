import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/features/enp/presentation/daily/enp_reschedule.dart';
import 'package:mobile/features/enp/presentation/enp_appointment_detail_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

const UserProfile _enp = UserProfile(
  id: 'enp-1',
  name: 'Notary',
  email: 'enp@example.com',
  role: 'enp',
  identityStatus: IdentityStatus.verified,
);

Map<String, dynamic> _parent({String status = 'confirmed'}) => {
  'id': 'parent',
  'title': 'Split session',
  'status': status,
  'enpId': 'enp-1',
  'sessionMode': 'remote',
  'childAppointmentIds': ['child'],
  'sessionSignerSlots': [
    {
      'role': 'principal',
      'name': 'Maria',
      'scheduledAt': '2099-03-10T02:00:00Z',
    },
    {'role': 'enp', 'scheduledAt': '2099-03-10T02:00:00Z'},
  ],
};

void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  test('a split child is rescheduled through its parent', () {
    expect(rescheduleTargetId('child', 'parent'), 'parent');
    expect(rescheduleTargetId('child', ''), 'child');
    expect(rescheduleTargetId('solo', '  '), 'solo');
  });

  test('a consultation reschedule is a PUT of scheduledAt', () async {
    final calls = <RequestOptions>[];
    final dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            calls.add(o);
            h.resolve(Response<Object?>(requestOptions: o, statusCode: 200));
          },
        ),
      );
    await rescheduleConsultation(dio, 'c-1', DateTime.utc(2099, 3, 10, 2));
    expect(calls.single.method, 'PUT');
    expect(
      calls.single.path,
      endsWith('/appointments/c-1/consultation-schedule'),
    );
    expect(calls.single.data, {'scheduledAt': '2099-03-10T02:00:00.000Z'});
  });

  group('sheet', () {
    Future<void> open(
      WidgetTester tester,
      void Function(Map<int, DateTime>?) onResult, {
      String? liveWarning,
    }) async {
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          theme: AppTheme.light(),
          home: Builder(
            builder: (context) => Scaffold(
              body: Center(
                child: TextButton(
                  onPressed: () async => onResult(
                    await showRescheduleSheet(
                      context,
                      title: DailyStrings.rescheduleTitle(l10n),
                      liveWarning: liveWarning,
                      entries: [
                        RescheduleEntry(
                          label: 'Principal · Maria',
                          current: DateTime(2099, 3, 10, 10),
                        ),
                        RescheduleEntry(
                          label: 'Witness · Jose',
                          current: DateTime(2099, 3, 10, 10),
                        ),
                      ],
                    ),
                  ),
                  child: Text('open'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
    }

    FilledButton save(WidgetTester tester) =>
        tester.widget<FilledButton>(find.byKey(const Key('reschedule-save')));

    testWidgets('states the Qredit policy and cannot save an unchanged time', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(390, 1000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await open(tester, (_) {}, liveWarning: 'Closes the live meeting.');

      expect(find.byKey(const Key('reschedule-policy')), findsOneWidget);
      expect(find.textContaining('1 Qredit (PHP 50)'), findsOneWidget);
      expect(find.text('Closes the live meeting.'), findsOneWidget);
      expect(find.text('Principal · Maria'), findsOneWidget);
      expect(find.text('Witness · Jose'), findsOneWidget);
      expect(save(tester).onPressed, isNull);

      // Picking the date it already has changes nothing.
      await tester.tap(find.byKey(const Key('reschedule-date-0')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(save(tester).onPressed, isNull);
    });

    testWidgets('a new date enables Save and returns only the changed signer', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(390, 1000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      Map<int, DateTime>? result;
      var closed = false;
      await open(tester, (r) {
        result = r;
        closed = true;
      });

      await tester.tap(find.byKey(const Key('reschedule-date-1')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('20'));
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(save(tester).onPressed, isNotNull);

      await tester.tap(find.byKey(const Key('reschedule-save')));
      await tester.pumpAndSettle();
      expect(closed, isTrue);
      expect(result!.keys, [1]);
      expect(result![1], DateTime(2099, 3, 20, 10));
    });

    testWidgets('Cancel closes without a result', (tester) async {
      tester.view.physicalSize = const Size(390, 1000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      Map<int, DateTime>? result = {0: DateTime(2000)};
      await open(tester, (r) => result = r);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(result, isNull);
    });
  });

  testWidgets('a split child saves against its parent appointment', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final calls = <RequestOptions>[];
    final dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            calls.add(o);
            final Object body = o.path.endsWith('/appointments/parent')
                ? _parent()
                : o.path.endsWith('/appointments/child')
                ? {
                    ..._parent(),
                    'id': 'child',
                    'parentAppointmentId': 'parent',
                    'childAppointmentIds': <String>[],
                  }
                : <String, Object?>{};
            h.resolve(
              Response<Object?>(requestOptions: o, data: body, statusCode: 200),
            );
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
          home: EnpAppointmentDetailScreen(
            id: 'child',
            review: false,
            profile: _enp,
            onClaim: (_) async {},
            onQuote: (_) async {},
            onCancel: (_) async {},
            fileBuilder: (_) => const SizedBox(),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('enp-detail-more')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Reschedule').last);
    await tester.pumpAndSettle();
    // The parent was read to build the signer sections.
    expect(
      calls.where((o) => o.path.endsWith('/appointments/parent')),
      isNotEmpty,
    );
    expect(find.textContaining('Maria'), findsOneWidget);

    await tester.tap(find.byKey(const Key('reschedule-date-0')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('20'));
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('reschedule-save')));
    await tester.pumpAndSettle();

    final put = calls.singleWhere((o) => o.method == 'PUT');
    expect(put.path, endsWith('/appointments/parent/ren-signer-slots'));
    expect(
      calls.where((o) => o.method == 'PUT' && o.path.contains('/child')),
      isEmpty,
    );
    await tester.pumpWidget(const SizedBox());
  });
}
