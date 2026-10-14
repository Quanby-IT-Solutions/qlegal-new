import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/home/domain/recent_home_documents.dart';

/// UI pass 2026-10-14, finding 2: six Oct 8/9 sessions still offered "Join now".
/// The phone stops offering it 2 hours after the booked end.
void main() {
  final DateTime start = DateTime.utc(2026, 10, 9, 2);
  DocumentSummary live({int? minutes = 30, DateTime? at}) => DocumentSummary(
    id: 'a-1',
    title: 'Affidavit',
    status: PlainStatus.sessionLive,
    scheduledAt: at ?? start,
    durationMinutes: minutes,
  );

  test('UIP2-T01 — joinable until scheduledAt + duration + 2 h, inclusive', () {
    final DocumentSummary row = live(); // ends 02:30, closes 04:30
    final DateTime close = DateTime.utc(2026, 10, 9, 4, 30);
    expect(row.joinDeadline, close);
    expect(row.isJoinableAt(start.subtract(const Duration(hours: 1))), isTrue);
    expect(row.isJoinableAt(close), isTrue);
    expect(row.isJoinableAt(close.add(const Duration(seconds: 1))), isFalse);
    expect(row.settledAt(close).status, PlainStatus.sessionLive);
    expect(
      row.settledAt(close.add(const Duration(minutes: 1))).status,
      PlainStatus.sessionEnded,
    );
  });

  test(
    'UIP2-T02 — unknown length uses 60 min; no booked time is never late',
    () {
      final DateTime close = DateTime.utc(2026, 10, 9, 5); // 02:00 + 60 + 120
      expect(live(minutes: null).joinDeadline, close);
      expect(live(minutes: 0).joinDeadline, close);
      const DocumentSummary untimed = DocumentSummary(
        id: 'a-2',
        title: 'x',
        status: PlainStatus.sessionLive,
      );
      expect(untimed.isJoinableAt(DateTime.utc(2030)), isTrue);
    },
  );

  test(
    'UIP2-T03 — only a live row is settled; other statuses are untouched',
    () {
      const DocumentSummary booked = DocumentSummary(
        id: 'a-3',
        title: 'x',
        status: PlainStatus.waitingForNotary,
      );
      expect(identical(booked.settledAt(DateTime.utc(2030)), booked), isTrue);
    },
  );

  test('UIP2-T04 — Home ranks and labels a stale live row as past', () {
    final List<dynamic> rows = recentHomeDocuments(<DocumentSummary>[
      live(),
    ], now: DateTime.utc(2026, 10, 14));
    expect(rows.single.plainStatus, PlainStatus.sessionEnded);
  });

  testWidgets('UIP2-T05 — a past session row says so and never "Join now"', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final List<DocumentSummary> opened = <DocumentSummary>[];
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: DocumentListScreen(
            list: DocumentList(
              documents: <DocumentSummary>[live()],
              isStale: false,
            ),
            now: DateTime.utc(2026, 10, 14),
            onOpen: opened.add,
            onGetHelp: (_) {},
          ),
        ),
      ),
    );
    await tester.pump();
    expect(find.text(l10n.docStatusSessionEnded), findsWidgets);
    expect(find.text(l10n.docStatusSessionLive), findsNothing);
    expect(find.text(l10n.docStatusSessionLiveDetail), findsNothing);
    await tester.tap(find.text('Affidavit'));
    expect(opened.single.status, PlainStatus.sessionEnded);
  });
}
