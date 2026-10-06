import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/domain/recent_home_documents.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';

/// `WN-285` — Home leads with what the user has to be at.
///
/// **Three rows is all Home has**, and ranking them by `updatedAt` spent them on whatever
/// the server touched last: a consultation booked for Thursday fell off the bottom of the
/// first screen of the app because nothing about it had changed since it was booked — and
/// the row said "Consultation booked" without ever saying when.
void main() {
  final DateTime now = DateTime.utc(2026, 9, 7, 9);

  DocumentSummary doc(
    String id,
    PlainStatus status, {
    DateTime? scheduledAt,
    DateTime? updatedAt,
    AppointmentPurpose purpose = AppointmentPurpose.notarization,
  }) => DocumentSummary(
    id: id,
    title: 'Document $id',
    status: status,
    scheduledAt: scheduledAt,
    updatedAt: updatedAt,
    purpose: purpose,
  );

  test('the booked session outranks what changed this morning', () {
    final List<HomeDocument> rows = recentHomeDocuments(<DocumentSummary>[
      doc(
        'touched',
        PlainStatus.quoteReady,
        updatedAt: now.subtract(const Duration(minutes: 20)),
      ),
      doc(
        'thursday',
        PlainStatus.consultationBooked,
        purpose: AppointmentPurpose.consultation,
        scheduledAt: now.add(const Duration(days: 2)),
        updatedAt: now.subtract(const Duration(days: 4)),
      ),
      doc(
        'tomorrow',
        PlainStatus.waitingForNotary,
        scheduledAt: now.add(const Duration(days: 1)),
        updatedAt: now.subtract(const Duration(days: 9)),
      ),
    ], now: now);

    expect(
      rows.map((HomeDocument d) => d.id).toList(),
      <String>['tomorrow', 'thursday', 'touched'],
      reason: 'soonest first, then whatever moved most recently',
    );
  });

  test('and the row says when, instead of the waiting sentence', () async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final HomeDocument booked = recentHomeDocuments(<DocumentSummary>[
      doc(
        '1',
        PlainStatus.consultationBooked,
        purpose: AppointmentPurpose.consultation,
        scheduledAt: DateTime.utc(2026, 9, 9, 6),
        updatedAt: now,
      ),
    ], now: now).single;

    // 06:00Z is the afternoon in Manila. The time itself is `PhFormats`' business —
    // and it separates the clock from AM/PM with a narrow no-break space, which is
    // exactly the kind of thing a literal assertion here would pin for no reason.
    expect(booked.detailOf(l10n), contains('Sep 9, 2026'));
  });

  test('a time that has passed goes back to the sentence', () async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final HomeDocument missed = recentHomeDocuments(<DocumentSummary>[
      doc(
        '1',
        PlainStatus.waitingForNotary,
        scheduledAt: now.subtract(const Duration(days: 1)),
        updatedAt: now,
      ),
    ], now: now).single;

    expect(missed.scheduledAt, isNull);
    expect(missed.detailOf(l10n), isNot(contains('2026')));
  });

  test('nothing booked leaves the old order alone', () {
    final List<HomeDocument> rows = recentHomeDocuments(<DocumentSummary>[
      doc(
        'old',
        PlainStatus.quoteReady,
        updatedAt: now.subtract(const Duration(days: 3)),
      ),
      doc(
        'new',
        PlainStatus.quoteReady,
        updatedAt: now.subtract(const Duration(hours: 1)),
      ),
    ], now: now);

    expect(rows.map((HomeDocument d) => d.id).toList(), <String>['new', 'old']);
  });
}
