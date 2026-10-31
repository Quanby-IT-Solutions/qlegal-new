import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';

/// `WN-285` — what you have to be at, before what you have to do.
///
/// **An appointment is not a document, and this list sorted them as one.** Every row is
/// ordered by `updatedAt`, so a consultation booked for Thursday sat below a document
/// somebody touched an hour ago, and the one question a booking has to answer — *when* —
/// was the one the ordering ignored. A notarial session was worse off still: its row
/// carried no time at all, only a status and the date it last changed.
void main() {
  final DateTime now = DateTime.utc(2026, 9, 7, 9);

  late AnalyticsService analytics;

  setUp(() {
    analytics = AnalyticsService(
      sink: RecordingAnalyticsSink(),
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  DocumentSummary doc(
    String id,
    PlainStatus status, {
    String? title,
    DateTime? scheduledAt,
    DateTime? updatedAt,
    AppointmentPurpose purpose = AppointmentPurpose.notarization,
    String? enpName,
    int? durationMinutes,
  }) => DocumentSummary(
    id: id,
    title: title ?? 'Document $id',
    status: status,
    scheduledAt: scheduledAt,
    updatedAt: updatedAt,
    purpose: purpose,
    enpName: enpName,
    durationMinutes: durationMinutes,
  );

  group('WN285-T01 — the rows with a time on them come out first', () {
    test('soonest first, and a running session before all of them', () {
      final DocumentList list = DocumentList(
        documents: <DocumentSummary>[
          doc(
            'thursday',
            PlainStatus.consultationBooked,
            scheduledAt: now.add(const Duration(days: 2)),
          ),
          doc(
            'live',
            PlainStatus.sessionLive,
            scheduledAt: now.subtract(const Duration(minutes: 5)),
          ),
          doc(
            'tomorrow',
            PlainStatus.waitingForNotary,
            scheduledAt: now.add(const Duration(days: 1)),
          ),
        ],
      );

      expect(
        list.upcomingSessions(now).map((DocumentSummary d) => d.id).toList(),
        <String>['live', 'tomorrow', 'thursday'],
        reason:
            'a running session is not upcoming, it is happening — and the rest are '
            'ordered by when they start, not by when they changed',
      );
    });

    test('a time that has passed falls back into the ordinary list', () {
      final DocumentList list = DocumentList(
        documents: <DocumentSummary>[
          doc(
            'missed',
            PlainStatus.waitingForNotary,
            scheduledAt: now.subtract(const Duration(days: 1)),
          ),
        ],
      );

      expect(
        list.upcomingSessions(now),
        isEmpty,
        reason:
            'a session nobody started is no longer something to be at, and leaving it '
            'at the top for days teaches the user to ignore the section',
      );
      expect(list.inProgressWithoutSession(now), hasLength(1));
    });

    test('and a finished one never comes back', () {
      final DocumentList list = DocumentList(
        documents: <DocumentSummary>[
          doc(
            'done',
            PlainStatus.consultationComplete,
            scheduledAt: now.add(const Duration(days: 1)),
          ),
        ],
      );

      expect(list.upcomingSessions(now), isEmpty);
      expect(list.completed, hasLength(1));
    });

    test('a session whose time has passed counts as finished here only', () {
      final DocumentList list = DocumentList(
        documents: <DocumentSummary>[doc('past', PlainStatus.sessionEnded)],
      );

      expect(list.inProgress, isEmpty);
      expect(list.inProgressWithoutSession(now), isEmpty);
      expect(list.completed, hasLength(1));
      expect(
        PlainStatus.sessionEnded.isFinished,
        isFalse,
        reason: 'the request is still open on the server, and Home reads this',
      );
    });

    test('the two lists never draw the same row twice', () {
      final DocumentList list = DocumentList(
        documents: <DocumentSummary>[
          doc(
            'booked',
            PlainStatus.consultationBooked,
            scheduledAt: now.add(const Duration(days: 1)),
          ),
          doc('quote', PlainStatus.quoteReady),
        ],
      );

      expect(
        list.upcomingSessions(now).map((DocumentSummary d) => d.id),
        <String>['booked'],
      );
      expect(
        list.inProgressWithoutSession(now).map((DocumentSummary d) => d.id),
        <String>['quote'],
      );
    });
  });

  group('WN285-T02 — the screen leads with them, and says when', () {
    Widget wrap(List<DocumentSummary> documents) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: AnalyticsScope(
        service: analytics,
        child: Scaffold(
          body: DocumentListScreen(
            list: DocumentList(documents: documents),
            now: now,
            onOpen: (DocumentSummary _) {},
            onGetHelp: (DocumentSummary _) {},
          ),
        ),
      ),
    );

    testWidgets('Upcoming sits above In Progress', (WidgetTester tester) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[
          doc(
            '1',
            PlainStatus.quoteReady,
            title: 'Board resolution',
            updatedAt: now.subtract(const Duration(minutes: 30)),
          ),
          // Both notarisations, so the two rows share a tab (`WN-286`) and the
          // assertion is about the ordering rather than about which product is open.
          doc(
            '2',
            PlainStatus.waitingForNotary,
            title: 'Lease review',
            enpName: 'Atty. Reyes',
            scheduledAt: now.add(const Duration(days: 2)),
            updatedAt: now.subtract(const Duration(days: 3)),
          ),
        ]),
      );
      await tester.pump();

      expect(
        tester.getTopLeft(find.text('Upcoming')).dy,
        lessThan(tester.getTopLeft(find.text('In Progress')).dy),
      );
      expect(
        tester.getTopLeft(find.text('Lease review')).dy,
        lessThan(tester.getTopLeft(find.text('Board resolution')).dy),
        reason:
            'the booking was three days stale and the quote half an hour old, which is '
            'exactly the ordering that buried it',
      );
    });

    testWidgets('a running session is Happening now, not Upcoming', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[
          doc(
            'later',
            PlainStatus.waitingForNotary,
            title: 'Lease review',
            scheduledAt: now.add(const Duration(days: 2)),
          ),
          doc(
            'live',
            PlainStatus.sessionLive,
            title: 'Deed of Sale',
            scheduledAt: now.subtract(const Duration(minutes: 5)),
          ),
        ]),
      );
      await tester.pump();

      final double happening = tester.getTopLeft(find.text('Happening now')).dy;
      final double live = tester.getTopLeft(find.text('Deed of Sale')).dy;
      final double upcoming = tester.getTopLeft(find.text('Upcoming')).dy;
      final double later = tester.getTopLeft(find.text('Lease review')).dy;
      expect(happening, lessThan(live));
      expect(live, lessThan(upcoming));
      expect(upcoming, lessThan(later));
    });

    testWidgets('only running sessions: no Upcoming heading over them', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[
          doc(
            'live',
            PlainStatus.sessionLive,
            scheduledAt: now.subtract(const Duration(minutes: 5)),
          ),
        ]),
      );
      await tester.pump();

      expect(find.text('Happening now'), findsOneWidget);
      expect(find.text('Upcoming'), findsNothing);
    });

    testWidgets('a session whose time has passed is Finished, not In Progress', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[
          doc('past', PlainStatus.sessionEnded, title: 'Old session'),
        ]),
      );
      await tester.pump();

      expect(find.text('Finished'), findsOneWidget);
      expect(find.text('In Progress'), findsNothing);
      expect(find.text('Old session'), findsOneWidget);
    });

    testWidgets('a booked notarization says when, as a consultation does', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[
          doc(
            '1',
            PlainStatus.waitingForNotary,
            title: 'Deed of Sale',
            enpName: 'Atty. Cruz',
            scheduledAt: DateTime.utc(2026, 9, 9, 6),
          ),
        ]),
      );
      await tester.pump();

      // 06:00Z is 2:00 PM in Manila.
      expect(
        find.textContaining('Atty. Cruz · '),
        findsOneWidget,
        reason:
            'under a heading that says Upcoming, a row with no time on it is the one '
            'row that cannot do its job',
      );
    });

    testWidgets('a booked row carries one date, not two', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[
          doc(
            '1',
            PlainStatus.consultationBooked,
            title: 'Lease review',
            purpose: AppointmentPurpose.consultation,
            enpName: 'Atty. Reyes',
            durationMinutes: 30,
            scheduledAt: DateTime.utc(2026, 9, 9, 6),
            updatedAt: DateTime.utc(2026, 9, 4),
          ),
        ]),
      );
      await tester.pump();

      // The row said "Sep 9, 2:00 PM" under the title and "Sep 4" under the status: two
      // dates meaning different things, and the one to act on looked like the footnote.
      expect(find.textContaining('Sep 9, 2026'), findsOneWidget);
      expect(find.text('Sep 4, 2026'), findsNothing);
    });

    testWidgets('and no section appears when nothing is booked', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[doc('1', PlainStatus.quoteReady)]),
      );
      await tester.pump();

      expect(find.text('Upcoming'), findsNothing);
    });
  });
}
