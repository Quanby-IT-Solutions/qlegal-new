import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:intl/intl.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/domain/qr_scan_target.dart';
import 'package:mobile/features/delivery/presentation/screens/scan_document_code_screen.dart';
import 'package:mobile/features/home/data/client_directory.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/directory_view_all_screen.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/features/home/presentation/screens/qr_content_screen.dart';
import 'package:mobile/features/home/presentation/widgets/book_sheet.dart';
import 'package:mobile/features/home/presentation/widgets/client_filter_sheet.dart';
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

String dayKey(DateTime instant) {
  final DateTime d = manilaDay(instant);
  String two(int n) => n.toString().padLeft(2, '0');
  return '${d.year}-${two(d.month)}-${two(d.day)}';
}

/// Taps the calendar day of [instant], moving to the next month if it is there.
Future<void> openDay(WidgetTester tester, DateTime instant) async {
  final Finder day = find.byKey(Key('book-sheet-day-${dayKey(instant)}'));
  if (day.evaluate().isEmpty) {
    await tester.tap(find.byKey(const Key('book-sheet-month-next')));
    await tester.pumpAndSettle();
  }
  await tester.ensureVisible(day);
  await tester.pumpAndSettle();
  await tester.tap(day);
  await tester.pumpAndSettle();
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

    testWidgets('logo, QR scanner and bell; no sidebar, avatar or search', (
      WidgetTester tester,
    ) async {
      await pumpHome(tester, unread: 2);

      expect(find.byKey(const Key('home-logo')), findsOneWidget);
      expect(find.byKey(const Key('home-scan-action')), findsOneWidget);
      expect(find.byKey(const Key('home-notifications')), findsOneWidget);
      expect(find.byKey(const Key('home-notifications-dot')), findsOneWidget);

      expect(find.byKey(const Key('screen-header-menu')), findsNothing);
      // Option A5: the greeting card is back, under the top bar.
      expect(find.byKey(const Key('home-greeting')), findsOneWidget);
      expect(find.byType(Drawer), findsNothing);
      expect(find.byType(TextField), findsNothing);
      expect(find.text('Good morning,'), findsOneWidget);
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

    testWidgets('online: the green dot, the ENP chip and Book, no city', (
      WidgetTester tester,
    ) async {
      int booked = 0;
      await pumpCard(tester, _maria, onBook: () => booked++);
      expect(find.byKey(const Key('directory-online-dot')), findsOneWidget);
      expect(find.byKey(const Key('directory-role-enp')), findsOneWidget);
      expect(find.text('ENP'), findsOneWidget);
      expect(find.text('Maria Santos'), findsOneWidget);
      // The whole card is the tap target (carousel redesign).
      await tester.tap(find.byKey(const Key('directory-book-now')));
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

    testWidgets('the filter button opens the shared filter sheet', (
      WidgetTester tester,
    ) async {
      await pumpViewAll(tester);
      await tester.tap(find.byKey(const Key('directory-filter-button')));
      await tester.pumpAndSettle();
      final Finder sheet = find.byKey(const Key('directory-filter-sheet'));
      expect(sheet, findsOneWidget);
      expect(
        find.descendant(of: sheet, matching: find.text('Filter')),
        findsOneWidget,
      );
      expect(find.byKey(ClientFilterSheet.closeKey), findsOneWidget);
      for (final String section in <String>[
        'Role',
        'Availability',
        'Specializations',
      ]) {
        expect(
          find.descendant(of: sheet, matching: find.text(section)),
          findsOneWidget,
        );
      }
      expect(
        find.byKey(const Key('directory-filter-role-enp')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('directory-filter-role-lawyer')),
        findsOneWidget,
      );
      expect(find.byKey(const Key('directory-filter-online')), findsOneWidget);

      // Specializations: every chip shows, no See more / See less.
      final List<LegalField> fields = LegalField.values;
      for (final LegalField f in fields) {
        expect(find.byKey(Key('directory-filter-${f.name}')), findsOneWidget);
      }
      expect(find.text('See more'), findsNothing);
      expect(find.text('See less'), findsNothing);

      // The apply button just says "Search", and no badge before anything is applied.
      expect(find.byKey(const Key('directory-filter-badge')), findsNothing);
      final Finder apply = find.byKey(ClientFilterSheet.applyKey);
      expect(
        find.descendant(of: apply, matching: find.text('Search')),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const Key('directory-filter-online')));
      await tester.pump();
      expect(
        find.descendant(of: apply, matching: find.text('Search')),
        findsOneWidget,
      );
      expect(find.textContaining('result'), findsNothing);

      // Selected chip: light blue fill, blue border, blue text.
      // Selected chip: light blue fill, blue border, blue text.
      final Material chip = tester.widget<Material>(
        find
            .descendant(
              of: find.byKey(const Key('directory-filter-online')),
              matching: find.byType(Material),
            )
            .first,
      );
      expect(chip.color, kClientFilterSelectedFill);
      expect((chip.shape! as StadiumBorder).side.color, kClientHomeBrandBlue);
      final Text chipText = tester.widget<Text>(
        find.descendant(
          of: find.byKey(const Key('directory-filter-online')),
          matching: find.byType(Text),
        ),
      );
      expect(chipText.style?.color, kClientHomeBrandBlue);

      // Clear empties the sheet's selection.
      await tester.tap(find.byKey(ClientFilterSheet.clearKey));
      await tester.pump();
      expect(
        find.descendant(of: apply, matching: find.text('Search')),
        findsOneWidget,
      );
      final Material cleared = tester.widget<Material>(
        find
            .descendant(
              of: find.byKey(const Key('directory-filter-online')),
              matching: find.byType(Material),
            )
            .first,
      );
      expect(cleared.color, kClientHomeRoundButton);

      // The pill button: fully rounded, brand blue, white text, pinned to the bottom.
      final ButtonStyle style = tester.widget<FilledButton>(apply).style!;
      expect(style.shape!.resolve(<WidgetState>{}), isA<StadiumBorder>());
      expect(
        style.backgroundColor!.resolve(<WidgetState>{}),
        kClientHomeBrandBlue,
      );
      expect(
        tester.getRect(find.byKey(ClientFilterSheet.barKey)).bottom,
        tester.view.physicalSize.height / tester.view.devicePixelRatio,
      );

      await tester.tap(
        find.byKey(const Key('directory-filter-laborEmployment')),
      );
      await tester.pump();
      await tester.tap(apply);
      await tester.pumpAndSettle();
      expect(sheet, findsNothing);
      // One active filter: the badge shows 1.
      final Finder badge = find.byKey(const Key('directory-filter-badge'));
      expect(badge, findsOneWidget);
      expect(
        find.descendant(of: badge, matching: find.text('1')),
        findsOneWidget,
      );
      // The inline chip row and "{n} selected" read the same selection.
      expect(find.text('1 selected'), findsOneWidget);
      expect(row('enp-2'), findsOneWidget);
      expect(row('enp-1'), findsNothing);

      // Opening again starts from what is applied.
      await tester.tap(find.byKey(const Key('directory-filter-button')));
      await tester.pumpAndSettle();
      expect(
        find.descendant(of: apply, matching: find.text('Search')),
        findsOneWidget,
      );
    });

    testWidgets('the X closes the filter without applying it', (
      WidgetTester tester,
    ) async {
      await pumpViewAll(tester);
      await tester.tap(find.byKey(const Key('directory-filter-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('directory-filter-online')));
      await tester.pump();
      await tester.tap(find.byKey(ClientFilterSheet.closeKey));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('directory-filter-sheet')), findsNothing);
      expect(row('enp-1'), findsOneWidget);
      expect(row('enp-2'), findsOneWidget);
    });

    testWidgets('Role and Availability narrow the list', (
      WidgetTester tester,
    ) async {
      await pumpViewAll(tester);
      await tester.tap(find.byKey(const Key('directory-tab-consultation')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('directory-filter-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('directory-filter-role-lawyer')));
      await tester.pump();
      await tester.tap(find.byKey(ClientFilterSheet.applyKey));
      await tester.pumpAndSettle();
      expect(row('law-1'), findsOneWidget);
      expect(row('enp-1'), findsNothing);
      // Role is not a specialization: no "{n} selected" chip.
      expect(find.byKey(const Key('directory-selected-count')), findsNothing);
    });

    test('filterDirectory narrows by role and by online now', () {
      const List<NotaryOption> all = <NotaryOption>[_maria, _jose, _ana];
      expect(
        filterDirectory(
          all,
          roles: <DirectoryRole>{DirectoryRole.lawyer},
        ).map((NotaryOption n) => n.id),
        <String>['law-1'],
      );
      expect(
        filterDirectory(
          all,
          roles: <DirectoryRole>{DirectoryRole.enp},
        ).map((NotaryOption n) => n.id),
        <String>['enp-1', 'enp-2'],
      );
      expect(
        filterDirectory(all, onlineOnly: true).map((NotaryOption n) => n.id),
        <String>['enp-1'],
      );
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

      await openDay(tester, nine);
      await tester.tap(find.byKey(const Key('book-sheet-time-1')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('book-sheet-day-sheet')), findsNothing);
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

  group('Sorting and chip colours', () {
    NotaryOption person(
      String id, {
      bool online = false,
      String kind = 'enp',
    }) => NotaryOption(
      id: id,
      firstName: id,
      lastName: 'Test',
      city: 'Makati',
      province: 'Metro Manila',
      baseFeePhp: 0,
      kind: kind,
      isOnline: online,
    );

    test(
      'onlineFirst puts online people first and keeps the rest in order',
      () {
        final List<NotaryOption> sorted = onlineFirst(<NotaryOption>[
          person('a'),
          person('b', online: true),
          person('c'),
          person('d', online: true),
        ]);
        expect(sorted.map((NotaryOption p) => p.id).toList(), <String>[
          'b',
          'd',
          'a',
          'c',
        ]);
      },
    );

    test('homeDirectoryProvider lists online people first', () async {
      final ProviderContainer container = ProviderContainer(
        overrides: <Override>[
          clientDirectoryProvider.overrideWithValue(_FakeDirectory()),
        ],
      );
      addTearDown(container.dispose);
      final List<NotaryOption> people = await container.read(
        homeDirectoryProvider.future,
      );
      // Maria is online; Jose and Ana are not, and keep their merged order.
      expect(people.map((NotaryOption p) => p.id).toList(), <String>[
        'enp-1',
        'enp-2',
        'law-1',
      ]);
    });

    testWidgets('View all lists online people first', (
      WidgetTester tester,
    ) async {
      _phone(tester);
      await tester.pumpWidget(_app(DirectoryViewAllScreen(onBook: (_, _) {})));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('directory-tab-consultation')));
      await tester.pumpAndSettle();
      // Consultation lists Ana (offline) then Maria (online).
      expect(
        tester.getTopLeft(find.byKey(const Key('directory-row-enp-1'))).dy,
        lessThan(
          tester.getTopLeft(find.byKey(const Key('directory-row-law-1'))).dy,
        ),
      );
    });

    testWidgets('role chips: ENP green, Lawyer orange', (
      WidgetTester tester,
    ) async {
      _phone(tester);
      await tester.pumpWidget(
        _app(
          Scaffold(
            body: Column(
              children: <Widget>[
                DirectoryRoleChip(person: _maria),
                DirectoryRoleChip(person: _ana),
              ],
            ),
          ),
        ),
      );
      Color? fillOf(String key) {
        final Container box = tester.widget<Container>(
          find
              .descendant(
                of: find.byKey(Key(key)),
                matching: find.byType(Container),
              )
              .first,
        );
        return (box.decoration as BoxDecoration?)?.color;
      }

      expect(fillOf('directory-role-enp'), AppSemanticColors.successContainer);
      expect(
        fillOf('directory-role-lawyer'),
        AppSemanticColors.warningContainer,
      );
      expect(
        tester.widget<Text>(find.text('ENP')).style?.color,
        AppSemanticColors.success,
      );
      expect(
        tester.widget<Text>(find.text('Lawyer')).style?.color,
        AppSemanticColors.warning,
      );
    });
  });

  group('Book sheet changes', () {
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
    }) async {
      _phone(tester, height: 1600);
      await tester.pumpWidget(
        _app(
          Scaffold(
            body: MediaQuery(
              data: const MediaQueryData(
                size: Size(390, 1600),
                padding: EdgeInsets.only(top: 47, bottom: 34),
              ),
              child: BookSheet(
                person: person,
                onContinue: (_) async {},
                onClose: () {},
              ),
            ),
          ),
          directory: directory,
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('no bionote shows "No bionote" beside the QR', (
      WidgetTester tester,
    ) async {
      await pumpSheet(tester, person: _jose, directory: _FakeDirectory());
      expect(find.byKey(const Key('book-sheet-no-bionote')), findsOneWidget);
      expect(find.text('No bionote'), findsOneWidget);
      expect(find.byKey(const Key('book-sheet-qr')), findsOneWidget);
    });

    testWidgets('a bionote is shown as written', (WidgetTester tester) async {
      await pumpSheet(tester, person: _maria, directory: _FakeDirectory());
      expect(find.text('Notary for ten years.'), findsOneWidget);
      expect(find.byKey(const Key('book-sheet-no-bionote')), findsNothing);
    });

    testWidgets('no time zone label', (WidgetTester tester) async {
      await pumpSheet(tester, person: _maria, directory: _FakeDirectory());
      expect(find.text('Asia/Manila (GMT+8)'), findsNothing);
    });

    testWidgets(
      'the back button sits below the status bar and above the photo',
      (WidgetTester tester) async {
        await pumpSheet(tester, person: _maria, directory: _FakeDirectory());
        final Rect back = tester.getRect(
          find.byKey(const Key('book-sheet-back')),
        );
        expect(back.top, greaterThanOrEqualTo(47 + 24));
        final Rect photo = tester.getRect(find.byType(DirectoryAvatar).first);
        expect(back.bottom, lessThan(photo.top));
      },
    );

    testWidgets('calendar: a dot on days with slots; a day opens its times', (
      WidgetTester tester,
    ) async {
      final DateTime nine = tomorrowAt(9);
      final DateTime ten = tomorrowAt(10);
      await pumpSheet(
        tester,
        person: _jose,
        directory: _FakeDirectory(slots: <DateTime>[nine, ten]),
      );
      expect(find.byKey(const Key('book-sheet-calendar')), findsOneWidget);
      expect(find.byKey(const Key('book-sheet-dates-next')), findsNothing);
      final Finder dot = find.byKey(Key('book-sheet-day-dot-${dayKey(nine)}'));
      if (dot.evaluate().isEmpty &&
          find
              .byKey(Key('book-sheet-day-${dayKey(nine)}'))
              .evaluate()
              .isEmpty) {
        await tester.tap(find.byKey(const Key('book-sheet-month-next')));
        await tester.pumpAndSettle();
      }
      expect(dot, findsOneWidget);
      // Today has no slots here, so no dot; and only dotted days open a sheet.
      expect(
        find.byKey(Key('book-sheet-day-dot-${dayKey(DateTime.now().toUtc())}')),
        findsNothing,
      );

      await openDay(tester, nine);
      expect(find.byKey(const Key('book-sheet-day-sheet')), findsOneWidget);
      expect(find.byKey(const Key('book-sheet-time-0')), findsOneWidget);
      expect(find.byKey(const Key('book-sheet-time-1')), findsOneWidget);
      expect(find.byKey(const Key('book-sheet-time-2')), findsNothing);
    });

    testWidgets(
      'opened as a modal sheet, the back button clears the status bar '
      'read from the view',
      (WidgetTester tester) async {
        _phone(tester, height: 900);
        // A Redmi-like status bar: 40 logical px, in physical pixels.
        tester.view.padding = const FakeViewPadding(top: 40);
        tester.view.viewPadding = const FakeViewPadding(top: 40);
        addTearDown(tester.view.resetPadding);
        addTearDown(tester.view.resetViewPadding);
        await tester.pumpWidget(
          _app(
            Scaffold(
              body: Builder(
                builder: (BuildContext context) => TextButton(
                  key: const Key('open-book'),
                  onPressed: () => showBookSheet(context, _maria),
                  child: const Text('Open'),
                ),
              ),
            ),
          ),
        );
        await tester.tap(find.byKey(const Key('open-book')));
        await tester.pumpAndSettle();
        final Rect back = tester.getRect(
          find.byKey(const Key('book-sheet-back')),
        );
        expect(back.top, greaterThanOrEqualTo(40 + 24));
        final Rect photo = tester.getRect(find.byType(DirectoryAvatar).first);
        expect(back.bottom + 8, lessThanOrEqualTo(photo.top));
      },
    );

    testWidgets('the tapped day gets the brand-blue circle, and the old one '
        'loses it', (WidgetTester tester) async {
      final DateTime nine = tomorrowAt(9);
      final DateTime next = nine.add(const Duration(days: 1));
      await pumpSheet(
        tester,
        person: _jose,
        directory: _FakeDirectory(slots: <DateTime>[nine, next]),
      );
      Finder selected(DateTime at) =>
          find.byKey(Key('book-sheet-day-selected-${dayKey(at)}'));
      expect(find.byKey(const Key('book-sheet-day-sheet')), findsNothing);
      await openDay(tester, nine);
      expect(selected(nine), findsOneWidget);
      final Container circle = tester.widget<Container>(selected(nine));
      final BoxDecoration deco = circle.decoration! as BoxDecoration;
      expect(deco.color, kClientHomeBrandBlue);
      expect(deco.shape, BoxShape.circle);
      final Finder dayText = find.descendant(
        of: find.byKey(Key('book-sheet-day-${dayKey(nine)}')),
        matching: find.text(manilaDay(nine).day.toString()),
      );
      expect(
        tester
            .widget<AnimatedDefaultTextStyle>(
              find
                  .ancestor(
                    of: dayText,
                    matching: find.byType(AnimatedDefaultTextStyle),
                  )
                  .first,
            )
            .style
            .color,
        AppPalette.white,
      );
      // The dot stays, below the circle.
      expect(
        find.byKey(Key('book-sheet-day-dot-${dayKey(nine)}')),
        findsOneWidget,
      );
      // Close the day sheet without picking, then pick the next day.
      await tester.tapAt(const Offset(10, 10));
      await tester.pumpAndSettle();
      await openDay(tester, next);
      await tester.pumpAndSettle();
      expect(selected(nine), findsNothing);
      expect(selected(next), findsOneWidget);
    });

    testWidgets('the day sheet: date pill on top, every time, no toggle', (
      WidgetTester tester,
    ) async {
      final List<DateTime> slots = <DateTime>[
        for (int h = 6; h < 18; h++) tomorrowAt(h),
      ];
      final DateTime nine = tomorrowAt(9);
      await pumpSheet(
        tester,
        person: _jose,
        directory: _FakeDirectory(slots: slots),
      );
      await openDay(tester, nine);
      final Finder pill = find.byKey(const Key('book-sheet-day-pill'));
      expect(pill, findsOneWidget);
      final Container box = tester.widget<Container>(pill);
      expect((box.decoration! as BoxDecoration).color, kClientHomeBrandBlue);
      final Text label = tester.widget<Text>(
        find.descendant(of: pill, matching: find.byType(Text)),
      );
      expect(label.data, DateFormat.MMMEd('en').format(manilaDay(nine)));
      expect(label.style?.color, AppPalette.white);
      final Rect pillRect = tester.getRect(pill);
      final Rect sheet = tester.getRect(
        find.byKey(const Key('book-sheet-day-sheet')),
      );
      expect(pillRect.center.dx, closeTo(sheet.center.dx, 1));
      expect(
        pillRect.bottom,
        lessThan(tester.getRect(find.byKey(const Key('book-sheet-times'))).top),
      );
      expect(find.byKey(const Key('book-sheet-show-all')), findsNothing);
      expect(find.text('Show all times'), findsNothing);
      // All 12 times exist, and the grid can scroll.
      for (int i = 0; i < 12; i++) {
        expect(
          find.byKey(Key('book-sheet-time-$i'), skipOffstage: false),
          findsOneWidget,
        );
      }
      final GridView grid = tester.widget<GridView>(
        find.byKey(const Key('book-sheet-times')),
      );
      expect(grid.physics, isNot(isA<NeverScrollableScrollPhysics>()));
    });
  });

  group('Our ENPs carousel', () {
    Future<void> pumpCard(
      WidgetTester tester,
      NotaryOption person, {
      FutureOr<void> Function()? onBook,
      double textScale = 1,
    }) async {
      _phone(tester);
      await tester.pumpWidget(
        _app(
          MediaQuery(
            data: MediaQueryData(textScaler: TextScaler.linear(textScale)),
            child: Scaffold(
              body: Center(
                child: IntrinsicHeight(
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      HomeEnpCard(
                        person: person,
                        onBook: onBook ?? () {},
                        width: HomeEnpCard.widthForScreen(390),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    }

    Rect image(WidgetTester tester) =>
        tester.getRect(find.byKey(const Key('home-enp-image')));

    testWidgets('the image is landscape, about 4:3, with radius 16', (
      WidgetTester tester,
    ) async {
      await pumpCard(tester, _maria);
      final Rect r = image(tester);
      expect(r.width / r.height, closeTo(4 / 3, 0.01));
      expect(r.width, greaterThan(r.height));
      final ClipRRect clip = tester.widget<ClipRRect>(
        find.byKey(const Key('home-enp-image')),
      );
      expect(clip.borderRadius, BorderRadius.circular(16));
    });

    testWidgets(
      'no photo: a blank-profile placeholder in a landscape rounded rect, no initial',
      (WidgetTester tester) async {
        await pumpCard(tester, _jose);
        final Finder tile = find.byKey(const Key('home-enp-image'));
        final ClipRRect clip = tester.widget<ClipRRect>(tile);
        expect(clip.clipper, isNull);
        expect(clip.borderRadius, BorderRadius.circular(16));
        final Finder placeholder = find.byKey(
          const Key('home-enp-placeholder'),
        );
        expect(placeholder, findsOneWidget);
        final CustomPaint paint = tester.widget<CustomPaint>(placeholder);
        expect(paint.painter, isA<BlankProfilePainter>());
        expect(BlankProfilePainter.background, const Color(0xFFDCE6FA));
        expect(BlankProfilePainter.figure, const Color(0xFFF7F9FD));
        expect(find.byKey(const Key('home-enp-initial')), findsNothing);
        expect(
          find.descendant(of: tile, matching: find.byType(Text)),
          findsNothing,
        );
        expect(
          find.descendant(of: tile, matching: find.byType(CircleAvatar)),
          findsNothing,
        );
        // Decorative only: excluded from semantics.
        expect(
          find.ancestor(
            of: placeholder,
            matching: find.byType(ExcludeSemantics),
          ),
          findsWidgets,
        );
        final Rect r = image(tester);
        expect(r.width, greaterThan(r.height));
        expect(tester.getRect(placeholder), r);
        // The badge and the dot stay on top (Jose is offline: badge only).
        expect(find.byKey(const Key('directory-role-enp')), findsOneWidget);
      },
    );

    testWidgets('photos decode at the drawn size times the pixel ratio, sharp', (
      WidgetTester tester,
    ) async {
      await pumpCard(
        tester,
        const NotaryOption(
          id: 'enp-7',
          firstName: 'Rosa',
          lastName: 'Lim',
          city: 'Makati',
          province: 'Metro Manila',
          baseFeePhp: 500,
          kind: 'enp',
          avatarUrl: 'https://example.test/rosa.jpg',
        ),
      );
      final Image photo = tester.widget<Image>(
        find.byKey(const Key('directory-avatar-photo')),
      );
      expect(photo.fit, BoxFit.cover);
      // Decoded at the drawn size times the pixel ratio, never smaller.
      expect(photo.image, isA<ResizeImage>());
      final ResizeImage resized = photo.image as ResizeImage;
      expect(resized.imageProvider, isA<NetworkImage>());
      final double dpr = tester.view.devicePixelRatio;
      final Size tileSize = image(tester).size;
      expect(resized.width, (tileSize.width * dpr).ceil());
      expect(resized.allowUpscaling, isFalse);
      expect(
        photo.filterQuality.index,
        greaterThanOrEqualTo(FilterQuality.medium.index),
      );
      // Laid out at the tile size; with no decode cap the decoded image keeps its
      // own resolution, which is at least the tile times the device pixel ratio
      // whenever the source photo is.
      final Size drawn = tester.getSize(
        find.byKey(const Key('directory-avatar-photo')),
      );
      final Size tile = image(tester).size;
      expect(drawn.width, closeTo(tile.width, 0.01));
      expect(drawn.height, closeTo(tile.height, 0.01));
    });
    testWidgets('no photo and online: placeholder, badge and dot all shown', (
      WidgetTester tester,
    ) async {
      await pumpCard(
        tester,
        const NotaryOption(
          id: 'enp-8',
          firstName: 'Liza',
          lastName: 'Garcia',
          city: 'Makati',
          province: 'Metro Manila',
          baseFeePhp: 500,
          kind: 'enp',
          isOnline: true,
        ),
      );
      expect(find.byKey(const Key('home-enp-placeholder')), findsOneWidget);
      expect(find.byKey(const Key('directory-role-enp')), findsOneWidget);
      expect(find.byKey(const Key('directory-online-dot')), findsOneWidget);
    });

    testWidgets('the role badge overlaps the image bottom-left, ENP green', (
      WidgetTester tester,
    ) async {
      await pumpCard(tester, _maria);
      final Rect r = image(tester);
      final Rect badge = tester.getRect(
        find.byKey(const Key('directory-role-enp')),
      );
      expect(badge.center.dy, closeTo(r.bottom, 1.5));
      expect(badge.top, lessThan(r.bottom));
      expect(badge.bottom, greaterThan(r.bottom));
      expect(badge.left, greaterThanOrEqualTo(r.left));
      expect(badge.center.dx, lessThan(r.center.dx));
      final Container box = tester.widget<Container>(
        find.byKey(const Key('directory-role-enp')),
      );
      final BoxDecoration d = box.decoration! as BoxDecoration;
      expect(d.color, AppSemanticColors.successContainer);
      expect((d.border! as Border).top.color, AppPalette.white);
      expect(
        tester.widget<Text>(find.text('ENP')).style?.color,
        AppSemanticColors.success,
      );
    });

    testWidgets('a lawyer badge is orange', (WidgetTester tester) async {
      await pumpCard(tester, _ana);
      final Container box = tester.widget<Container>(
        find.byKey(const Key('directory-role-lawyer')),
      );
      final BoxDecoration d = box.decoration! as BoxDecoration;
      expect(d.color, AppSemanticColors.warningContainer);
      expect((d.border! as Border).top.color, AppPalette.white);
      expect(
        tester.widget<Text>(find.text('Lawyer')).style?.color,
        AppSemanticColors.warning,
      );
    });

    testWidgets('the online dot is top-right inside the image, only online', (
      WidgetTester tester,
    ) async {
      await pumpCard(tester, _maria);
      final Rect r = image(tester);
      final Rect dot = tester.getRect(
        find.byKey(const Key('directory-online-dot')),
      );
      expect(dot.top, greaterThan(r.top));
      expect(dot.right, lessThan(r.right));
      expect(dot.center.dx, greaterThan(r.center.dx));
      expect(dot.center.dy, lessThan(r.center.dy));
      await pumpCard(tester, _jose);
      expect(find.byKey(const Key('directory-online-dot')), findsNothing);
    });

    testWidgets('the name and a plain "Book now" line sit under the image', (
      WidgetTester tester,
    ) async {
      await pumpCard(tester, _maria);
      final Rect r = image(tester);
      final Rect name = tester.getRect(find.byKey(const Key('directory-name')));
      final Rect book = tester.getRect(
        find.byKey(const Key('directory-book-now')),
      );
      expect(name.top, greaterThan(r.bottom));
      expect(book.top, greaterThanOrEqualTo(name.bottom));
      expect(find.text('Book now ›'), findsOneWidget);
      expect(
        find.ancestor(
          of: find.byKey(const Key('directory-book-now')),
          matching: find.byType(ButtonStyleButton),
        ),
        findsNothing,
      );
      expect(
        tester
            .widget<Text>(find.byKey(const Key('directory-book-now')))
            .style
            ?.color,
        kClientHomeBrandBlue,
      );
    });

    testWidgets('the whole card is one button with a merged label', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpCard(tester, _maria);
      expect(
        tester.getSemantics(find.byType(HomeEnpCard)),
        matchesSemantics(
          label: 'Book Maria Santos, ENP, Online now',
          isButton: true,
          hasTapAction: true,
        ),
      );
      await pumpCard(tester, _ana);
      expect(
        tester.getSemantics(find.byType(HomeEnpCard)),
        matchesSemantics(
          label: 'Book Ana Cruz, Lawyer',
          isButton: true,
          hasTapAction: true,
        ),
      );
      handle.dispose();
    });

    testWidgets('tapping the image, name or Book now line books the ENP', (
      WidgetTester tester,
    ) async {
      int booked = 0;
      await pumpCard(tester, _maria, onBook: () => booked++);
      await tester.tap(find.byKey(const Key('home-enp-image')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('directory-name')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('directory-book-now')));
      await tester.pump();
      expect(booked, 3);
    });

    testWidgets('pressing the card scales it to about 0.97', (
      WidgetTester tester,
    ) async {
      await pumpCard(tester, _maria);
      final TestGesture g = await tester.startGesture(
        tester.getCenter(find.byType(HomeEnpCard)),
      );
      await tester.pump(const Duration(milliseconds: 150));
      expect(
        tester.widget<AnimatedScale>(find.byType(AnimatedScale)).scale,
        0.97,
      );
      await g.up();
      await tester.pumpAndSettle();
      expect(tester.widget<AnimatedScale>(find.byType(AnimatedScale)).scale, 1);
    });

    testWidgets('large text: no overflow and the name ellipsises', (
      WidgetTester tester,
    ) async {
      await pumpCard(
        tester,
        const NotaryOption(
          id: 'enp-9',
          firstName: 'Maria Christina',
          lastName: 'Santos Dela Cruz Villanueva',
          city: 'Makati',
          province: 'Metro Manila',
          baseFeePhp: 500,
          kind: 'enp',
          isOnline: true,
        ),
        textScale: 2,
      );
      expect(tester.takeException(), isNull);
      final Text name = tester.widget<Text>(
        find.byKey(const Key('directory-name')),
      );
      expect(name.maxLines, 1);
      expect(name.overflow, TextOverflow.ellipsis);
    });

    testWidgets('at 390dp about 2.5 cards are visible', (
      WidgetTester tester,
    ) async {
      tester.view.physicalSize = const Size(390, 1400);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        _app(
          Scaffold(
            body: HomeDashboard(
              summary: const HomeSummary(firstName: 'Maria', isVerified: true),
              enps: const AsyncValue<List<NotaryOption>>.data(<NotaryOption>[
                _maria,
                _jose,
                _ana,
              ]),
              onSeeAllDocuments: () {},
              onOpenDocument: (HomeDocument _) {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final Rect first = tester.getRect(
        find.byKey(const Key('home-enp-enp-1')),
      );
      final Rect third = tester.getRect(
        find.byKey(const Key('home-enp-law-1')),
      );
      final double visible =
          (390 - first.left + HomeEnpCard.gap) /
          (first.width + HomeEnpCard.gap);
      expect(visible, closeTo(2.5, 0.2));
      expect(third.left, lessThan(390));
      expect(third.right, greaterThan(390));
    });

    testWidgets('spacing: greeting to Our ENPs 16, title row to cards 8', (
      WidgetTester tester,
    ) async {
      tester.view.physicalSize = const Size(390, 1400);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        _app(
          Scaffold(
            body: HomeDashboard(
              summary: const HomeSummary(firstName: 'Maria', isVerified: true),
              enps: const AsyncValue<List<NotaryOption>>.data(<NotaryOption>[
                _maria,
              ]),
              onSeeAllDocuments: () {},
              onOpenDocument: (HomeDocument _) {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final Rect greeting = tester.getRect(
        find.byKey(const Key('home-greeting')),
      );
      final Rect header = tester.getRect(
        find.byKey(const Key('home-enps-header')),
      );
      final Rect card = tester.getRect(find.byKey(const Key('home-enp-enp-1')));
      expect(header.top - greeting.bottom, closeTo(16, 0.5));
      expect(card.top - header.bottom, closeTo(8, 0.5));
    });
  });

  group('Our ENPs peek', () {
    for (final double width in <double>[393, 360, 320]) {
      testWidgets('at ${width.toInt()}dp the next card peeks in', (
        WidgetTester tester,
      ) async {
        tester.view.physicalSize = Size(width, 1400);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        await tester.pumpWidget(
          _app(
            Scaffold(
              body: HomeDashboard(
                summary: const HomeSummary(
                  firstName: 'Maria',
                  isVerified: true,
                ),
                enps: const AsyncValue<List<NotaryOption>>.data(<NotaryOption>[
                  _maria,
                  _jose,
                  _ana,
                ]),
                onSeeAllDocuments: () {},
                onOpenDocument: (HomeDocument _) {},
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        final Rect first = tester.getRect(
          find.byKey(const Key('home-enp-enp-1')),
        );
        final Rect second = tester.getRect(
          find.byKey(const Key('home-enp-enp-2')),
        );
        // Carousel redesign: about 2.5 cards show, so the third card peeks in.
        final Rect third = tester.getRect(
          find.byKey(const Key('home-enp-law-1')),
        );
        expect(second.right, lessThan(width));
        expect(third.left, lessThan(width));
        expect(third.right, greaterThan(width));
        expect(second.left - first.right, HomeEnpCard.gap);
      });
    }
  });

  group('Vencent follow-up: filter sheet Search pill', () {
    testWidgets(
      'View all: the Search pill is flush with the right content edge',
      (WidgetTester tester) async {
        _phone(tester);
        await tester.pumpWidget(
          _app(DirectoryViewAllScreen(onBook: (_, _) {})),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('directory-filter-button')));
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

  group('Google account pictures are not the 96px thumbnail', () {
    test('=s96-c becomes the original, =s0', () {
      const String google =
          'https://lh3.googleusercontent.com/a/ACg8ocExample=s96-c';
      expect(
        NotaryOption.fullSizeGoogleAvatar(google),
        'https://lh3.googleusercontent.com/a/ACg8ocExample=s0',
      );
      expect(
        NotaryOption.fullSizeGoogleAvatar(
          'https://lh3.googleusercontent.com/a-/ACg8ocExample=s96',
        ),
        'https://lh3.googleusercontent.com/a-/ACg8ocExample=s0',
      );
    });

    test('other photo URLs are left alone', () {
      expect(
        NotaryOption.fullSizeGoogleAvatar('https://cdn.example.ph/a=s96-c.jpg'),
        'https://cdn.example.ph/a=s96-c.jpg',
      );
    });

    test('photoUri asks Google for the original', () {
      const NotaryOption p = NotaryOption(
        id: 'enp-9',
        firstName: 'Liza',
        lastName: 'Cruz',
        city: 'Makati',
        province: 'Metro Manila',
        baseFeePhp: 500,
        kind: 'enp',
        avatarUrl: 'https://lh3.googleusercontent.com/a/ACg8ocExample=s96-c',
      );
      expect(
        p.photoUri('https://api.example.ph'),
        'https://lh3.googleusercontent.com/a/ACg8ocExample=s0',
      );
    });
  });
}
