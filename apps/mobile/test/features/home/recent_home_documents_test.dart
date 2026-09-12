import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/domain/recent_home_documents.dart';

/// Home's recent list — the one that was never joined to a source.
///
/// `HomeRoute` built its `HomeSummary` with a greeting and a verification flag and never
/// set `documents`, so the field fell through to its empty default on every launch and a
/// user with notarised documents was told "Nothing here yet".
void main() {
  DocumentSummary doc(
    String id, {
    required PlainStatus status,
    DateTime? updatedAt,
    String title = 'Deed of Sale',
  }) => DocumentSummary(
    id: id,
    title: title,
    status: status,
    updatedAt: updatedAt,
  );

  test('a notarised document is reported completed, with its date', () {
    final DateTime finished = DateTime(2026, 8, 20);
    final List<HomeDocument> rows = recentHomeDocuments(<DocumentSummary>[
      doc('a', status: PlainStatus.notarized, updatedAt: finished),
    ]);

    expect(rows.single.status, HomeDocumentStatus.completed);
    expect(rows.single.completedOn, finished);
  });

  test('an unfinished document carries no completion date', () {
    // Annex A-2 prints the date under "Completed". A date under "In progress" would be
    // announcing a finish that has not happened.
    final List<HomeDocument> rows = recentHomeDocuments(<DocumentSummary>[
      doc(
        'a',
        status: PlainStatus.sessionLive,
        updatedAt: DateTime(2026, 8, 20),
      ),
    ]);

    expect(rows.single.status, HomeDocumentStatus.inProgress);
    expect(rows.single.completedOn, isNull);
  });

  test('newest first', () {
    final List<HomeDocument> rows = recentHomeDocuments(<DocumentSummary>[
      doc(
        'old',
        status: PlainStatus.notarized,
        updatedAt: DateTime(2026, 1, 1),
      ),
      doc(
        'new',
        status: PlainStatus.notarized,
        updatedAt: DateTime(2026, 9, 1),
      ),
      doc(
        'mid',
        status: PlainStatus.notarized,
        updatedAt: DateTime(2026, 5, 1),
      ),
    ]);

    expect(rows.map((HomeDocument d) => d.id), <String>['new', 'mid', 'old']);
  });

  test('a document with no date sorts last, not first', () {
    // `updatedAt` is null for a document uploaded but never submitted. Sorting nulls to
    // the top would put the least-progressed document above this morning's notarisation.
    final List<HomeDocument> rows = recentHomeDocuments(<DocumentSummary>[
      doc('undated', status: PlainStatus.beingChecked),
      doc(
        'dated',
        status: PlainStatus.notarized,
        updatedAt: DateTime(2026, 5, 1),
      ),
    ]);

    expect(rows.map((HomeDocument d) => d.id), <String>['dated', 'undated']);
  });

  test('shows only the most recent few, leaving the rest to See all', () {
    final List<DocumentSummary> many = <DocumentSummary>[
      for (int i = 0; i < 10; i++)
        doc(
          '$i',
          status: PlainStatus.notarized,
          updatedAt: DateTime(2026, 1, i + 1),
        ),
    ];

    expect(recentHomeDocuments(many), hasLength(homeRecentDocumentLimit));
  });

  test('a cancelled or expired document is not called "Completed"', () {
    // `isFinished` covers notarized, expired and cancelled. Mapping it onto `completed`
    // would print "Completed" in the success tone over a cancelled notarisation; calling
    // it "In progress" is the same lie facing the other way. Home has two labels and
    // cannot name this outcome, so it leaves it to "See all".
    for (final PlainStatus terminal in <PlainStatus>[
      PlainStatus.cancelled,
      PlainStatus.expired,
    ]) {
      final List<HomeDocument> rows = recentHomeDocuments(<DocumentSummary>[
        doc('x', status: terminal, updatedAt: DateTime(2026, 8, 20)),
      ]);
      expect(rows, isEmpty, reason: terminal.name);
    }
  });

  test('no documents produces no rows, and does not throw', () {
    expect(recentHomeDocuments(const <DocumentSummary>[]), isEmpty);
  });
}
