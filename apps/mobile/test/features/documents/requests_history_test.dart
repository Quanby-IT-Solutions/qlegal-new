import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/features/delivery/presentation/screens/certified_copy_route.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/client_requests_screen.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';
import 'package:mobile/features/documents/presentation/screens/requests_history_screen.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';

/// Requests History: finished requests (Completed, Ended, Cancelled) leave the
/// Requests tabs for a History page opened from the search row.
final DateTime _now = DateTime.utc(2026, 12, 16, 2);

DocumentSummary _doc(
  String id,
  String title,
  PlainStatus status, {
  bool consultation = false,
  int day = 10,
}) => DocumentSummary(
  id: id,
  title: title,
  status: status,
  kind: DocumentRowKind.appointment,
  purpose: consultation
      ? AppointmentPurpose.consultation
      : AppointmentPurpose.notarization,
  scheduledAt: DateTime.utc(2026, 12, day, 2),
);

final List<DocumentSummary> _rows = <DocumentSummary>[
  _doc('a1', 'Affidavit of Loss', PlainStatus.waitingForNotary),
  _doc('a2', 'Deed of Sale', PlainStatus.quoteReady),
  _doc('h1', 'Lease Agreement', PlainStatus.notarized, day: 5),
  _doc('h2', 'Special Power of Attorney', PlainStatus.cancelled, day: 8),
  _doc('h3', 'Secretary Certificate', PlainStatus.expired, day: 3),
  _doc('h4', 'Loan Agreement', PlainStatus.sessionEndedUnnotarized, day: 6),
  _doc(
    'c1',
    'Labor consultation',
    PlainStatus.consultationBooked,
    consultation: true,
  ),
  _doc(
    'c2',
    'Tax consultation',
    PlainStatus.consultationComplete,
    consultation: true,
    day: 9,
  ),
  _doc(
    'c3',
    'Family consultation',
    PlainStatus.cancelled,
    consultation: true,
    day: 2,
  ),
];

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(393, 873);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
}

MaterialApp _app(Widget home) => MaterialApp(
  theme: AppTheme.light(),
  locale: AppLocale.english,
  localizationsDelegates: AppL10n.localizationsDelegates,
  supportedLocales: AppLocale.supported,
  home: Scaffold(body: home),
);

Future<List<String>> _pumpRequests(
  WidgetTester tester, {
  List<DocumentSummary>? rows,
}) async {
  _phone(tester);
  final List<String> opened = <String>[];
  await tester.pumpWidget(
    ProviderScope(
      child: _app(
        ClientRequestsScreen(
          list: DocumentList(documents: rows ?? _rows),
          now: _now,
          onScanQr: () async {},
          onOpenNotifications: () async {},
          onOpen: (DocumentSummary d) async => opened.add(d.id),
          onGetHelp: (DocumentSummary _) {},
          onOpenHistory: () => opened.add('history'),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return opened;
}

Future<List<String>> _pumpHistory(
  WidgetTester tester, {
  List<DocumentSummary>? rows,
  VoidCallback? onBack,
}) async {
  _phone(tester);
  final List<String> opened = <String>[];
  await tester.pumpWidget(
    ProviderScope(
      child: _app(
        RequestsHistoryScreen(
          // A fresh state per pump, so a search from an earlier pump is gone.
          key: UniqueKey(),
          list: DocumentList(documents: rows ?? _rows),
          now: _now,
          onBack: onBack ?? () {},
          onOpen: (DocumentSummary d) async => opened.add(d.id),
          onGetHelp: (DocumentSummary _) {},
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return opened;
}

Finder _req(String id) => find.byKey(Key('requests-card-$id'));
Finder _hist(String id) => find.byKey(Key('requests-history-card-$id'));

Future<void> _chip(WidgetTester tester, String name) async {
  final Finder chip = find.byKey(Key('requests-history-chip-$name'));
  await tester.ensureVisible(chip);
  await tester.pumpAndSettle();
  await tester.tap(chip);
  await tester.pumpAndSettle();
}

Set<String> _shownHistory() => <String>{
  for (final DocumentSummary d in _rows)
    if (_hist(d.id).evaluate().isNotEmpty) d.id,
};

void main() {
  group('Requests page: History button and active-only tabs', () {
    testWidgets('the History button is round, labelled and opens History', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      final List<String> opened = await _pumpRequests(tester);
      final Finder button = find.byKey(const Key('requests-history-button'));
      expect(button, findsOneWidget);
      expect(find.byTooltip('History'), findsOneWidget);
      expect(
        tester.getSemantics(
          find.descendant(of: button, matching: find.byType(IconButton)),
        ),
        matchesSemantics(
          tooltip: 'History',
          isButton: true,
          hasTapAction: true,
          isEnabled: true,
          hasEnabledState: true,
          isFocusable: true,
          hasFocusAction: true,
        ),
      );
      final Size size = tester.getSize(button);
      expect(size.width, greaterThanOrEqualTo(48));
      expect(size.height, greaterThanOrEqualTo(48));
      expect(
        find.descendant(of: button, matching: find.byIcon(Icons.history)),
        findsOneWidget,
      );
      // Search, then filter, then History, all in one row.
      final Rect search = tester.getRect(
        find.byKey(const Key('requests-search')),
      );
      final Rect filter = tester.getRect(
        find.byKey(const Key('requests-filter-button')),
      );
      final Rect history = tester.getRect(button);
      expect(search.right, lessThan(filter.left));
      expect(filter.right, lessThan(history.left));
      expect(history.center.dy, closeTo(search.center.dy, 1));
      // The top bar stays "Requests".
      expect(find.text('Requests'), findsOneWidget);

      await tester.tap(button);
      await tester.pumpAndSettle();
      expect(opened, <String>['history']);
      semantics.dispose();
    });

    testWidgets('the tabs show active requests only', (
      WidgetTester tester,
    ) async {
      await _pumpRequests(tester);
      expect(_req('a1'), findsOneWidget);
      expect(_req('a2'), findsOneWidget);
      for (final String id in <String>['h1', 'h2', 'h3', 'h4']) {
        expect(_req(id), findsNothing, reason: id);
      }
      await tester.tap(find.byKey(const Key('requests-tab-consultation')));
      await tester.pumpAndSettle();
      expect(_req('c1'), findsOneWidget);
      expect(_req('c2'), findsNothing);
      expect(_req('c3'), findsNothing);
    });

    testWidgets('a tab holding only finished requests is empty', (
      WidgetTester tester,
    ) async {
      await _pumpRequests(
        tester,
        rows: <DocumentSummary>[
          _doc('h1', 'Lease Agreement', PlainStatus.notarized),
        ],
      );
      expect(find.byKey(const Key('requests-empty')), findsOneWidget);
      expect(_req('h1'), findsNothing);
    });
  });

  group('History page', () {
    testWidgets('back button, centred title, search and chips', (
      WidgetTester tester,
    ) async {
      int backs = 0;
      await _pumpHistory(tester, onBack: () => backs++);
      final Text title = tester.widget<Text>(
        find.byKey(const Key('requests-history-title')),
      );
      expect(title.data, 'History');
      expect(
        tester.getCenter(find.byKey(const Key('requests-history-title'))).dx,
        closeTo(393 / 2, 1),
      );
      final Rect back = tester.getRect(
        find.byKey(const Key('requests-history-back')),
      );
      expect(back.left, lessThan(40));
      expect(back.width, greaterThanOrEqualTo(48));
      expect(find.text('Search history'), findsOneWidget);
      for (final String chip in <String>[
        'all',
        'completed',
        'ended',
        'cancelled',
      ]) {
        expect(find.byKey(Key('requests-history-chip-$chip')), findsOneWidget);
      }
      await tester.tap(find.byKey(const Key('requests-history-back')));
      expect(backs, 1);
    });

    testWidgets('All lists every finished request of both types', (
      WidgetTester tester,
    ) async {
      await _pumpHistory(tester);
      expect(_shownHistory(), <String>{'h1', 'h2', 'h3', 'h4', 'c2', 'c3'});
      // Newest first by the date shown.
      final List<double> tops = <double>[
        for (final String id in <String>['c2', 'h2', 'h4', 'h1', 'h3', 'c3'])
          tester.getTopLeft(_hist(id)).dy,
      ];
      for (int i = 1; i < tops.length; i++) {
        expect(tops[i], greaterThan(tops[i - 1]));
      }
    });

    testWidgets('the chips filter by Completed, Ended and Cancelled', (
      WidgetTester tester,
    ) async {
      await _pumpHistory(tester);
      await _chip(tester, 'completed');
      expect(_shownHistory(), <String>{'h1', 'c2'});
      await _chip(tester, 'ended');
      expect(_shownHistory(), <String>{'h3', 'h4'});
      await _chip(tester, 'cancelled');
      expect(_shownHistory(), <String>{'h2', 'c3'});
      await _chip(tester, 'all');
      expect(_shownHistory(), <String>{'h1', 'h2', 'h3', 'h4', 'c2', 'c3'});
    });

    testWidgets('a card: type subtitle and the History status pill', (
      WidgetTester tester,
    ) async {
      await _pumpHistory(tester);
      Finder inCard(String id, String text) =>
          find.descendant(of: _hist(id), matching: find.text(text));
      expect(inCard('h1', 'Notarization'), findsOneWidget);
      expect(inCard('c2', 'Consultation'), findsOneWidget);
      expect(inCard('h1', 'Completed'), findsOneWidget);
      expect(inCard('h3', 'Ended'), findsOneWidget);
      expect(inCard('c3', 'Cancelled'), findsOneWidget);
      expect(
        find.descendant(
          of: _hist('h1'),
          matching: find.byIcon(Icons.check_circle_outline),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: _hist('c3'),
          matching: find.byIcon(Icons.cancel_outlined),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: _hist('c2'),
          matching: find.byIcon(Icons.headset_mic_outlined),
        ),
        findsOneWidget,
      );
    });

    testWidgets('search narrows History, within the chosen chip', (
      WidgetTester tester,
    ) async {
      await _pumpHistory(tester);
      final Finder search = find.byKey(const Key('requests-history-search'));
      await tester.enterText(search, 'consultation');
      await tester.pumpAndSettle();
      expect(_shownHistory(), <String>{'c2', 'c3'});
      await _chip(tester, 'cancelled');
      expect(_shownHistory(), <String>{'c3'});
    });

    testWidgets('a clean empty state when nothing matches', (
      WidgetTester tester,
    ) async {
      await _pumpHistory(tester);
      await tester.enterText(
        find.byKey(const Key('requests-history-search')),
        'zzz',
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('requests-history-empty')), findsOneWidget);

      await _pumpHistory(
        tester,
        rows: <DocumentSummary>[
          _doc('a1', 'Affidavit of Loss', PlainStatus.waitingForNotary),
        ],
      );
      expect(find.byKey(const Key('requests-history-empty')), findsOneWidget);
      expect(find.text('No finished requests yet.'), findsOneWidget);
    });

    testWidgets('tapping a card opens the request', (
      WidgetTester tester,
    ) async {
      final List<String> opened = await _pumpHistory(tester);
      await tester.tap(_hist('h2'));
      await tester.pumpAndSettle();
      expect(opened, <String>['h2']);
    });
  });

  group('Requests route', () {
    testWidgets(
      'History opens from the button, and a finished card opens the same '
      'preview the list opened before',
      (WidgetTester tester) async {
        _phone(tester);
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              documentListControllerProvider.overrideWith(() => _FixedRows()),
              ienSigningReaderProvider.overrideWithValue(_Reader()),
              signedDocumentsProvider.overrideWith(_NoSignedRows.new),
            ],
            child: _app(DocumentListRoute(onGetHelp: () {})),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('client-requests')), findsOneWidget);
        expect(_req('h1'), findsNothing);

        await tester.tap(find.byKey(const Key('requests-history-button')));
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('requests-history')), findsOneWidget);
        expect(_hist('h1'), findsOneWidget);

        await tester.tap(_hist('h1'));
        await tester.pumpAndSettle();
        expect(find.byType(DocumentPreviewScreen), findsOneWidget);

        // Back returns to History, then to Requests.
        Navigator.of(tester.element(find.byType(DocumentPreviewScreen))).pop();
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('requests-history')), findsOneWidget);
        await tester.tap(find.byKey(const Key('requests-history-back')));
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('requests-history')), findsNothing);
        expect(find.byKey(const Key('client-requests')), findsOneWidget);
      },
    );
  });
}

class _FixedRows extends DocumentListController {
  @override
  Future<DocumentList> build() async =>
      DocumentList(documents: _rows, isStale: false);
}

class _Reader implements IenSigningReader {
  @override
  Future<AppointmentSigning> read(String appointmentId) async =>
      const AppointmentSigning(
        isActive: false,
        notarisationType: 'ien',
        sessionMode: 'remote',
        documents: <SigningDocument>[],
      );

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _NoSignedRows extends SignedDocuments {
  @override
  Future<List<SignedDocumentRecord>> build() async =>
      const <SignedDocumentRecord>[];
}
