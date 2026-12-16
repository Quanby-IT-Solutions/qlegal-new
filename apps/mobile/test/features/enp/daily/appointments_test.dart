import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

const UserProfile _enp = UserProfile(
  id: 'enp-1',
  name: 'Test ENP',
  email: 'test@example.com',
  role: 'enp',
  appointmentsModuleEnabled: true,
  identityStatus: IdentityStatus.verified,
);

Map<String, dynamic> _session(
  String id,
  String client,
  DateTime at,
  String status,
) => {
  'id': id,
  'title': 'Deed $id',
  'status': status,
  'appointmentPurpose': 'notarization',
  'sessionMode': 'remote',
  'clientName': client,
  'scheduledAt': at.toUtc().toIso8601String(),
  'durationMinutes': 30,
  'documentsCount': 1,
};

Future<List<RequestOptions>> _mount(
  WidgetTester tester,
  List<Map<String, dynamic>> items, {
  Map<String, int> counts = const {'all': 3, 'pending': 1, 'confirmed': 2},
  int totalPages = 1,
}) async {
  tester.view.physicalSize = const Size(390, 1800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final calls = <RequestOptions>[];
  final dio = Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          calls.add(o);
          final Object body = o.path.endsWith('/appointments')
              ? {
                  'items': items,
                  'meta': {'totalPages': totalPages},
                  'statusCounts': counts,
                }
              : o.path.endsWith('/document-review-requests') ||
                    o.path.endsWith('/in-person-sessions')
              ? <Object?>[]
              : {
                  'items': [],
                  'meta': {'totalPages': 1},
                  'statusCounts': {},
                };
          h.resolve(Response(requestOptions: o, data: body, statusCode: 200));
        },
      ),
    );
  await tester.pumpWidget(
    ProviderScope(
      overrides: <Override>[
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
        home: const EnpAppointmentsScreen(profile: _enp, initialTab: 0),
      ),
    ),
  );
  await tester.pumpAndSettle();
  await tester.pump(const Duration(milliseconds: 100));
  await tester.pumpAndSettle();
  return calls;
}

void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  final today = DateTime.now().add(const Duration(minutes: 5));
  final later = DateTime.now().add(const Duration(days: 3));

  testWidgets(
    'the stat strip reads Total, Awaiting and Booked from the status counts',
    (tester) async {
      await _mount(tester, [
        _session('a', 'Ana', today, 'confirmed'),
        _session('b', 'Ben', later, 'pending'),
      ]);
      final strip = find.byKey(const Key('enp-appts-stats'));
      expect(strip, findsOneWidget);
      for (final label in [
        DailyStrings.statTotal(l10n),
        DailyStrings.statAwaiting(l10n),
        DailyStrings.statBooked(l10n),
      ]) {
        expect(
          find.descendant(of: strip, matching: find.text(label)),
          findsOneWidget,
        );
      }
      expect(
        find.descendant(of: strip, matching: find.text('3')),
        findsOneWidget,
      );
    },
  );

  testWidgets('sessions are grouped under day headers, latest day first', (
    tester,
  ) async {
    await _mount(tester, [
      _session('b', 'Ben', later, 'confirmed'),
      _session('a', 'Ana', today, 'confirmed'),
    ]);
    expect(find.textContaining(DailyStrings.today(l10n).toUpperCase()), findsWidgets);
    final ana = tester.getTopLeft(find.textContaining('Ana').first).dy;
    final ben = tester.getTopLeft(find.textContaining('Ben').first).dy;
    // Sessions list newest schedule first (MQA-10), so the later day sits above today.
    expect(ben < ana, isTrue);
  });

  testWidgets(
    'a pending session confirms inline and cancels from its menu only',
    (tester) async {
      await _mount(tester, [
        {..._session('b', 'Ben', later, 'pending'), 'documentsCount': 0},
      ]);
      expect(find.widgetWithText(FilledButton, 'Confirm'), findsOneWidget);
      expect(find.text('Cancel'), findsNothing);
      await tester.tap(find.byKey(const Key('enp-row-more-b')));
      await tester.pumpAndSettle();
      expect(find.text('Cancel'), findsOneWidget);
    },
  );

  testWidgets('search narrows the loaded rows by client', (tester) async {
    await _mount(tester, [
      _session('a', 'Ana', today, 'confirmed'),
      _session('b', 'Ben', later, 'confirmed'),
    ]);
    await tester.enterText(find.byKey(const Key('q-search-field')), 'ben');
    await tester.pumpAndSettle();
    expect(find.textContaining('Ana'), findsNothing);
    expect(find.textContaining('Ben'), findsWidgets);
  });

  testWidgets(
    'a status filter is sent to the API, shown as a chip and clearable',
    (tester) async {
      final calls = await _mount(tester, [
        _session('a', 'Ana', today, 'confirmed'),
      ]);
      await tester.tap(find.byKey(const Key('q-filter-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirmed').last);
      await tester.tap(find.byKey(const Key('q-filter-apply')));
      await tester.pumpAndSettle();
      expect(
        calls
            .where((o) => o.path.endsWith('/appointments'))
            .last
            .queryParameters['status'],
        'confirmed',
      );
      expect(find.text(DailyStrings.statusChip(l10n, 'Confirmed')), findsOneWidget);
      await tester.tap(find.text('Clear all'));
      await tester.pumpAndSettle();
      expect(find.text(DailyStrings.statusChip(l10n, 'Confirmed')), findsNothing);
    },
  );

  testWidgets('a further page loads on demand and is appended', (tester) async {
    final calls = await _mount(tester, [
      _session('a', 'Ana', today, 'confirmed'),
    ], totalPages: 2);
    await tester.scrollUntilVisible(
      find.byKey(const Key('enp-appts-load-more')),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.byKey(const Key('enp-appts-load-more')));
    await tester.pumpAndSettle();
    final pages = calls
        .where((o) => o.path.endsWith('/appointments'))
        .map((o) => o.queryParameters['page']);
    expect(pages, contains(2));
  });

  testWidgets('the calendar toggle switches the list view', (tester) async {
    await _mount(tester, [_session('a', 'Ana', today, 'confirmed')]);
    await tester.tap(find.byKey(const Key('enp-appts-view-toggle')));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('enp-appts-view-toggle')), findsOneWidget);
  });
}
