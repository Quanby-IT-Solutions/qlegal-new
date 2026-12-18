import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/client_requests_screen.dart';
import 'package:mobile/features/home/presentation/widgets/client_filter_sheet.dart';
import 'package:mobile/features/home/presentation/widgets/client_top_bar.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/session/domain/session_path.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Wednesday, Dec 16 2026, 10:00 in Manila.
final DateTime _now = DateTime.utc(2026, 12, 16, 2);

const NotaryOption _maria = NotaryOption(
  id: 'enp-1',
  firstName: 'Maria',
  lastName: 'Santos',
  city: 'Makati',
  province: 'Metro Manila',
  baseFeePhp: 500,
  kind: 'enp',
);

final List<DocumentSummary> _rows = <DocumentSummary>[
  DocumentSummary(
    id: 'a1',
    title: 'Affidavit of Loss',
    status: PlainStatus.waitingForNotary,
    kind: DocumentRowKind.appointment,
    enpId: 'enp-1',
    enpName: 'Atty. Maria Santos',
    sessionMode: SessionMode.remote,
    scheduledAt: DateTime.utc(2026, 12, 18, 2),
  ),
  DocumentSummary(
    id: 'a2',
    title: 'Deed of Sale',
    status: PlainStatus.quoteReady,
    kind: DocumentRowKind.appointment,
    enpName: 'Atty. Jose Reyes',
    sessionMode: SessionMode.inPerson,
    scheduledAt: DateTime.utc(2026, 12, 16, 6),
  ),
  DocumentSummary(
    id: 'a3',
    title: 'Special Power of Attorney',
    status: PlainStatus.cancelled,
    kind: DocumentRowKind.appointment,
    sessionMode: SessionMode.hybrid,
    clientAppearance: SignerAppearance.inPerson,
    scheduledAt: DateTime.utc(2026, 12, 1, 2),
  ),
  DocumentSummary(
    id: 'c1',
    title: 'Labor consultation',
    status: PlainStatus.consultationBooked,
    kind: DocumentRowKind.appointment,
    purpose: AppointmentPurpose.consultation,
    enpName: 'Atty. Ana Cruz',
    scheduledAt: DateTime.utc(2026, 12, 20, 2),
  ),
];

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(393, 873);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
}

Future<List<String>> _pump(
  WidgetTester tester, {
  List<DocumentSummary>? rows,
  bool loading = false,
}) async {
  _phone(tester);
  final List<String> opened = <String>[];
  await tester.pumpWidget(
    ProviderScope(
      child: MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: ClientRequestsScreen(
            list: DocumentList(documents: rows ?? _rows),
            loading: loading,
            now: _now,
            notaries: const <String, NotaryOption>{'enp-1': _maria},
            onOpen: (DocumentSummary d) async => opened.add(d.id),
            onGetHelp: (DocumentSummary _) {},
            onOpenHistory: () {},
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return opened;
}

Finder _card(String id) => find.byKey(Key('requests-card-$id'));

void main() {
  group('Requests page', () {
    testWidgets(
      'VD-44: no Requests header; search, filter and History at the top',
      (WidgetTester tester) async {
        await _pump(tester);
        // VD-44: the header (title, scanner, bell) is gone.
        expect(find.byKey(const Key('home-logo')), findsNothing);
        expect(find.byType(ClientTopBar), findsNothing);
        expect(find.byKey(const Key('client-top-bar-title')), findsNothing);
        expect(find.byKey(const Key('requests-title')), findsNothing);
        expect(find.text('Requests'), findsNothing);
        expect(find.byKey(const Key('home-scan-action')), findsNothing);
        expect(find.byKey(const Key('home-notifications')), findsNothing);
        expect(find.byType(QScreenHeader), findsNothing);
        expect(find.text('Upload a document'), findsNothing);
        expect(find.text('Anywhere in the Philippines'), findsNothing);
        expect(find.textContaining('Manage your notarizations'), findsNothing);

        final Rect filter = tester.getRect(
          find.byKey(const Key('requests-filter-button')),
        );
        final Rect search = tester.getRect(
          find.byKey(const Key('requests-search')),
        );
        // Requests History: search first, then the filter button on its right.
        expect(search.right, lessThan(filter.left));
        // The search row is the top of the page, right below the safe area.
        expect(search.top, lessThan(24));
        final Rect history = tester.getRect(
          find.byKey(const Key('requests-history-button')),
        );
        expect(filter.right, lessThan(history.left));
        // The search pill is soft-filled and borderless.
        final TextField field = tester.widget<TextField>(
          find.byKey(const Key('requests-search')),
        );
        expect(field.decoration?.fillColor, kClientHomeRoundButton);
        expect(
          (field.decoration?.enabledBorder as OutlineInputBorder?)?.borderSide,
          BorderSide.none,
        );
        expect(find.text('Search requests'), findsOneWidget);
        // The tab sits directly under the search, full width.
        final Rect tabs = tester.getRect(
          find.byKey(const Key('requests-tabs')),
        );
        expect(tabs.top, greaterThan(search.bottom));
        expect(tabs.width, closeTo(393 - 40, 0.5));
      },
    );

    testWidgets('the tab filters by request type, selected with a dark underline', (
      WidgetTester tester,
    ) async {
      await _pump(tester);
      expect(_card('a1'), findsOneWidget);
      expect(_card('c1'), findsNothing);

      BoxDecoration pill(String wire) =>
          tester
                  .widget<AnimatedContainer>(
                    find.descendant(
                      of: find.byKey(Key('requests-tab-$wire')),
                      matching: find.byType(AnimatedContainer),
                    ),
                  )
                  .decoration!
              as BoxDecoration;
      Text label(String wire) => tester.widget<Text>(
        find.descendant(
          of: find.byKey(Key('requests-tab-$wire')),
          matching: find.byType(Text),
        ),
      );
      BorderSide underline(String wire) => pill(wire).border!.bottom;
      expect(underline('notarization').color, AppPalette.navy);
      expect(underline('notarization').width, 2);
      expect(label('notarization').style?.color, AppPalette.navy);
      expect(label('notarization').style?.fontWeight, FontWeight.w700);
      expect(underline('consultation').width, 1);
      expect(label('consultation').style?.color, AppSemanticColors.textSecondary);
      // Equal halves, side by side.
      final Rect left = tester.getRect(
        find.byKey(const Key('requests-tab-notarization')),
      );
      final Rect right = tester.getRect(
        find.byKey(const Key('requests-tab-consultation')),
      );
      expect(left.width, closeTo(right.width, 0.5));
      expect(left.right, closeTo(right.left, 0.5));

      await tester.tap(find.byKey(const Key('requests-tab-consultation')));
      await tester.pumpAndSettle();
      expect(_card('c1'), findsOneWidget);
      expect(_card('a1'), findsNothing);
      expect(underline('consultation').color, AppPalette.navy);
      expect(underline('consultation').width, 2);
      expect(underline('notarization').width, 1);
      expect(_card('c1'), findsOneWidget);
      await tester.tap(find.byKey(const Key('requests-tab-notarization')));
      await tester.pumpAndSettle();
      expect(_card('a1'), findsOneWidget);
      expect(_card('c1'), findsNothing);
    });

    testWidgets('a card: title, notary photo and name, date, status pill', (
      WidgetTester tester,
    ) async {
      final List<String> opened = await _pump(tester);
      final Finder card = _card('a1');
      expect(
        find.descendant(of: card, matching: find.text('Affidavit of Loss')),
        findsOneWidget,
      );
      // The directory's name and photo for a known notary.
      expect(
        find.descendant(of: card, matching: find.byType(DirectoryAvatar)),
        findsOneWidget,
      );
      expect(
        find.descendant(of: card, matching: find.text('Maria Santos')),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: card,
          matching: find.text(
            PhFormats.dateTime(DateTime.utc(2026, 12, 18, 2)),
          ),
        ),
        findsOneWidget,
      );
      final Size avatar = tester.getSize(
        find.descendant(of: card, matching: find.byType(DirectoryAvatar)),
      );
      expect(avatar.width, RequestCard.avatarSize);
      // Status on the right, centred vertically.
      final Rect pill = tester.getRect(
        find.descendant(
          of: card,
          matching: find.byKey(const Key('requests-status-pill')),
        ),
      );
      final Rect box = tester.getRect(card);
      expect(pill.center.dy, closeTo(box.center.dy, 1));
      expect(pill.right, greaterThan(box.right - 24));
      expect(
        find.descendant(of: card, matching: find.text('Waiting')),
        findsOneWidget,
      );
      // An unknown notary: the name the list sent, with initials.
      expect(
        find.descendant(
          of: _card('a2'),
          matching: find.text('Atty. Jose Reyes'),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(of: _card('a2'), matching: find.text('Quote')),
        findsOneWidget,
      );

      await tester.tap(card);
      await tester.pumpAndSettle();
      expect(opened, <String>['a1']);
    });

    testWidgets('status pills use the mockup colours', (
      WidgetTester tester,
    ) async {
      await _pump(tester);
      BoxDecoration pillOf(String id) =>
          tester
                  .widget<Container>(
                    find.descendant(
                      of: _card(id),
                      matching: find.byKey(const Key('requests-status-pill')),
                    ),
                  )
                  .decoration!
              as BoxDecoration;
      expect(pillOf('a1').color, AppSemanticColors.warningContainer);
      expect(
        find.descendant(of: _card('a1'), matching: find.byType(Icon)),
        findsWidgets,
      );
      expect(pillOf('a2').color, AppPalette.lightBlue);
      expect(
        requestStatusColours(PlainStatus.cancelled).fill,
        AppSemanticColors.errorContainer,
      );
      expect(
        requestStatusColours(PlainStatus.sessionEnded).fill,
        AppPalette.warmGray,
      );
      expect(
        requestStatusColours(PlainStatus.sessionEndedUnnotarized).fill,
        AppSemanticColors.successContainer,
      );
      expect(
        requestStatusColours(PlainStatus.waitingForNotary).icon,
        isNotNull,
      );
    });

    testWidgets('search narrows the list; no match says so', (
      WidgetTester tester,
    ) async {
      await _pump(tester);
      await tester.enterText(find.byKey(const Key('requests-search')), 'deed');
      await tester.pump();
      expect(_card('a2'), findsOneWidget);
      expect(_card('a1'), findsNothing);
      await tester.enterText(find.byKey(const Key('requests-search')), 'zzz');
      await tester.pump();
      expect(find.byKey(const Key('requests-no-matches')), findsOneWidget);
    });

    testWidgets(
      'the filter sheet: grouped Status, Date and Session mode, Search',
      (WidgetTester tester) async {
        await _pump(tester);
        expect(find.byKey(const Key('requests-filter-badge')), findsNothing);
        await tester.tap(find.byKey(const Key('requests-filter-button')));
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('requests-filter-sheet')), findsOneWidget);
        for (final String section in <String>[
          'Status',
          'Date',
          'Session mode',
        ]) {
          expect(find.text(section), findsOneWidget);
        }
        // Notarization: the active groups but Booked. Completed, Ended and
        // Cancelled moved to History. No See more.
        for (final RequestStatusGroup g in RequestStatusGroup.values) {
          expect(
            find.byKey(Key('requests-filter-status-${g.name}')),
            g == RequestStatusGroup.booked || requestHistoryGroups.contains(g)
                ? findsNothing
                : findsOneWidget,
          );
        }
        expect(find.text('See more'), findsNothing);
        expect(find.text('See less'), findsNothing);
        // Date: Today and This week only.
        expect(
          find.byKey(const Key('requests-filter-date-today')),
          findsOneWidget,
        );
        expect(
          find.byKey(const Key('requests-filter-date-thisWeek')),
          findsOneWidget,
        );
        expect(
          find.byKey(const Key('requests-filter-date-upcoming')),
          findsNothing,
        );
        expect(
          find.byKey(const Key('requests-filter-date-past')),
          findsNothing,
        );
        expect(find.text('Upcoming'), findsNothing);
        expect(find.text('Past'), findsNothing);

        // The apply button is a full pill that just says "Search".
        final Finder apply = find.byKey(ClientFilterSheet.applyKey);
        expect(
          find.descendant(of: apply, matching: find.text('Search')),
          findsOneWidget,
        );
        expect(find.textContaining('results'), findsNothing);
        expect(find.textContaining('result'), findsNothing);
        expect(
          tester
              .widget<FilledButton>(apply)
              .style!
              .shape!
              .resolve(<WidgetState>{}),
          isA<StadiumBorder>(),
        );

        await tester.ensureVisible(
          find.byKey(const Key('requests-filter-mode-inPerson')),
        );
        await tester.pumpAndSettle();
        await tester.tap(
          find.byKey(const Key('requests-filter-mode-inPerson')),
        );
        await tester.pump();
        await tester.ensureVisible(
          find.byKey(const Key('requests-filter-date-today')),
        );
        await tester.tap(find.byKey(const Key('requests-filter-date-today')));
        await tester.pump();
        expect(
          find.descendant(of: apply, matching: find.text('Search')),
          findsOneWidget,
        );
        await tester.tap(find.byKey(ClientFilterSheet.clearKey));
        await tester.pump();

        await tester.ensureVisible(
          find.byKey(const Key('requests-filter-status-quote')),
        );
        await tester.tap(find.byKey(const Key('requests-filter-status-quote')));
        await tester.pump();
        await tester.tap(apply);
        await tester.pumpAndSettle();
        expect(_card('a2'), findsOneWidget);
        expect(_card('a1'), findsNothing);
        // The cancelled a3 is finished: it lives in History, not here.
        expect(_card('a3'), findsNothing);
        // One active filter: the badge shows 1.
        final Finder badge = find.byKey(const Key('requests-filter-badge'));
        expect(badge, findsOneWidget);
        expect(
          find.descendant(of: badge, matching: find.text('1')),
          findsOneWidget,
        );
      },
    );

    testWidgets('grouped status chips match every status in the group', (
      WidgetTester tester,
    ) async {
      final List<DocumentSummary> rows = <DocumentSummary>[
        for (final (int i, PlainStatus s) in <PlainStatus>[
          PlainStatus.waitingForNotary,
          PlainStatus.beingChecked,
          PlainStatus.needsAnotherCopy,
          PlainStatus.quoteReady,
          PlainStatus.offersReady,
          PlainStatus.sessionLive,
          PlainStatus.readyToSign,
          PlainStatus.notarized,
          PlainStatus.sessionEndedUnnotarized,
          PlainStatus.sessionEnded,
          PlainStatus.expired,
          PlainStatus.cancelled,
        ].indexed)
          DocumentSummary(
            id: 's$i',
            title: 'Doc $i',
            status: s,
            kind: DocumentRowKind.appointment,
          ),
      ];
      await _pump(tester, rows: rows);
      Future<void> pick(RequestStatusGroup g) async {
        await tester.tap(find.byKey(const Key('requests-filter-button')));
        await tester.pumpAndSettle();
        await tester.ensureVisible(
          find.byKey(Key('requests-filter-status-${g.name}')),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(Key('requests-filter-status-${g.name}')));
        await tester.pump();
        await tester.tap(find.byKey(ClientFilterSheet.applyKey));
        await tester.pumpAndSettle();
      }

      Set<String> shown() => <String>{
        for (int i = 0; i < rows.length; i++)
          if (_card('s$i').evaluate().isNotEmpty) 's$i',
      };
      await pick(RequestStatusGroup.waiting);
      expect(shown(), <String>{'s0', 's1', 's2'});
      await pick(RequestStatusGroup.waiting);
      await pick(RequestStatusGroup.quote);
      expect(shown(), <String>{'s3', 's4'});
      await pick(RequestStatusGroup.quote);
      await pick(RequestStatusGroup.ready);
      expect(shown(), <String>{'s5', 's6'});
      await pick(RequestStatusGroup.ready);
      // Finished statuses (s7-s11) are never in the tabs: they are in History.
      expect(shown(), <String>{'s0', 's1', 's2', 's3', 's4', 's5', 's6'});
      for (int i = 7; i < rows.length; i++) {
        expect(_card('s$i'), findsNothing);
      }
    });

    testWidgets('the badge counts active filters across sections', (
      WidgetTester tester,
    ) async {
      await _pump(tester);
      await tester.tap(find.byKey(const Key('requests-filter-button')));
      await tester.pumpAndSettle();
      for (final String k in <String>[
        'requests-filter-status-waiting',
        'requests-filter-date-today',
        'requests-filter-date-thisWeek',
      ]) {
        await tester.ensureVisible(find.byKey(Key(k)));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(Key(k)));
        await tester.pump();
      }
      // Picking in the sheet does not change the page until Search.
      expect(find.byKey(const Key('requests-filter-badge')), findsNothing);
      await tester.tap(find.byKey(ClientFilterSheet.applyKey));
      await tester.pumpAndSettle();
      final Finder badge = find.byKey(const Key('requests-filter-badge'));
      expect(badge, findsOneWidget);
      expect(
        find.descendant(of: badge, matching: find.text('3')),
        findsOneWidget,
      );
      final Text count = tester.widget<Text>(
        find.descendant(of: badge, matching: find.text('3')),
      );
      expect(count.style?.color, AppPalette.white);

      // Clear, apply: no badge.
      await tester.tap(find.byKey(const Key('requests-filter-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(ClientFilterSheet.clearKey));
      await tester.tap(find.byKey(ClientFilterSheet.applyKey));
      await tester.pumpAndSettle();
      expect(badge, findsNothing);
    });

    testWidgets('the Consultation tab adds the Booked group', (
      WidgetTester tester,
    ) async {
      await _pump(tester);
      await tester.tap(find.byKey(const Key('requests-tab-consultation')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('requests-filter-button')));
      await tester.pumpAndSettle();
      for (final RequestStatusGroup g in RequestStatusGroup.values) {
        expect(
          find.byKey(Key('requests-filter-status-${g.name}')),
          requestHistoryGroups.contains(g) ? findsNothing : findsOneWidget,
        );
      }
      await tester.tap(find.byKey(const Key('requests-filter-status-booked')));
      await tester.pump();
      await tester.tap(find.byKey(ClientFilterSheet.applyKey));
      await tester.pumpAndSettle();
      expect(_card('c1'), findsOneWidget);
      expect(
        find.descendant(
          of: find.byKey(const Key('requests-filter-badge')),
          matching: find.text('1'),
        ),
        findsOneWidget,
      );
      // Back on Notarization, Booked is not offered, so it is dropped.
      await tester.tap(find.byKey(const Key('requests-tab-notarization')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('requests-filter-badge')), findsNothing);
      expect(_card('a1'), findsOneWidget);
    });

    test('status groups cover every status', () {
      final Set<PlainStatus> covered = <PlainStatus>{
        for (final RequestStatusGroup g in RequestStatusGroup.values)
          ...g.statuses,
      };
      for (final PlainStatus s in PlainStatus.values) {
        expect(covered, contains(s.filterGroup), reason: s.name);
      }
      expect(
        requestStatusGroupsFor(AppointmentPurpose.notarization),
        isNot(contains(RequestStatusGroup.booked)),
      );
      expect(
        requestStatusGroupsFor(AppointmentPurpose.consultation),
        <RequestStatusGroup>[
          RequestStatusGroup.waiting,
          RequestStatusGroup.quote,
          RequestStatusGroup.booked,
          RequestStatusGroup.ready,
        ],
      );
    });

    testWidgets('filters that match nothing say so', (
      WidgetTester tester,
    ) async {
      await _pump(tester);
      await tester.tap(find.byKey(const Key('requests-filter-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('requests-filter-status-ready')));
      await tester.pump();
      await tester.tap(find.byKey(ClientFilterSheet.applyKey));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('requests-no-matches')), findsOneWidget);
      expect(find.text('No requests match these filters.'), findsOneWidget);
    });

    testWidgets('loading and empty states', (WidgetTester tester) async {
      _phone(tester);
      // A spinner never settles, so pump frames by hand.
      _phone(tester);
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: Scaffold(
              body: ClientRequestsScreen(
                list: const DocumentList.empty(),
                loading: true,
                now: _now,
                onOpen: (DocumentSummary _) async {},
                onGetHelp: (DocumentSummary _) {},
              ),
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));
      expect(find.byKey(const Key('requests-loading')), findsOneWidget);
      expect(find.byKey(const Key('requests-search')), findsOneWidget);

      await _pump(tester, rows: const <DocumentSummary>[]);
      expect(find.byKey(const Key('requests-empty')), findsOneWidget);
    });
  });

  group('requestMatchesFilter', () {
    final DocumentSummary today = _rows[1];
    final DocumentSummary friday = _rows[0];
    final DocumentSummary past = _rows[2];

    bool on(DocumentSummary d, RequestDateFilter f) =>
        requestMatchesFilter(d, <String, Set<Object>>{
          'date': <Object>{f},
        }, now: _now);

    test('dates read in Philippine time', () {
      expect(on(today, RequestDateFilter.today), isTrue);
      expect(on(friday, RequestDateFilter.today), isFalse);
      expect(on(friday, RequestDateFilter.thisWeek), isTrue);
      expect(on(past, RequestDateFilter.thisWeek), isFalse);
      expect(on(_rows[3], RequestDateFilter.thisWeek), isTrue);
    });

    test('session mode comes from the appointment', () {
      expect(requestModeOf(_rows[0]), RequestModeFilter.online);
      expect(requestModeOf(_rows[1]), RequestModeFilter.inPerson);
      expect(requestModeOf(_rows[2]), RequestModeFilter.inPerson);
      expect(requestModeOf(_rows[3]), isNull);
    });
  });

  group('Vencent follow-up: filter sheet Search pill', () {
    testWidgets(
      'Requests: the Search pill is flush with the right content edge',
      (WidgetTester tester) async {
        await _pump(tester);
        await tester.tap(find.byKey(const Key('requests-filter-button')));
        await tester.pumpAndSettle();

        final Rect sheet = tester.getRect(find.byType(ClientFilterSheet));
        final Rect pill = tester.getRect(
          find.byKey(ClientFilterSheet.applyKey),
        );
        final Rect bar = tester.getRect(find.byKey(ClientFilterSheet.barKey));
        // The right content edge is the body's 20px inset.
        expect(pill.right, closeTo(sheet.right - 20, 0.01));
        // Still pinned to the very bottom: only the safe-area inset (none here) below.
        expect(
          tester.getSize(find.byType(ClientFilterSheet)).height,
          greaterThan(0),
        );
        expect(sheet.bottom - pill.bottom, closeTo(10, 0.01));
        expect(bar.bottom, sheet.bottom);
      },
    );
  });
}
