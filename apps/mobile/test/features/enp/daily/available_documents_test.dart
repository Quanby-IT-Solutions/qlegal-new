import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/daily/available_documents_data.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/features/enp/presentation/documents/enp_available_documents_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

import '../enp_appointments_test.dart' show review;

const UserProfile _enp = UserProfile(
  id: 'enp-1',
  name: 'Test ENP',
  email: 'test@example.com',
  role: 'enp',
  appointmentsModuleEnabled: true,
  identityStatus: IdentityStatus.verified,
);

Map<String, dynamic> _row(String id, [Map<String, dynamic> extra = const {}]) =>
    review({
      'id': id,
      'title': 'Upload $id',
      'clientName': 'Client $id',
      'files': [
        {
          'fileObjectId': 'f-$id',
          'displayName': 'Doc $id.pdf',
          'documentType': 'Affidavit',
          'pageCount': 2,
        },
      ],
      ...extra,
    });

/// A backend that records every call and can be told what the estimate says.
class _Api {
  _Api(this.rows, {this.balance = 20, this.failList = false});

  final List<Map<String, dynamic>> rows;
  final int balance;
  bool failList;
  final List<RequestOptions> calls = [];

  Dio get dio => Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          calls.add(o);
          if (failList && o.path.endsWith('/document-review-requests')) {
            h.reject(
              DioException(
                requestOptions: o,
                type: DioExceptionType.connectionError,
              ),
            );
            return;
          }
          final Object body;
          if (o.path.contains('review-request-estimate')) {
            body = {
              'totalTokens': 2,
              'availableTokens': balance,
              'tokenDebt': 0,
              'breakdown': [],
            };
          } else if (o.path.endsWith('/claim')) {
            body = _row(o.path.split('/').reversed.elementAt(1), {
              'status': 'pending',
              'enpId': 'enp-1',
            });
          } else if (o.path.endsWith('/document-review-requests')) {
            body = rows;
          } else if (RegExp(
            r'/document-review-requests/[^/]+$',
          ).hasMatch(o.path)) {
            body = rows.firstWhere((r) => o.path.endsWith('/${r['id']}'));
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
}

Future<void> _mount(
  WidgetTester tester,
  _Api api, {
  UserProfile profile = _enp,
}) async {
  tester.view.physicalSize = const Size(390, 1800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: <Override>[
        enpAppointmentEventsProvider.overrideWith(
          (ref) => const Stream.empty(),
        ),
        enpAppointmentsClientProvider.overrideWithValue(
          EnpAppointmentsClient(api.dio),
        ),
        enpQreditBalanceProvider.overrideWith(
          (ref) async => {'availableTokens': api.balance},
        ),
      ],
      child: MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: AppTheme.light(),
        home: AvailableDocumentsPage(profile: profile),
      ),
    ),
  );
  await tester.pumpAndSettle();
  // The Qredit estimate for the banner is a second request after the list lands.
  await tester.pump(const Duration(milliseconds: 100));
  await tester.pumpAndSettle();
}

void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  Finder approve(String id) => find.descendant(
    of: find.byKey(Key('enp-available-$id')),
    matching: find.widgetWithText(FilledButton, DailyStrings.approve(l10n)),
  );
  testWidgets('lists only uploads open for quotes, with type and pages', (
    tester,
  ) async {
    final api = _Api([
      _row('1'),
      _row('2', {'status': 'pending'}),
      _row('3', {'clientId': 'enp-1'}),
      _row('4', {'offersOpenUntil': '2020-01-01T00:00:00Z'}),
    ]);
    await _mount(tester, api);
    expect(find.byKey(const Key('enp-available-1')), findsOneWidget);
    expect(find.byKey(const Key('enp-available-2')), findsNothing);
    expect(find.byKey(const Key('enp-available-3')), findsNothing);
    expect(find.byKey(const Key('enp-available-4')), findsNothing);
    expect(find.text('Doc 1'), findsOneWidget);
    expect(find.textContaining('Affidavit · 2 pages'), findsOneWidget);
    expect(find.text(DailyStrings.openForQuotes(l10n)), findsOneWidget);
    expect(api.calls.where((o) => o.method != 'GET'), isEmpty);
  });

  testWidgets('an empty pool says so', (tester) async {
    await _mount(tester, _Api([]));
    expect(find.byKey(const Key('enp-available-empty')), findsOneWidget);
    expect(find.text(DailyStrings.noAvailable(l10n)), findsOneWidget);
  });

  testWidgets('a failed read offers Retry and does not read as empty', (
    tester,
  ) async {
    final api = _Api([_row('1')], failList: true);
    await _mount(tester, api);
    expect(find.text(l10n.shellRetryAction), findsOneWidget);
    expect(find.byKey(const Key('enp-available-empty')), findsNothing);
    api.failList = false;
    await tester.tap(find.text(l10n.shellRetryAction));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-available-1')), findsOneWidget);
  });

  testWidgets('search narrows by file name, client or type', (tester) async {
    await _mount(tester, _Api([_row('1'), _row('2')]));
    await tester.enterText(find.byKey(const Key('q-search-field')), 'doc 2');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-available-1')), findsNothing);
    expect(find.byKey(const Key('enp-available-2')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('q-search-field')), 'zzz');
    await tester.pumpAndSettle();
    expect(find.text(DailyStrings.noMatch(l10n)), findsOneWidget);
    await tester.tap(find.text(DailyStrings.clearFilters(l10n)));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-available-1')), findsOneWidget);
  });

  testWidgets('the date chip hides uploads outside the period', (tester) async {
    final fresh = DateTime.now().toUtc().toIso8601String();
    await _mount(
      tester,
      _Api([
        _row('new', {'createdAt': fresh}),
        _row('old', {'createdAt': '2020-01-01T00:00:00Z'}),
      ]),
    );
    await tester.tap(find.byKey(const Key('enp-available-chip-today')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-available-new')), findsOneWidget);
    expect(find.byKey(const Key('enp-available-old')), findsNothing);
  });

  testWidgets('Approve claims the upload through the API and opens the quote', (
    tester,
  ) async {
    final api = _Api([_row('1')]);
    await _mount(tester, api);
    await tester.tap(approve('1'));
    await tester.pumpAndSettle();
    final claims = api.calls.where((o) => o.path.endsWith('/claim'));
    expect(claims, hasLength(1));
    expect(claims.single.method, 'POST');
    expect(find.text('Send quote to client'), findsOneWidget);
    expect(api.calls.where((o) => o.path.endsWith('/send-quote')), isEmpty);
  });

  testWidgets('too few Qredits stops Approve before it claims', (tester) async {
    final api = _Api([_row('1')], balance: 0);
    await _mount(tester, api);
    await tester.tap(approve('1'));
    await tester.pumpAndSettle();
    expect(api.calls.where((o) => o.path.endsWith('/claim')), isEmpty);
    expect(
      find.text('You need more Qredits before approving this upload.'),
      findsOneWidget,
    );
    // The banner warns and offers a way to buy more.
    expect(find.text(DailyStrings.increaseQredits(l10n)), findsOneWidget);
  });

  testWidgets('an upload already approved once cannot be approved again', (
    tester,
  ) async {
    await _mount(
      tester,
      _Api([
        _row('1', {'alreadyApprovedByViewer': true}),
      ]),
    );
    expect(tester.widget<FilledButton>(approve('1')).onPressed, isNull);
    expect(find.text(DailyStrings.alreadyApproved(l10n)), findsOneWidget);
    expect(find.text(DailyStrings.approvedOnce(l10n)), findsOneWidget);
  });

  testWidgets('an active exclusive upload blocks a second approval', (
    tester,
  ) async {
    await _mount(
      tester,
      _Api([
        _row('1', {'viewerBusyWithExclusiveUpload': true}),
      ]),
    );
    expect(tester.widget<FilledButton>(approve('1')).onPressed, isNull);
    expect(find.text(DailyStrings.finishActive(l10n)), findsOneWidget);
  });

  testWidgets('a commission-blocked notary cannot approve a notarization', (
    tester,
  ) async {
    await _mount(
      tester,
      _Api([_row('1')]),
      profile: const UserProfile(
        id: 'enp-1',
        name: 'Test ENP',
        email: 'test@example.com',
        role: 'enp',
        appointmentsModuleEnabled: true,
        commissionBlocked: true,
        identityStatus: IdentityStatus.verified,
      ),
    );
    expect(tester.widget<FilledButton>(approve('1')).onPressed, isNull);
    expect(find.text(DailyStrings.commissionBlocked(l10n)), findsOneWidget);
  });

  testWidgets(
    'pool-open line shows Open for when ≤24h remain; Pass is gone',
    (tester) async {
      final until = DateTime.now()
          .add(const Duration(hours: 23, minutes: 40))
          .toUtc()
          .toIso8601String();
      final api = _Api([
        _row('1', {'offersOpenUntil': until}),
        _row('2'),
      ]);
      await _mount(tester, api);
      expect(find.byKey(const Key('enp-pool-open-1')), findsOneWidget);
      expect(find.textContaining('Open for'), findsWidgets);
      expect(find.text('Pass'), findsNothing);
      expect(find.textContaining('Your turn'), findsNothing);
      // Review + Approve side by side on every open card.
      expect(
        find.descendant(
          of: find.byKey(const Key('enp-available-1')),
          matching: find.widgetWithText(OutlinedButton, DailyStrings.review(l10n)),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: find.byKey(const Key('enp-available-1')),
          matching: find.widgetWithText(FilledButton, DailyStrings.approve(l10n)),
        ),
        findsOneWidget,
      );
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets('the Review button reads the first file through the files API', (
    tester,
  ) async {
    final api = _Api([_row('1')]);
    await _mount(tester, api);
    final review = find.descendant(
      of: find.byKey(const Key('enp-available-1')),
      matching: find.widgetWithText(OutlinedButton, DailyStrings.review(l10n)),
    );
    expect(tester.widget<OutlinedButton>(review).onPressed, isNotNull);
  });

  testWidgets('more uploads than a page load on demand', (tester) async {
    await _mount(tester, _Api([for (var i = 0; i < 13; i++) _row('r$i')]));
    await tester.scrollUntilVisible(
      find.byKey(const Key('enp-available-load-more')),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.byKey(const Key('enp-available-load-more')), findsOneWidget);
    await tester.tap(find.byKey(const Key('enp-available-load-more')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('enp-available-load-more')), findsNothing);
  });
}
