import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/domain/qr_scan_target.dart';
import 'package:mobile/features/delivery/presentation/screens/scan_document_code_screen.dart';
import 'package:mobile/features/home/data/client_directory.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/directory_view_all_screen.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/features/home/presentation/screens/qr_content_screen.dart';
import 'package:mobile/features/home/presentation/widgets/book_sheet.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/legal_field.dart';
import 'package:mobile/features/request/domain/open_slots.dart';

const NotaryOption _maria = NotaryOption(
  id: 'enp-1',
  firstName: 'Maria',
  lastName: 'Santos',
  city: 'Makati',
  province: 'Metro Manila',
  baseFeePhp: 500,
  kind: 'enp',
  isOnline: true,
  bionote: 'Notary for ten years.',
  legalSpecializations: <String>[
    'Civil & Family Law',
    'Taxation & Regulatory Compliance',
    'Corporate & Commercial Law',
  ],
);

const NotaryOption _jose = NotaryOption(
  id: 'enp-2',
  firstName: 'Jose',
  lastName: 'Reyes',
  city: 'Cebu City',
  province: 'Cebu',
  baseFeePhp: 500,
  kind: 'enp',
  legalSpecializations: <String>['Labor & Employment Law'],
);

const NotaryOption _ana = NotaryOption(
  id: 'law-1',
  firstName: 'Ana',
  lastName: 'Cruz',
  city: 'Quezon City',
  province: 'Metro Manila',
  baseFeePhp: 0,
  kind: 'lawyer',
  legalSpecializations: <String>['Civil & Family Law'],
);

class _FakeDirectory implements ClientDirectory {
  _FakeDirectory({List<DateTime>? slots}) : slots = slots ?? <DateTime>[];

  /// Notarization lists ENPs; consultation lists lawyers and the ENPs who consult.
  final List<NotaryOption> notarization = const <NotaryOption>[_maria, _jose];
  final List<NotaryOption> consultation = const <NotaryOption>[_ana, _maria];
  final List<DateTime> slots;
  final List<(String, AppointmentPurpose)> slotReads =
      <(String, AppointmentPurpose)>[];

  @override
  Future<List<NotaryOption>> list(AppointmentPurpose purpose) async =>
      purpose == AppointmentPurpose.notarization ? notarization : consultation;

  @override
  Future<LawyerOpenSlots> openSlots(
    String enpId,
    AppointmentPurpose purpose,
  ) async {
    slotReads.add((enpId, purpose));
    return LawyerOpenSlots(slots: slots);
  }
}

Widget _app(Widget child, {ClientDirectory? directory}) => ProviderScope(
  overrides: <Override>[
    clientDirectoryProvider.overrideWithValue(directory ?? _FakeDirectory()),
  ],
  child: MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: child,
  ),
);

void _phone(WidgetTester tester, {double height = 900}) {
  tester.view.physicalSize = Size(390, height);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
}

void main() {
  group('Home layout', () {
    Future<void> pumpHome(
      WidgetTester tester, {
      AsyncValue<List<NotaryOption>> enps =
          const AsyncValue<List<NotaryOption>>.data(<NotaryOption>[
            _maria,
            _ana,
          ]),
      int unread = 0,
      VoidCallback? onViewAll,
    }) async {
      _phone(tester, height: 1400);
      await tester.pumpWidget(
        _app(
          Scaffold(
            body: HomeDashboard(
              summary: HomeSummary(
                firstName: 'Maria',
                isVerified: true,
                documents: <HomeDocument>[
                  const HomeDocument(
                    id: 'd-1',
                    title: 'Affidavit of Loss',
                    status: HomeDocumentStatus.inProgress,
                  ),
                  HomeDocument(
                    id: 'd-2',
                    title: 'Deed of Sale',
                    status: HomeDocumentStatus.completed,
                    completedOn: DateTime.utc(2026, 12, 14),
                  ),
                ],
              ),
              now: DateTime(2026, 12, 16, 9),
              enps: enps,
              onViewAllEnps: onViewAll ?? () {},
              onBook: (_) {},
              onScanQr: () {},
              onOpenNotifications: () {},
              unreadNotifications: unread,
              onSeeAllDocuments: () {},
              onOpenDocument: (_) {},
            ),
          ),
        ),
      );
      await tester.pump();
    }

    testWidgets('logo, QR scanner and bell; no sidebar, avatar, greeting or '
        'search', (WidgetTester tester) async {
      await pumpHome(tester, unread: 2);

      expect(find.byKey(const Key('home-logo')), findsOneWidget);
      expect(find.byKey(const Key('home-scan-action')), findsOneWidget);
      expect(find.byKey(const Key('home-notifications')), findsOneWidget);
      expect(find.byKey(const Key('home-notifications-dot')), findsOneWidget);

      expect(find.byKey(const Key('screen-header-menu')), findsNothing);
      expect(find.byKey(const Key('home-greeting')), findsNothing);
      expect(find.byType(Drawer), findsNothing);
      expect(find.byType(TextField), findsNothing);
      expect(find.textContaining('Good morning'), findsNothing);
      expect(find.text('Anywhere in the Philippines'), findsNothing);
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(HomeDashboard)),
      );
      expect(find.bySemanticsLabel(l10n.docListOpenProfile), findsNothing);

      expect(find.text('Our ENPs'), findsOneWidget);
      expect(find.text('Recent transactions'), findsOneWidget);
      expect(find.text('Affidavit of Loss'), findsOneWidget);
      expect(find.byKey(const Key('home-enp-enp-1')), findsOneWidget);
      expect(find.byKey(const Key('home-enp-law-1')), findsOneWidget);
    });

    testWidgets('no unread notifications, no dot', (WidgetTester tester) async {
      await pumpHome(tester);
      expect(find.byKey(const Key('home-notifications-dot')), findsNothing);
    });

    testWidgets('View all opens the list', (WidgetTester tester) async {
      int opened = 0;
      await pumpHome(tester, onViewAll: () => opened++);
      await tester.tap(find.byKey(const Key('home-enps-view-all')));
      expect(opened, 1);
    });

    testWidgets('a failed directory says so instead of an empty row', (
      WidgetTester tester,
    ) async {
      await pumpHome(
        tester,
        enps: AsyncValue<List<NotaryOption>>.error(
          Exception('down'),
          StackTrace.empty,
        ),
      );
      expect(find.byKey(const Key('home-enps-failed')), findsOneWidget);
    });
  });

  group('ENP card', () {
    Future<void> pumpCard(
      WidgetTester tester,
      NotaryOption person, {
      FutureOr<void> Function()? onBook,
    }) async {
      _phone(tester);
      await tester.pumpWidget(
        _app(
          Scaffold(
            // As Home lays it out: a row the cards share a height in.
            body: Center(
              child: IntrinsicHeight(
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    HomeEnpCard(person: person, onBook: onBook ?? () {}),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    }

    testWidgets('online: the green dot, the ENP chip, the city and Book', (
      WidgetTester tester,
    ) async {
      int booked = 0;
      await pumpCard(tester, _maria, onBook: () => booked++);
      expect(find.byKey(const Key('directory-online-dot')), findsOneWidget);
      expect(find.byKey(const Key('directory-role-enp')), findsOneWidget);
      expect(find.text('ENP'), findsOneWidget);
      expect(find.text('Makati'), findsOneWidget);
      expect(find.text('Maria Santos'), findsOneWidget);
      await tester.tap(find.byKey(const Key('directory-book')));
      await tester.pump();
      expect(booked, 1);
    });

    testWidgets('offline: no dot; a lawyer gets the Lawyer chip', (
      WidgetTester tester,
    ) async {
      await pumpCard(tester, _ana);
      expect(find.byKey(const Key('directory-online-dot')), findsNothing);
      expect(find.byKey(const Key('directory-role-lawyer')), findsOneWidget);
      expect(find.text('Lawyer'), findsOneWidget);
    });

    testWidgets('the full-row card shows two specializations and +N', (
      WidgetTester tester,
    ) async {
      _phone(tester);
      await tester.pumpWidget(
        _app(
          Scaffold(
            body: DirectoryRowCard(person: _maria, onBook: () {}),
          ),
        ),
      );
      expect(find.text('Civil & Family Law'), findsOneWidget);
      expect(find.text('Taxation & Regulatory Compliance'), findsOneWidget);
      expect(find.text('Corporate & Commercial Law'), findsNothing);
      expect(find.text('+1'), findsOneWidget);
      expect(find.byKey(const Key('directory-book')), findsOneWidget);
    });
  });

  group('View all', () {
    Future<void> pumpViewAll(WidgetTester tester) async {
      _phone(tester);
      await tester.pumpWidget(_app(DirectoryViewAllScreen(onBook: (_, _) {})));
      await tester.pumpAndSettle();
    }

    Finder row(String id) => find.byKey(Key('directory-row-$id'));

    testWidgets('Notarization lists ENPs only; Consultation adds lawyers', (
      WidgetTester tester,
    ) async {
      await pumpViewAll(tester);
      expect(row('enp-1'), findsOneWidget);
      expect(row('enp-2'), findsOneWidget);
      expect(row('law-1'), findsNothing);

      await tester.tap(find.byKey(const Key('directory-tab-consultation')));
      await tester.pumpAndSettle();
      expect(row('law-1'), findsOneWidget);
      expect(row('enp-1'), findsOneWidget);
      expect(row('enp-2'), findsNothing);
    });

    testWidgets('search matches the name or the city', (
      WidgetTester tester,
    ) async {
      await pumpViewAll(tester);
      await tester.enterText(find.byKey(const Key('directory-search')), 'cebu');
      await tester.pump();
      expect(row('enp-2'), findsOneWidget);
      expect(row('enp-1'), findsNothing);

      await tester.enterText(
        find.byKey(const Key('directory-search')),
        'maria',
      );
      await tester.pump();
      expect(row('enp-1'), findsOneWidget);
      expect(row('enp-2'), findsNothing);

      await tester.enterText(find.byKey(const Key('directory-search')), 'zzz');
      await tester.pump();
      expect(find.byKey(const Key('directory-no-results')), findsOneWidget);
    });

    testWidgets('chips multi-select, "{n} selected", the bubble and clear all', (
      WidgetTester tester,
    ) async {
      // The chip row scrolls sideways: bring each chip on screen before pressing it.
      Future<void> tapChip(Finder chip) async {
        await tester.ensureVisible(chip);
        await tester.pumpAndSettle();
        await tester.tap(chip);
        await tester.pump();
      }

      await pumpViewAll(tester);
      expect(find.byKey(const Key('directory-selected-count')), findsNothing);

      await tapChip(find.byKey(const Key('directory-chip-civilFamily')));
      final Finder labor = find.byKey(
        const Key('directory-chip-laborEmployment'),
      );
      await tapChip(labor);

      expect(find.byKey(const Key('directory-selected-count')), findsOneWidget);
      expect(find.text('2 selected'), findsOneWidget);
      // Any selected specialization matches: Maria (civil) and Jose (labor).
      expect(row('enp-1'), findsOneWidget);
      expect(row('enp-2'), findsOneWidget);

      // Its own x removes one chip.
      await tapChip(
        find.byKey(const Key('directory-chip-remove-laborEmployment')),
      );
      expect(find.text('1 selected'), findsOneWidget);
      expect(row('enp-2'), findsNothing);

      await tapChip(find.byKey(const Key('directory-chip-laborEmployment')));

      // The count chip opens the bubble listing what is selected.
      await tapChip(find.text('2 selected'));
      expect(
        find.byKey(const Key('directory-selected-bubble')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('directory-bubble-civilFamily')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('directory-bubble-laborEmployment')),
        findsOneWidget,
      );

      await tester.tap(find.byKey(const Key('directory-bubble-clear-all')));
      await tester.pump();
      expect(find.byKey(const Key('directory-selected-bubble')), findsNothing);
      expect(find.byKey(const Key('directory-selected-count')), findsNothing);

      // The count chip's own x clears everything too.
      await tapChip(find.byKey(const Key('directory-chip-civilFamily')));
      await tapChip(find.byKey(const Key('directory-selected-clear')));
      expect(find.byKey(const Key('directory-selected-count')), findsNothing);
      expect(row('enp-2'), findsOneWidget);
    });

    testWidgets('the filter button lists every specialization to pick from', (
      WidgetTester tester,
    ) async {
      await pumpViewAll(tester);
      await tester.tap(find.byKey(const Key('directory-filter-button')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('directory-filter-sheet')), findsOneWidget);
      final Finder sheetList = find.descendant(
        of: find.byKey(const Key('directory-filter-sheet')),
        matching: find.byType(Scrollable),
      );
      for (final LegalField field in LegalField.values) {
        await tester.scrollUntilVisible(
          find.byKey(Key('directory-filter-${field.name}')),
          60,
          scrollable: sheetList,
        );
      }
      await tester.scrollUntilVisible(
        find.byKey(const Key('directory-filter-laborEmployment')),
        -60,
        scrollable: sheetList,
      );
      await tester.tap(
        find.byKey(const Key('directory-filter-laborEmployment')),
      );
      await tester.pump();
      await tester.tap(find.byKey(const Key('directory-filter-done')));
      await tester.pumpAndSettle();
      expect(find.text('1 selected'), findsOneWidget);
      expect(row('enp-2'), findsOneWidget);
      expect(row('enp-1'), findsNothing);
    });

    test('filterDirectory matches case-insensitively and by any field', () {
      expect(
        filterDirectory(const <NotaryOption>[
          _maria,
          _jose,
          _ana,
        ], query: 'METRO').map((NotaryOption n) => n.id),
        <String>['enp-1', 'law-1'],
      );
      expect(
        filterDirectory(
          const <NotaryOption>[_maria, _jose, _ana],
          selected: <LegalField>{LegalField.civilFamily},
        ).map((NotaryOption n) => n.id),
        <String>['enp-1', 'law-1'],
      );
    });
  });

  group('Book sheet', () {
    DateTime tomorrowAt(int hour) {
      final DateTime manila = DateTime.now().toUtc().add(
        const Duration(hours: 8, days: 1),
      );
      return DateTime.utc(
        manila.year,
        manila.month,
        manila.day,
        hour,
      ).subtract(const Duration(hours: 8));
    }

    Future<void> pumpSheet(
      WidgetTester tester, {
      required NotaryOption person,
      required _FakeDirectory directory,
      Future<void> Function(BookSelection)? onContinue,
    }) async {
      _phone(tester, height: 1600);
      await tester.pumpWidget(
        _app(
          Scaffold(
            body: BookSheet(
              person: person,
              onContinue: onContinue ?? (_) async {},
              onClose: () {},
            ),
          ),
          directory: directory,
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('no Consultation tab when the person does not offer it', (
      WidgetTester tester,
    ) async {
      await pumpSheet(tester, person: _jose, directory: _FakeDirectory());
      expect(
        find.byKey(const Key('book-sheet-tab-notarization')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('book-sheet-tab-consultation')),
        findsNothing,
      );
    });

    testWidgets('both tabs when they offer consultation, with separate '
        'schedules', (WidgetTester tester) async {
      final _FakeDirectory directory = _FakeDirectory();
      await pumpSheet(tester, person: _maria, directory: directory);
      expect(
        find.byKey(const Key('book-sheet-tab-consultation')),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const Key('book-sheet-tab-consultation')));
      await tester.pumpAndSettle();
      expect(
        directory.slotReads,
        containsAll(<(String, AppointmentPurpose)>[
          ('enp-1', AppointmentPurpose.notarization),
          ('enp-1', AppointmentPurpose.consultation),
        ]),
      );
      expect(find.byKey(const Key('book-sheet-qr')), findsOneWidget);
      expect(find.text('Notary for ten years.'), findsOneWidget);
      expect(find.text('+0'), findsNothing);
    });

    testWidgets('picking a time enables Continue, which hands on the slot', (
      WidgetTester tester,
    ) async {
      final DateTime nine = tomorrowAt(9);
      final DateTime ten = tomorrowAt(10);
      final List<BookSelection> got = <BookSelection>[];
      await pumpSheet(
        tester,
        person: _jose,
        directory: _FakeDirectory(slots: <DateTime>[nine, ten]),
        onContinue: (BookSelection s) async => got.add(s),
      );

      final Finder cont = find.byKey(const Key('book-sheet-continue'));
      expect(tester.widget<FilledButton>(cont).onPressed, isNull);
      expect(find.text('Select a time to continue'), findsOneWidget);

      await tester.tap(find.byKey(const Key('book-sheet-time-1')));
      await tester.pump();
      expect(tester.widget<FilledButton>(cont).onPressed, isNotNull);
      expect(find.text('Continue'), findsOneWidget);

      await tester.tap(cont);
      await tester.pumpAndSettle();
      expect(got, hasLength(1));
      expect(got.single.slot, ten);
      expect(got.single.purpose, AppointmentPurpose.notarization);
      expect(got.single.person.id, 'enp-2');
    });

    testWidgets('a lawyer is booked for consultation only', (
      WidgetTester tester,
    ) async {
      await pumpSheet(tester, person: _ana, directory: _FakeDirectory());
      expect(
        find.byKey(const Key('book-sheet-tab-notarization')),
        findsNothing,
      );
      expect(
        find.byKey(const Key('book-sheet-tab-consultation')),
        findsOneWidget,
      );
    });

    test('the profile QR is the public page', () {
      expect(profileQrData('enp-1'), endsWith('/u/enp-1'));
    });
  });

  group('QR handling', () {
    final Set<String> hosts = <String>{'notario.ph', 'app.example.ph'};
    bool isAppRoute(String path) => RouteRegistry.byPath(path) != null;

    test('a notario.ph link the app has a route for opens in the app', () {
      final QrScanTarget? t = qrScanTarget(
        'https://notario.ph/book/tok-12345678?x=1',
        hosts: hosts,
        isAppRoute: isAppRoute,
      );
      expect(t, isA<QrAppLink>());
      expect((t! as QrAppLink).location, '/book/tok-12345678?x=1');
      expect(
        qrScanTarget(
          'https://www.notario.ph/book/tok-12345678',
          hosts: hosts,
          isAppRoute: isAppRoute,
        ),
        isA<QrAppLink>(),
      );
    });

    test('anything else is content, and a bare code is still a document', () {
      expect(
        qrScanTarget(
          'https://example.com/book/tok-12345678',
          hosts: hosts,
          isAppRoute: isAppRoute,
        ),
        isA<QrOtherContent>(),
      );
      expect(
        qrScanTarget(
          'WIFI:S:home;T:WPA;P:secret;;',
          hosts: hosts,
          isAppRoute: isAppRoute,
        ),
        isA<QrOtherContent>(),
      );
      expect(
        qrScanTarget('ABC123XY', hosts: hosts, isAppRoute: isAppRoute),
        isA<QrDocumentCode>(),
      );
      expect(
        qrScanTarget(
          'https://notario.ph/verify/document?code=ABC123',
          hosts: hosts,
          isAppRoute: (_) => false,
        ),
        isA<QrDocumentCode>(),
      );
    });

    Future<void> pumpScanner(
      WidgetTester tester,
      StreamController<BarcodeCapture> feed, {
      required List<String> links,
      required List<String> content,
      required List<String> codes,
    }) async {
      _phone(tester);
      await tester.pumpWidget(
        _app(
          ScanDocumentCodeScreen(
            onCode: codes.add,
            onTypeInstead: () {},
            onBack: () {},
            onEnpClientInvite: (_) {},
            onAppLink: links.add,
            onOtherContent: content.add,
            isAppRoute: isAppRoute,
            appLinkHosts: hosts,
            previewBuilder: (_) => const SizedBox.expand(),
            captures: feed.stream,
          ),
        ),
      );
    }

    BarcodeCapture code(String raw) =>
        BarcodeCapture(barcodes: <Barcode>[Barcode(rawValue: raw)]);

    testWidgets('the scanner routes a notario.ph link in the app', (
      WidgetTester tester,
    ) async {
      final StreamController<BarcodeCapture> feed =
          StreamController<BarcodeCapture>();
      addTearDown(feed.close);
      final List<String> links = <String>[];
      final List<String> content = <String>[];
      final List<String> codes = <String>[];
      await pumpScanner(
        tester,
        feed,
        links: links,
        content: content,
        codes: codes,
      );
      feed.add(code('https://notario.ph/book/tok-12345678'));
      await tester.pump();
      expect(links, <String>['/book/tok-12345678']);
      expect(content, isEmpty);
      expect(codes, isEmpty);
    });

    testWidgets('the scanner shows any other QR on the content page', (
      WidgetTester tester,
    ) async {
      final StreamController<BarcodeCapture> feed =
          StreamController<BarcodeCapture>();
      addTearDown(feed.close);
      final List<String> links = <String>[];
      final List<String> content = <String>[];
      final List<String> codes = <String>[];
      await pumpScanner(
        tester,
        feed,
        links: links,
        content: content,
        codes: codes,
      );
      feed.add(code('https://example.com/menu'));
      await tester.pump();
      expect(content, <String>['https://example.com/menu']);
      expect(links, isEmpty);
      expect(codes, isEmpty);
    });

    testWidgets('the content page shows what the QR says', (
      WidgetTester tester,
    ) async {
      _phone(tester);
      await tester.pumpWidget(
        _app(const QrContentScreen(content: 'Hello from a poster')),
      );
      expect(find.byKey(const Key('qr-content-screen')), findsOneWidget);
      expect(find.text('Hello from a poster'), findsOneWidget);
      expect(find.byKey(const Key('qr-content-copy')), findsOneWidget);
    });
  });
}
