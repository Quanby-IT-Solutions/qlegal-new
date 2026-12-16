import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/enp/presentation/tools/enp_recordings_screen.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_client.dart';

import 'enp_tools_test_support.dart';

/// ENP phase p6: Recordings (spec §4.5).
void main() {
  final DateTime now = DateTime(2026, 12, 16, 9);

  FakeEnpTools seeded() => FakeEnpTools()
    ..recs = <EnpRecording>[
      rec(
        id: 'a',
        appointmentId: 'a1',
        title: 'Deed of Sale',
        linkedAt: now.subtract(const Duration(days: 10)),
      ),
      rec(
        id: 'b',
        appointmentId: 'a1',
        title: 'Deed of Sale',
        linkedAt: now.subtract(const Duration(days: 9)),
      ),
      rec(
        id: 'c',
        appointmentId: 'a2',
        title: 'Affidavit of Loss',
        linkedAt: now.subtract(const Duration(days: 95)),
        accessUntil: now.subtract(const Duration(days: 5)),
      ),
      rec(
        id: 'd',
        appointmentId: 'a3',
        title: 'Lease Contract',
        linkedAt: now.subtract(const Duration(days: 80)),
        accessUntil: now.add(const Duration(days: 8)),
      ),
    ];

  Future<void> open(WidgetTester tester, FakeEnpTools tools) => pumpTools(
    tester,
    tools: tools,
    screen: EnpRecordingsScreen(now: () => now),
  );

  group('grouping and access', () {
    test('parts of one appointment group together, newest group first', () {
      final List<EnpRecordingGroup> groups = groupEnpRecordings(seeded().recs);
      expect(groups.map((EnpRecordingGroup g) => g.appointmentId), <String>[
        'a1',
        'a3',
        'a2',
      ]);
      expect(groups.first.parts.length, 2);
    });

    test('access is available, expiring within 14 days, or expired', () {
      final List<EnpRecording> r = seeded().recs;
      expect(r[0].access(now), EnpRecordingAccess.available);
      expect(r[2].access(now), EnpRecordingAccess.expired);
      expect(r[3].access(now), EnpRecordingAccess.expiring);
    });
  });

  testWidgets('lists a row per appointment with its parts and access', (
    WidgetTester tester,
  ) async {
    await open(tester, seeded());
    expect(find.byKey(const Key('enp-rec-row-a1')), findsOneWidget);
    expect(find.text('2 parts · 6 Dec 2026'), findsNothing);
    expect(find.textContaining('2 parts'), findsOneWidget);
    expect(find.text('Expired'), findsWidgets);
    expect(find.text('8 days left'), findsOneWidget);
    expect(find.byKey(const Key('enp-rec-charges')), findsOneWidget);
  });

  testWidgets('search narrows the list and offers Clear filters on no match', (
    WidgetTester tester,
  ) async {
    await open(tester, seeded());
    await tester.enterText(find.byKey(const Key('q-search-field')), 'lease');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-rec-row-a3')), findsOneWidget);
    expect(find.byKey(const Key('enp-rec-row-a1')), findsNothing);

    await tester.enterText(find.byKey(const Key('q-search-field')), 'zzz');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-rec-no-match')), findsOneWidget);
    await tester.tap(find.text('Clear filters'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-rec-row-a1')), findsOneWidget);
  });

  testWidgets('the access filter keeps only the chosen state', (
    WidgetTester tester,
  ) async {
    await open(tester, seeded());
    await tester.tap(find.byKey(const Key('q-filter-button')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('enp-rec-filter-expired')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Apply'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-rec-row-a2')), findsOneWidget);
    expect(find.byKey(const Key('enp-rec-row-a1')), findsNothing);
  });

  testWidgets('empty state when the notary has no recordings', (
    WidgetTester tester,
  ) async {
    await open(tester, FakeEnpTools());
    expect(find.byKey(const Key('enp-rec-empty')), findsOneWidget);
  });

  testWidgets('a failed load shows the error with Retry', (
    WidgetTester tester,
  ) async {
    final FakeEnpTools tools = FakeEnpTools()..failWith = StateError('offline');
    await open(tester, tools);
    expect(find.byKey(const Key('enp-tools-retry')), findsOneWidget);
    tools.failWith = null;
    await tester.tap(find.byKey(const Key('enp-tools-retry')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-rec-empty')), findsOneWidget);
  });

  testWidgets(
    'tapping a row opens the player with Play all and part stepping',
    (WidgetTester tester) async {
      await open(tester, seeded());
      await tester.tap(find.byKey(const Key('enp-rec-row-a1')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('enp-rec-player')), findsOneWidget);
      expect(find.text('Part 1 of 2 · 6 Dec 2026'), findsOneWidget);
      expect(find.text('Play all'), findsOneWidget);
      await tester.tap(find.byKey(const Key('enp-rec-next')));
      await tester.pumpAndSettle();
      expect(find.text('Part 2 of 2 · 7 Dec 2026'), findsOneWidget);
      expect(find.text('Play'), findsOneWidget);
    },
  );

  testWidgets('Delete asks first, then removes the latest part', (
    WidgetTester tester,
  ) async {
    final FakeEnpTools tools = seeded();
    await open(tester, tools);
    await tester.tap(find.byKey(const Key('enp-rec-menu-a3')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete'));
    await tester.pumpAndSettle();
    expect(find.text('Delete this recording?'), findsOneWidget);
    expect(tools.calls, isEmpty);
    await tester.tap(find.byKey(const Key('enp-rec-delete-confirm')));
    await tester.pumpAndSettle();
    expect(tools.calls, <String>['delete:a3:file-d']);
    expect(find.byKey(const Key('enp-rec-row-a3')), findsNothing);
  });

  testWidgets(
    'Extend access starts the request and needs a reference and proof',
    (WidgetTester tester) async {
      final FakeEnpTools tools = seeded();
      await open(tester, tools);
      await tester.tap(find.byKey(const Key('enp-rec-menu-a3')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Extend access (1 year)'));
      await tester.pumpAndSettle();
      expect(tools.calls, contains('extend:a3:file-d'));
      expect(find.byKey(const Key('enp-rec-extend')), findsOneWidget);
      expect(find.text('Pay ₱50 by bank transfer'), findsOneWidget);

      await tester.tap(find.byKey(const Key('enp-rec-submit')));
      await tester.pumpAndSettle();
      expect(
        find.text('Enter the reference number from your bank transfer.'),
        findsOneWidget,
      );
      expect(
        find.text('Attach a screenshot or receipt of your bank transfer.'),
        findsOneWidget,
      );
    },
  );

  testWidgets('Extension requests tab lists requests with their status', (
    WidgetTester tester,
  ) async {
    final FakeEnpTools tools = seeded()
      ..exts = const <EnpRecordingExtension>[
        EnpRecordingExtension(
          paymentIntentId: 'pi-9',
          appointmentId: 'a1',
          fileObjectId: 'f',
          appointmentTitle: 'Deed of Sale',
          amountPhp: 50,
          proofStatus: 'submitted',
          referenceNo: 'REF123',
        ),
      ];
    await open(tester, tools);
    await tester.tap(find.text('Extension requests'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-rec-ext-pi-9')), findsOneWidget);
    expect(find.text('Under review'), findsOneWidget);
  });
}
