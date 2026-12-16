import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/presentation/notarial_book/enp_notarial_book_screen.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_client.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_model.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_strings.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// ENP phase 3: the native Notarial Book (spec §4.4, mockup 05) against a fake registry
/// API. Every action below goes through [NotarialBookClient], the same class that calls
/// `/v1/registry/*`.
class _FakeClient extends NotarialBookClient {
  _FakeClient(this.acts) : super(Dio());

  List<Map<String, dynamic>> acts;
  final List<List<String>> synced = <List<String>>[];
  final List<(String, String)> voided = <(String, String)>[];
  final List<Map<String, String>> incomplete = <Map<String, String>>[];
  final List<(String, String, String)> emailed = <(String, String, String)>[];
  final List<(String, bool)> decided = <(String, bool)>[];

  @override
  Future<List<EnbAct>> listActs() async => acts.map(EnbAct.fromJson).toList();

  @override
  Future<EnbLedgerSignature> ledgerSignature() async =>
      const EnbLedgerSignature();

  @override
  Future<BulkSyncResult> bulkSync(List<String> actIds) async {
    synced.add(actIds);
    return BulkSyncResult(submitted: actIds.length, failed: 0);
  }

  @override
  Future<void> voidAct(String actId, String reason) async {
    voided.add((actId, reason));
    acts = <Map<String, dynamic>>[
      for (final Map<String, dynamic> a in acts)
        if (a['id'] == actId)
          <String, dynamic>{
            ...a,
            'completionStatus': 'void',
            'voidReason': reason,
          }
        else
          a,
    ];
  }

  @override
  Future<void> recordIncomplete({
    required String title,
    required String actType,
    required String principalName,
    required String reason,
    required String circumstances,
  }) async {
    incomplete.add(<String, String>{
      'title': title,
      'actType': actType,
      'principal': principalName,
      'reason': reason,
      'circumstances': circumstances,
    });
  }

  @override
  Future<MonthlySubmitResult> emailMonthlyBook({
    required String bookKey,
    required String subject,
    required String body,
  }) async {
    emailed.add((bookKey, subject, body));
    return const MonthlySubmitResult(
      message: 'Book submitted.',
      supremeCourtSubmitted: true,
    );
  }

  @override
  Future<void> decideAccessRequest({
    required String id,
    required bool grant,
    String? refusalReason,
    String? signatureImage,
  }) async {
    decided.add((id, grant));
  }
}

Map<String, dynamic> _act(
  String id, {
  required DateTime at,
  String actNumber = 'ACT-2026-001',
  String title = 'Deed of Absolute Sale',
  String scStatus = 'pending_upload',
  String? ref,
  String completion = 'completed',
  String actType = 'acknowledgment',
  String? file,
  String principal = 'Ana Reyes',
  List<Map<String, dynamic>> access = const <Map<String, dynamic>>[],
}) => <String, dynamic>{
  'id': id,
  'actNumber': actNumber,
  'entryNumber': null,
  'completionStatus': completion,
  'title': title,
  'actType': actType,
  'executedAt': at.toUtc().toIso8601String(),
  'scStatus': scStatus,
  'scExternalRef': ref,
  'pageNo': '3',
  'bookNo': '12',
  'feePhp': 500,
  'documentFileObjectId': file,
  'parties': <Map<String, dynamic>>[
    <String, dynamic>{'name': principal, 'role': 'Principal'},
  ],
  'enbAccessRequests': access,
  'storageStatus': 'active',
  'storageDaysRemaining': 60,
};

void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  final UserProfile enp = UserProfile.fromJson(<String, Object?>{
    'id': 'enp-1',
    'name': 'Maria Santos',
    'email': 'maria@example.ph',
    'role': 'enp',
    'identityStatus': 'verified',
    'emailVerified': true,
    'phone': '+639171234567',
  })!;

  final DateTime now = DateTime.now();

  List<Map<String, dynamic>> sample() => <Map<String, dynamic>>[
    _act(
      'a',
      at: now,
      actNumber: 'ACT-2026-042',
      title: 'Deed of Absolute Sale',
      file: 'f1',
    ),
    _act(
      'b',
      at: now,
      actNumber: 'ACT-2026-041',
      title: 'Affidavit of Loss',
      actType: 'jurat',
      scStatus: 'synced',
      ref: 'NRID-9|NRN-9',
      principal: 'Ben Cruz',
    ),
    _act(
      'c',
      at: now,
      actNumber: 'ACT-2026-040',
      title: 'Lease Contract',
      scStatus: 'sync_failed',
      completion: 'incomplete',
    ),
    _act(
      'd',
      at: DateTime(now.year, now.month - 1, 15, 12),
      actNumber: 'ACT-2026-030',
      title: 'Last Month Deed',
      scStatus: 'synced',
      ref: 'NRID-1',
    ),
  ];

  Future<_FakeClient> pump(
    WidgetTester tester, {
    List<Map<String, dynamic>>? acts,
    double height = 2400,
  }) async {
    tester.view.physicalSize = Size(390, height);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final _FakeClient client = _FakeClient(acts ?? sample());
    final GoRouter router = GoRouter(
      initialLocation: '/book',
      routes: <RouteBase>[
        GoRoute(
          path: '/book',
          builder: (BuildContext _, GoRouterState _) =>
              const EnpNotarialBookScreen(),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          notarialBookClientProvider.overrideWithValue(client),
          currentProfileProvider.overrideWith((Ref ref) async => enp),
        ],
        child: MaterialApp.router(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          routerConfig: router,
        ),
      ),
    );
    await tester.pumpAndSettle();
    return client;
  }

  testWidgets('shows the month, the KPI card and the day-grouped entries', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    expect(find.text(NbStrings.title(l10n)), findsOneWidget);
    expect(find.text(bookMonthLabel(currentBookKey())), findsOneWidget);
    expect(find.text(NbStrings.monthlyBookOpen(l10n)), findsOneWidget);
    // KPI: 3 acts this month, 2 pending (a pending, c failed does not count), 1 incomplete.
    expect(find.text(NbStrings.kpiTotal(l10n)), findsOneWidget);
    expect(find.text(NbStrings.kpiPending(l10n)), findsOneWidget);
    expect(find.text('Sync 1 pending'), findsOneWidget);
    expect(find.text('Deed of Absolute Sale'), findsOneWidget);
    expect(find.text('Affidavit of Loss'), findsOneWidget);
    expect(find.text('Last Month Deed'), findsNothing);
    expect(find.text(NbStrings.syncPending(l10n)), findsOneWidget);
    expect(find.text(NbStrings.syncSynced(l10n)), findsOneWidget);
    expect(find.text(NbStrings.syncFailed(l10n)), findsOneWidget);
    expect(find.text('0042'), findsOneWidget);
    expect(find.textContaining('3 ACTS'), findsOneWidget);
    expect(find.byKey(const Key('nb-compliance')), findsOneWidget);
  });

  testWidgets('month navigator moves to last month and back; next is capped', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await tester.tap(find.byKey(const Key('nb-prev-month')));
    await tester.pumpAndSettle();
    expect(
      find.text(bookMonthLabel(shiftBookKey(currentBookKey(), -1))),
      findsOneWidget,
    );
    expect(find.text('Last Month Deed'), findsOneWidget);
    expect(find.text('Deed of Absolute Sale'), findsNothing);
    await tester.tap(find.byKey(const Key('nb-next-month')));
    await tester.pumpAndSettle();
    expect(find.text('Deed of Absolute Sale'), findsOneWidget);
    // The current month has no next month.
    final IconButton next = tester.widget(
      find.byKey(const Key('nb-next-month')),
    );
    expect(next.onPressed, isNull);
  });

  testWidgets('search narrows the list and says so when nothing matches', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await tester.enterText(
      find.byKey(const Key('q-search-field')),
      'affidavit',
    );
    await tester.pumpAndSettle();
    expect(find.text('Affidavit of Loss'), findsOneWidget);
    expect(find.text('Deed of Absolute Sale'), findsNothing);
    await tester.enterText(find.byKey(const Key('q-search-field')), 'zzz');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('nb-empty')), findsOneWidget);
    expect(find.text(NbStrings.emptyFiltered(l10n)), findsOneWidget);
  });

  testWidgets('the filter sheet filters by act type and applies', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await tester.tap(find.byKey(const Key('q-filter-button')));
    await tester.pumpAndSettle();
    expect(find.text(NbStrings.filterTitle(l10n)), findsOneWidget);
    await tester.tap(find.byKey(const Key('nb-filter-type')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Jurat').last);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('q-filter-apply')));
    await tester.pumpAndSettle();
    expect(find.text('Affidavit of Loss'), findsOneWidget);
    expect(find.text('Deed of Absolute Sale'), findsNothing);
  });

  testWidgets('Sync N pending submits the month\'s eligible acts', (
    WidgetTester tester,
  ) async {
    final _FakeClient client = await pump(tester);
    await tester.tap(find.byKey(const Key('nb-sync-pending')));
    await tester.pumpAndSettle();
    expect(find.text(NbStrings.bulkTitle(l10n)), findsOneWidget);
    await tester.tap(find.byKey(const Key('nb-bulk-run')));
    await tester.pumpAndSettle();
    // Only act `a` is pending and has its notarized file linked.
    expect(client.synced, <List<String>>[
      <String>['a'],
    ]);
  });

  testWidgets('Submit book emails the open month with the web wording', (
    WidgetTester tester,
  ) async {
    final _FakeClient client = await pump(tester);
    await tester.tap(find.byKey(const Key('nb-submit-book')));
    await tester.pumpAndSettle();
    expect(find.text(NbStrings.submitTitle(l10n)), findsOneWidget);
    expect(find.text(NbStrings.enfEmail(l10n)), findsOneWidget);
    await tester.tap(find.byKey(const Key('nb-submit-send')));
    await tester.pumpAndSettle();
    expect(client.emailed, hasLength(1));
    expect(client.emailed.single.$1, currentBookKey());
    expect(
      client.emailed.single.$2,
      'Electronic Notarial Book — ${bookMonthLabel(currentBookKey())}',
    );
    expect(
      client.emailed.single.$3,
      contains('Maria Santos (maria@example.ph)'),
    );
  });

  testWidgets('Record incomplete act validates, then posts the principal', (
    WidgetTester tester,
  ) async {
    final _FakeClient client = await pump(tester);
    await tester.tap(find.byKey(const Key('nb-menu')));
    await tester.pumpAndSettle();
    await tester.tap(find.text(NbStrings.menuIncomplete(l10n)));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('nb-inc-save')));
    await tester.pumpAndSettle();
    expect(find.text(NbStrings.incRequired(l10n)), findsWidgets);
    expect(client.incomplete, isEmpty);

    await tester.enterText(
      find.byKey(const Key('nb-inc-title')),
      'Deed, aborted',
    );
    await tester.enterText(
      find.byKey(const Key('nb-inc-principal')),
      'Juan Dela Cruz',
    );
    await tester.enterText(
      find.byKey(const Key('nb-inc-reason')),
      'Client left',
    );
    await tester.enterText(
      find.byKey(const Key('nb-inc-circumstances')),
      'Lost signal',
    );
    await tester.tap(find.byKey(const Key('nb-inc-save')));
    await tester.pumpAndSettle();
    expect(client.incomplete, hasLength(1));
    expect(client.incomplete.single['principal'], 'Juan Dela Cruz');
    expect(client.incomplete.single['actType'], 'other');
  });

  testWidgets(
    'an entry opens its detail; Mark as void needs a reason and voids',
    (WidgetTester tester) async {
      final _FakeClient client = await pump(tester, height: 3600);
      await tester.tap(find.byKey(const Key('nb-row-a')));
      await tester.pumpAndSettle();
      expect(find.text('Entry 0042'), findsOneWidget);
      expect(find.text(NbStrings.detailNotarialAct(l10n)), findsWidgets);
      expect(find.text(NbStrings.detailPrincipals(l10n)), findsOneWidget);
      expect(find.byKey(const Key('nb-entry-sync')), findsOneWidget);

      await tester.tap(find.byKey(const Key('nb-entry-menu')));
      await tester.pumpAndSettle();
      await tester.tap(find.text(NbStrings.detailMarkVoid(l10n)));
      await tester.pumpAndSettle();
      expect(find.text(NbStrings.voidTitle(l10n)), findsOneWidget);
      await tester.tap(find.byKey(const Key('nb-void-confirm')));
      await tester.pumpAndSettle();
      expect(find.text(NbStrings.voidNeedReason(l10n)), findsOneWidget);
      expect(client.voided, isEmpty);

      await tester.enterText(
        find.byKey(const Key('nb-void-reason')),
        'Wrong principal',
      );
      await tester.tap(find.byKey(const Key('nb-void-confirm')));
      await tester.pumpAndSettle();
      expect(client.voided, <(String, String)>[('a', 'Wrong principal')]);
      expect(find.text(NbStrings.detailIsVoid(l10n)), findsOneWidget);
    },
  );

  testWidgets('the detail Sync button syncs that one act', (
    WidgetTester tester,
  ) async {
    final _FakeClient client = await pump(tester, height: 3600);
    await tester.tap(find.byKey(const Key('nb-row-a')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('nb-entry-sync')));
    await tester.pumpAndSettle();
    expect(client.synced.single, <String>['a']);
  });

  testWidgets('a pending inspect request can be refused with a reason', (
    WidgetTester tester,
  ) async {
    final List<Map<String, dynamic>> acts = <Map<String, dynamic>>[
      _act(
        'a',
        at: now,
        access: <Map<String, dynamic>>[
          <String, dynamic>{
            'id': 'req-1',
            'enpUserId': 'enp-1',
            'requestType': 'inspect',
            'certifiedTrueCopy': false,
            'requesterName': 'Carla Lim',
            'lawfulPurpose': 'Estate settlement',
            'outcome': 'pending',
            'requestedAt': now.toUtc().toIso8601String(),
          },
          <String, dynamic>{
            'id': 'req-2',
            'enpUserId': 'enp-1',
            'requestType': 'copy',
            'certifiedTrueCopy': true,
            'requesterName': 'Dan Ong',
            'lawfulPurpose': 'Bank',
            'outcome': 'pending',
            'requestedAt': now.toUtc().toIso8601String(),
          },
        ],
      ),
    ];
    final _FakeClient client = await pump(tester, acts: acts, height: 3600);
    await tester.tap(find.byKey(const Key('nb-row-a')));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.byKey(const Key('nb-access-review-req-1')),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    // The CTC request is shown but not actionable on mobile.
    expect(find.byKey(const Key('nb-access-review-req-2')), findsNothing);
    expect(find.text(NbStrings.decideCtc(l10n)), findsOneWidget);
    await tester.tap(find.byKey(const Key('nb-access-review-req-1')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('nb-decide-refuse')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('nb-decide-refuse-confirm')));
    await tester.pumpAndSettle();
    expect(find.text(NbStrings.decideRefusalNeed(l10n)), findsOneWidget);
    await tester.enterText(
      find.byKey(const Key('nb-decide-reason')),
      'Not a party',
    );
    await tester.tap(find.byKey(const Key('nb-decide-refuse-confirm')));
    await tester.pumpAndSettle();
    expect(client.decided, <(String, bool)>[('req-1', false)]);
  });

  testWidgets('Load more reveals the next page of entries', (
    WidgetTester tester,
  ) async {
    final List<Map<String, dynamic>> many = <Map<String, dynamic>>[
      for (int i = 1; i <= 12; i++)
        _act(
          'x$i',
          at: now,
          actNumber: 'ACT-2026-${i.toString().padLeft(3, '0')}',
          title: 'Entry number $i',
        ),
    ];
    await pump(tester, acts: many, height: 5000);
    expect(find.byKey(const Key('nb-load-more')), findsOneWidget);
    expect(find.textContaining('Entry number'), findsNWidgets(10));
    await tester.ensureVisible(find.byKey(const Key('nb-load-more')));
    await tester.tap(find.byKey(const Key('nb-load-more')));
    await tester.pumpAndSettle();
    expect(find.textContaining('Entry number'), findsNWidgets(12));
    expect(find.byKey(const Key('nb-load-more')), findsNothing);
  });

  testWidgets('an empty book says how entries get here', (
    WidgetTester tester,
  ) async {
    await pump(tester, acts: <Map<String, dynamic>>[]);
    expect(find.text(NbStrings.emptyBook(l10n)), findsOneWidget);
  });
}
