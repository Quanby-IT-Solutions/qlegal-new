import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';

/// UI pass 2026-10-14, finding 10: today's joinable session sat under six old ones.
void main() {
  test('a joinable session is drawn before stale ones, which fall below', () {
    final DateTime now = DateTime.utc(2026, 10, 14, 6);
    final List<DocumentSummary> rows = <DocumentSummary>[
      for (int i = 0; i < 6; i++)
        DocumentSummary(
          id: 'old-$i',
          title: 'Old $i',
          status: PlainStatus.sessionLive,
          scheduledAt: DateTime.utc(2026, 10, 8 + (i % 2), 2),
          durationMinutes: 30,
        ),
      DocumentSummary(
        id: 'today',
        title: 'Today',
        status: PlainStatus.sessionLive,
        scheduledAt: DateTime.utc(2026, 10, 14, 5),
        durationMinutes: 30,
      ),
    ];
    final DocumentList list = DocumentList(documents: rows).settledAt(now);
    final List<String> drawn = <String>[
      for (final DocumentSummary d in list.upcomingSessions(now)) d.id,
      for (final DocumentSummary d in list.inProgressWithoutSession(now)) d.id,
      for (final DocumentSummary d in list.completed) d.id,
    ];
    expect(drawn.first, 'today');
    expect(drawn.length, 7);
    expect(
      list.upcomingSessions(now).map((DocumentSummary d) => d.id),
      <String>['today'],
    );
  });
}
