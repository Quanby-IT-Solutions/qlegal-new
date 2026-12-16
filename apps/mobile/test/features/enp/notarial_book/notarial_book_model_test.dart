import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_model.dart';

/// ENP phase 3: the notarial book's rules, ported from the web registry
/// (`features/registry/lib/*`).
Map<String, dynamic> act(
  String id, {
  String actNumber = 'ACT-2026-001',
  String executedAt = '2026-12-16T02:00:00.000Z',
  String completion = 'completed',
  String scStatus = 'pending_upload',
  String? scExternalRef,
  String? pageNo = '3',
  String? bookNo = '12',
  String title = 'Deed of Absolute Sale',
  String actType = 'acknowledgment',
  List<Map<String, dynamic>> parties = const <Map<String, dynamic>>[],
  int? feePhp = 500,
}) => <String, dynamic>{
  'id': id,
  'actNumber': actNumber,
  'entryNumber': null,
  'completionStatus': completion,
  'title': title,
  'actType': actType,
  'executedAt': executedAt,
  'scStatus': scStatus,
  'scExternalRef': scExternalRef,
  'pageNo': pageNo,
  'bookNo': bookNo,
  'feePhp': feePhp,
  'parties': parties,
  'storageStatus': 'active',
  'storageDaysRemaining': 60,
};

void main() {
  group('monthly book (Manila time)', () {
    test('an act after 16:00 UTC belongs to the next Manila day and month', () {
      // 2026-11-30 17:00 UTC is 2026-12-01 01:00 in Manila.
      final EnbAct a = EnbAct.fromJson(
        act('a', executedAt: '2026-11-30T17:00:00.000Z'),
      );
      expect(a.bookKey, '2026-12');
      expect(a.dayKey, '2026-12-01');
    });

    test('shiftBookKey crosses year boundaries both ways', () {
      expect(shiftBookKey('2026-12', 1), '2027-01');
      expect(shiftBookKey('2027-01', -1), '2026-12');
      expect(shiftBookKey('2026-03', -14), '2025-01');
    });

    test('labels and the submission deadline', () {
      expect(bookMonthLabel('2026-12'), 'December 2026');
      expect(formatDeadline(submissionDeadline('2026-12')), '10 Jan 2027');
      expect(daysToDeadline('2026-12', DateTime.utc(2026, 12, 16, 4)), 25);
      expect(
        daysToDeadline('2026-11', DateTime.utc(2026, 12, 16, 4)),
        lessThan(0),
        reason: 'November was due 10 Dec',
      );
    });
  });

  group('entry numbers', () {
    test('doc no is the tail of the act number', () {
      expect(parseDocNo('ACT-2026-042'), '42');
      expect(parseDocNo('1-001-04-2026'), '2026');
    });

    test('formats doc-page-month-year, or keeps one already in that shape', () {
      expect(
        formatEntryNumber(
          actNumber: 'ACT-2026-042',
          pageNo: '3',
          executedAt: '2026-12-16T02:00:00.000Z',
        ),
        '42-003-12-2026',
      );
      expect(
        formatEntryNumber(
          actNumber: '1-001-04-2026',
          pageNo: '9',
          executedAt: '2026-12-16T02:00:00.000Z',
        ),
        '1-001-04-2026',
      );
    });
  });

  group('sync status', () {
    EnbSync of(String status, {String? ref}) =>
        EnbAct.fromJson(act('x', scStatus: status, scExternalRef: ref)).sync;

    test('maps the SC statuses the way the web does', () {
      expect(of('synced'), EnbSync.synced);
      expect(of('approved'), EnbSync.synced);
      expect(of('sync_failed'), EnbSync.failed);
      expect(of('rejected'), EnbSync.failed);
      expect(of('draft'), EnbSync.notStarted);
      expect(of('pending_upload'), EnbSync.pending);
      expect(of('uploaded'), EnbSync.pending);
    });

    test('a live NRID is synced whatever the status says', () {
      expect(of('pending_upload', ref: 'NRID-123|NRN-9'), EnbSync.synced);
      expect(of('pending_upload', ref: 'NRID-STUB-1'), EnbSync.pending);
      expect(of('pending_upload', ref: 'mock_sc_1'), EnbSync.pending);
    });

    test('nrid and nrn split on the pipe', () {
      final EnbAct a = EnbAct.fromJson(act('x', scExternalRef: 'NRID-1|NRN-2'));
      expect(a.scRefs.nrid, 'NRID-1');
      expect(a.scRefs.nrn, 'NRN-2');
    });

    test('expired storage or a missing notarized file blocks sync', () {
      final EnbAct noPdf = EnbAct.fromJson(act('x'));
      expect(noPdf.canSync, isFalse);
      expect(noPdf.syncBlockedKey, 'needsPdf');
      final Map<String, dynamic> json = act('y');
      json['documentFileObjectId'] = 'file-1';
      expect(EnbAct.fromJson(json).canSync, isTrue);
      json['storageStatus'] = 'expired';
      expect(EnbAct.fromJson(json).canSync, isFalse);
      // An incomplete act never has a PDF and still syncs.
      final Map<String, dynamic> inc = act('z', completion: 'incomplete');
      expect(EnbAct.fromJson(inc).canSync, isTrue);
    });
  });

  group('browse', () {
    final List<EnbAct> acts = <EnbAct>[
      EnbAct.fromJson(
        act(
          'a',
          actNumber: 'ACT-2026-001',
          pageNo: '1',
          executedAt: '2026-12-10T02:00:00.000Z',
          title: 'Lease Contract',
          parties: <Map<String, dynamic>>[
            <String, dynamic>{'name': 'Ana Reyes', 'role': 'Principal'},
          ],
        ),
      ),
      EnbAct.fromJson(
        act(
          'b',
          actNumber: 'ACT-2026-002',
          pageNo: '2',
          executedAt: '2026-12-16T02:00:00.000Z',
          title: 'Affidavit of Loss',
          actType: 'jurat',
        ),
      ),
      EnbAct.fromJson(
        act(
          'c',
          actNumber: 'ACT-2026-003',
          pageNo: '2',
          executedAt: '2026-11-20T02:00:00.000Z',
          title: 'Old November Deed',
        ),
      ),
    ];

    test('one monthly book, latest page first', () {
      final List<EnbAct> out = visibleActs(
        acts,
        bookKey: '2026-12',
        query: '',
        filter: const EnbFilter(),
      );
      expect(out.map((EnbAct a) => a.id), <String>['b', 'a']);
    });

    test('all books, newest day first', () {
      final List<EnbAct> out = visibleActs(
        acts,
        bookKey: null,
        query: '',
        filter: const EnbFilter(sort: EnbSort.newest),
      );
      expect(out.map((EnbAct a) => a.id), <String>['b', 'a', 'c']);
    });

    test('act type filter and search by title, principal and doc no', () {
      expect(
        visibleActs(
          acts,
          bookKey: null,
          query: '',
          filter: const EnbFilter(actType: 'jurat'),
        ).map((EnbAct a) => a.id),
        <String>['b'],
      );
      expect(
        visibleActs(
          acts,
          bookKey: null,
          query: 'ana reyes',
          filter: const EnbFilter(),
        ).map((EnbAct a) => a.id),
        <String>['a'],
      );
      expect(
        visibleActs(
          acts,
          bookKey: null,
          query: 'november',
          filter: const EnbFilter(),
        ).map((EnbAct a) => a.id),
        <String>['c'],
      );
    });

    test('groups sorted rows by Manila day', () {
      final List<EnbAct> sorted = visibleActs(
        acts,
        bookKey: '2026-12',
        query: '',
        filter: const EnbFilter(sort: EnbSort.newest),
      );
      final groups = groupByDay(sorted);
      expect(groups.map((g) => g.day), <String>['2026-12-16', '2026-12-10']);
      expect(dayHeading('2026-12-16'), '16 DEC');
    });

    test('counts for the KPI card', () {
      final EnbCounts c = EnbCounts.of(<EnbAct>[
        EnbAct.fromJson(act('1')),
        EnbAct.fromJson(act('2', scExternalRef: 'NRID-1')),
        EnbAct.fromJson(act('3', completion: 'incomplete')),
        EnbAct.fromJson(act('4', completion: 'void')),
      ]);
      expect(c.total, 4);
      expect(c.pendingSync, 3);
      expect(c.incomplete, 1);
      expect(c.voided, 1);
    });
  });

  group('identity evidence', () {
    test('matches by exact name and never borrows another party\'s ID', () {
      final EnbAct a = EnbAct.fromJson(<String, dynamic>{
        ...act(
          'x',
          parties: <Map<String, dynamic>>[
            <String, dynamic>{'name': 'Ana Reyes', 'role': 'Principal'},
            <String, dynamic>{'name': 'Ben Cruz', 'role': 'Principal'},
          ],
        ),
        'partyIdentityEvidence': <Map<String, dynamic>>[
          <String, dynamic>{
            'name': 'Ana Reyes',
            'role': 'principal',
            'governmentIdType': 'Passport',
            'governmentIdNumber': 'P123',
          },
        ],
      });
      expect(partyIdLines(a, 'principal'), <String>[
        'Ana Reyes: Passport, No. P123',
        'Ben Cruz: $enbIdTypeMissing',
      ]);
    });
  });

  group('fees and csv', () {
    test('fee labels', () {
      expect(formatFee(1500, null), '₱1,500');
      expect(formatFee(0, null), 'PHP 0.00');
      expect(formatFee(0, 30), 'PHP 0.00 + PHP 30.00 EDST');
      expect(formatFee(null, null), '—');
    });

    test('csv has the SC columns and quotes every cell', () {
      final EnbAct a = EnbAct.fromJson(
        act(
          'x',
          title: 'Deed "A"',
          parties: <Map<String, dynamic>>[
            <String, dynamic>{'name': 'Ana Reyes', 'role': 'Principal'},
          ],
        ),
      );
      final List<String> lines = buildCsv(<EnbAct>[a]).split('\n');
      expect(lines.first, startsWith('Entry No.,Electronic Notarial Act,'));
      expect(lines[1], contains('"Deed ""A"""'));
      expect(lines[1], contains('Ana Reyes, $enbAddressMissing'));
      expect(lines[1], contains('"500"'));
    });
  });
}
