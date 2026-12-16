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
  int unread = 0,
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
            unreadNotifications: unread,
            onScanQr: () async {},
            onOpenNotifications: () async {},
            onOpen: (DocumentSummary d) async => opened.add(d.id),
            onGetHelp: (DocumentSummary _) {},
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
    testWidgets('the home top bar, title, filter and search; no old header', (
      WidgetTester tester,
    ) async {
      await _pump(tester, unread: 2);
      expect(find.byKey(const Key('home-logo')), findsOneWidget);
      expect(find.byKey(const Key('home-scan-action')), findsOneWidget);
      expect(find.byKey(const Key('home-notifications')), findsOneWidget);
      expect(find.byKey(const Key('home-notifications-dot')), findsOneWidget);
      expect(find.byType(QScreenHeader), findsNothing);
      expect(find.text('Upload a document'), findsNothing);
      expect(find.text('Anywhere in the Philippines'), findsNothing);
      expect(find.textContaining('Manage your notarizations'), findsNothing);

      final Text title = tester.widget<Text>(
        find.byKey(const Key('requests-title')),
      );
      expect(title.data, 'Requests');
      expect(title.style?.fontWeight, FontWeight.w800);

      final Rect filter = tester.getRect(
        find.byKey(const Key('requests-filter-button')),
      );
      final Rect search = tester.getRect(
        find.byKey(const Key('requests-search')),
      );
      expect(filter.right, lessThan(search.left));
      expect(find.text('Search requests'), findsOneWidget);
      // The tab sits directly under the search, full width.
      final Rect tabs = tester.getRect(find.byKey(const Key('requests-tabs')));
      expect(tabs.top, greaterThan(search.bottom));
      expect(tabs.width, closeTo(393 - 40, 0.5));
    });

    testWidgets('the tab filters by request type, selected in solid blue', (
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
      expect(pill('notarization').color, kClientHomeBrandBlue);
      expect(label('notarization').style?.color, AppPalette.white);
      expect(pill('consultation').color, AppPalette.white);
      expect(label('consultation').style?.color, AppPalette.navy);

      await tester.tap(find.byKey(const Key('requests-tab-consultation')));
      await tester.pumpAndSettle();
      expect(_card('c1'), findsOneWidget);
      expect(_card('a1'), findsNothing);
      expect(pill('consultation').color, kClientHomeBrandBlue);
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
      expect(pillOf('a3').color, AppSemanticColors.errorContainer);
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

    testWidgets('the filter sheet: Status, Date and Session mode, live count', (
      WidgetTester tester,
    ) async {
      await _pump(tester);
      await tester.tap(find.byKey(const Key('requests-filter-button')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('requests-filter-sheet')), findsOneWidget);
      for (final String section in <String>['Status', 'Date', 'Session mode']) {
        expect(find.text(section), findsOneWidget);
      }
      // Ten statuses, then See more for the rest.
      for (final PlainStatus s in requestStatusFilters.take(10)) {
        expect(
          find.byKey(Key('requests-filter-status-${s.name}')),
          findsOneWidget,
        );
      }
      expect(
        find.byKey(
          Key('requests-filter-status-${requestStatusFilters.last.name}'),
        ),
        findsNothing,
      );
      final Finder more = find.byKey(ClientFilterSheet.moreKey('status'));
      await tester.tap(more);
      await tester.pumpAndSettle();
      expect(
        find.byKey(
          Key('requests-filter-status-${requestStatusFilters.last.name}'),
        ),
        findsOneWidget,
      );

      // Three notarizations on the open tab.
      expect(find.text('See 3 results'), findsOneWidget);
      await tester.ensureVisible(
        find.byKey(const Key('requests-filter-mode-inPerson')),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('requests-filter-mode-inPerson')));
      await tester.pump();
      // Deed of Sale (in person) and the hybrid SPA the client attends in person.
      expect(find.text('See 2 results'), findsOneWidget);
      await tester.ensureVisible(
        find.byKey(const Key('requests-filter-date-today')),
      );
      await tester.tap(find.byKey(const Key('requests-filter-date-today')));
      await tester.pump();
      expect(find.text('See 1 result'), findsOneWidget);
      await tester.tap(find.byKey(ClientFilterSheet.clearKey));
      await tester.pump();
      expect(find.text('See 3 results'), findsOneWidget);

      await tester.ensureVisible(
        find.byKey(const Key('requests-filter-status-cancelled')),
      );
      await tester.tap(
        find.byKey(const Key('requests-filter-status-cancelled')),
      );
      await tester.pump();
      expect(find.text('See 1 result'), findsOneWidget);
      await tester.tap(find.byKey(ClientFilterSheet.applyKey));
      await tester.pumpAndSettle();
      expect(_card('a3'), findsOneWidget);
      expect(_card('a1'), findsNothing);
      expect(find.byKey(const Key('requests-filter-dot')), findsOneWidget);
    });

    testWidgets('filters that match nothing say so', (
      WidgetTester tester,
    ) async {
      await _pump(tester);
      await tester.tap(find.byKey(const Key('requests-filter-button')));
      await tester.pumpAndSettle();
      await tester.tap(
        find.byKey(const Key('requests-filter-status-notarized')),
      );
      await tester.pump();
      expect(find.text('See 0 results'), findsOneWidget);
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
      expect(find.byKey(const Key('requests-title')), findsOneWidget);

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
      expect(on(friday, RequestDateFilter.upcoming), isTrue);
      expect(on(friday, RequestDateFilter.thisWeek), isTrue);
      expect(on(past, RequestDateFilter.thisWeek), isFalse);
      expect(on(past, RequestDateFilter.past), isTrue);
      expect(on(_rows[3], RequestDateFilter.thisWeek), isTrue);
    });

    test('session mode comes from the appointment', () {
      expect(requestModeOf(_rows[0]), RequestModeFilter.online);
      expect(requestModeOf(_rows[1]), RequestModeFilter.inPerson);
      expect(requestModeOf(_rows[2]), RequestModeFilter.inPerson);
      expect(requestModeOf(_rows[3]), isNull);
    });
  });
}
