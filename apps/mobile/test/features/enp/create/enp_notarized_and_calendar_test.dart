import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/features/delivery/presentation/screens/certified_copy_route.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/calendar/enp_appointments_calendar_view.dart';
import 'package:mobile/features/enp/presentation/my_documents/enp_notarized_list_screen.dart';

class _Rows extends SignedDocuments {
  @override
  Future<List<SignedDocumentRecord>> build() async => <SignedDocumentRecord>[
    SignedDocumentRecord(
      id: 'a1:f1',
      appointmentId: 'a1',
      documentFileId: 'f1',
      documentTitle: 'Deed of Sale',
      enpName: 'Maria Santos',
      documentType: 'Deed',
      registryEntryHint: 'Book 6 / Entry 103',
      registryActId: 'act-1',
      documentCode: 'DOC-123',
      completedAt: DateTime(2026, 3, 1),
    ),
    SignedDocumentRecord(
      id: 'a2:f2',
      appointmentId: 'a2',
      documentFileId: 'f2',
      documentTitle: 'Affidavit',
      enpName: 'Maria Santos',
      completedAt: DateTime(2026, 2, 1),
      voidRequest: const VoidRequest(stage: VoidStage.voided),
    ),
  ];
}

Widget _app(Widget home, {List<Override> overrides = const <Override>[]}) =>
    ProviderScope(
      overrides: overrides,
      child: MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: home,
      ),
    );

void main() {

  testWidgets('notarized list: rows and the row actions, no certified copy', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(390, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      _app(
        const EnpNotarizedListScreen(),
        overrides: [signedDocumentsProvider.overrideWith(_Rows.new)],
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Deed of Sale'), findsOneWidget);
    expect(find.text('Affidavit'), findsOneWidget);
    expect(find.text('Notarized'), findsWidgets);
    expect(find.text('Voided'), findsOneWidget);

    await tester.tap(find.byKey(const Key('notarized-a1:f1')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('notarized-action-download')), findsOneWidget);
    expect(find.byKey(const Key('notarized-action-share')), findsOneWidget);
    expect(find.byKey(const Key('notarized-action-verify')), findsOneWidget);
    expect(find.byKey(const Key('notarized-action-void')), findsOneWidget);
    expect(find.textContaining('ertified'), findsNothing);
  });

  testWidgets('a voided document offers Verify only', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(390, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      _app(
        const EnpNotarizedListScreen(),
        overrides: [signedDocumentsProvider.overrideWith(_Rows.new)],
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('notarized-a2:f2')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('notarized-action-verify')), findsOneWidget);
    expect(find.byKey(const Key('notarized-action-download')), findsNothing);
    expect(find.byKey(const Key('notarized-action-void')), findsNothing);
  });

  testWidgets('calendar marks the days with sessions and lists the day', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(390, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final List<EnpRecord> opened = <EnpRecord>[];
    await tester.pumpWidget(
      _app(
        Scaffold(
          body: SingleChildScrollView(
            child: EnpAppointmentsCalendarView(
              today: DateTime(2026, 3, 10),
              onOpen: (EnpRecord r) async => opened.add(r),
              loadPage: (int page) async => EnpSessionPage(<String, dynamic>{
                'items': <Map<String, dynamic>>[
                  <String, dynamic>{
                    'id': 's1',
                    'title': 'Deed review',
                    'clientName': 'Pedro Cruz',
                    'status': 'confirmed',
                    'scheduledAt': DateTime(2026, 3, 12, 9).toIso8601String(),
                  },
                  <String, dynamic>{
                    'id': 's2',
                    'title': 'No date',
                    'status': 'open',
                  },
                ],
                'meta': <String, dynamic>{'totalPages': 1},
              }),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('March 2026'), findsOneWidget);
    expect(find.byKey(const Key('enp-calendar-empty')), findsOneWidget);

    await tester.tap(find.byKey(const Key('enp-calendar-day-12')));
    await tester.pumpAndSettle();
    expect(find.text('Deed review'), findsOneWidget);
    expect(find.text('No date'), findsNothing);

    await tester.tap(find.byKey(const Key('enp-calendar-row-s1')));
    await tester.pumpAndSettle();
    expect(opened.single.id, 's1');

    await tester.tap(find.byKey(const Key('enp-calendar-next')));
    await tester.pumpAndSettle();
    expect(find.text('April 2026'), findsOneWidget);
  });
}
