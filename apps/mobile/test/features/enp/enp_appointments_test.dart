import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

Map<String, dynamic> review([Map<String, dynamic> extra = const {}]) => {
  'id': 'review-1',
  'title': 'Affidavit',
  'clientId': 'client-1',
  'clientName': 'Maria',
  'status': 'open',
  'sessionMode': 'remote',
  'createdAt': '2026-10-01T08:00:00Z',
  'files': <dynamic>[],
  ...extra,
};
void main() {
  test('REN shared children collapse; separate times preserve child rows', () {
    final parent = EnpRecord(
      review({
        'id': 'p',
        'childAppointmentIds': ['a', 'b'],
      }),
    );
    EnpRecord child(String id, String at) => EnpRecord(
      review({'id': id, 'parentAppointmentId': 'p', 'scheduledAt': at}),
    );
    final a = child('a', '2026-10-03T10:00:00Z');
    expect(
      sessionsForDisplay([
        parent,
        a,
        child('b', '2026-10-03T10:00:30Z'),
      ]).map((r) => r.id),
      ['p'],
    );
    expect(
      sessionsForDisplay([
        parent,
        a,
        child('b', '2026-10-03T11:00:00Z'),
      ]).map((r) => r.id),
      ['a', 'b'],
    );
    expect(
      sessionsForDisplay([
        a,
        child('b', '2026-10-03T10:00:00Z'),
      ]).map((r) => r.id),
      ['p'],
    );
  });
  test('shared REN uses only principal and witness schedules', () {
    final parent = EnpRecord(
      review({
        'id': 'p',
        'childAppointmentIds': ['a', 'b'],
        'sessionSignerSlots': [
          {'role': 'enp', 'scheduledAt': '2026-10-03T09:00:00Z'},
          {'role': 'principal', 'scheduledAt': '2026-10-03T10:00:00Z'},
          {'role': 'witness', 'scheduledAt': '2026-10-03T10:00:00Z'},
        ],
      }),
    );
    expect(sessionsForDisplay([parent]).map((r) => r.id), ['p']);
  });
  test(
    'quote, rejection, and appointment actions use the published contracts',
    () async {
      final dio = Dio();
      final calls = <RequestOptions>[];
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            calls.add(o);
            h.resolve(
              Response(
                requestOptions: o,
                statusCode: 200,
                data: review({'status': 'quote_sent'}),
              ),
            );
          },
        ),
      );
      final api = EnpAppointmentsClient(dio);
      await api.reviewAction('review-1', 'send-quote', {
        'lineItems': [],
        'consultationFeePhp': 500,
      });
      expect(
        calls.last.path,
        endsWith('/document-review-requests/review-1/send-quote'),
      );
      expect(calls.last.data, containsPair('consultationFeePhp', 500));
      await api.reviewAction('review-1', 'reject', {
        'rejectionReason': 'Document unreadable',
      });
      expect(
        calls.last.data,
        containsPair('rejectionReason', 'Document unreadable'),
      );
      await api.confirmSession('session-1');
      expect(calls.last.method, 'PUT');
      expect(calls.last.path, endsWith('/appointments/session-1/status'));
      await api.cancelSession('session-1', 'Schedule conflict');
      expect(calls.last.method, 'POST');
      expect(calls.last.data, containsPair('reason', 'Schedule conflict'));
      await api.quoteSession('session-1', {'lineItems': []});
      expect(
        calls.last.path,
        endsWith('/appointments/session-1/booking-quote'),
      );
    },
  );
  test('profile preserves server role and module restrictions', () {
    final p = UserProfile.fromJson({
      'id': 'enp-1',
      'name': 'Notary',
      'role': 'enp',
      'appointmentsModuleEnabled': false,
      'commissionValidation': {'blocked': true},
    })!;
    expect(p.isEnp, isTrue);
    expect(p.appointmentsModuleEnabled, isFalse);
    expect(p.commissionBlocked, isTrue);
    expect(UserProfile.fromJson({'id': 'x', 'name': 'Client'})!.isEnp, isFalse);
  });
  test('open uploads respect previous claims and concurrent upload limit', () {
    expect(EnpRecord(review()).canClaim, isTrue);
    expect(
      EnpRecord(review({'alreadyApprovedByViewer': true})).canClaim,
      isFalse,
    );
    expect(
      EnpRecord(review({'viewerBusyWithExclusiveUpload': true})).canClaim,
      isFalse,
    );
    expect(EnpRecord(review({'status': 'pending'})).canClaim, isFalse);
  });
  test('for approval combines open and pending; yesterday excludes today', () {
    final now = DateTime(2026, 10, 2, 12);
    final rows = [
      EnpRecord(
        review({'createdAt': DateTime(2026, 10, 1, 23).toIso8601String()}),
      ),
      EnpRecord(
        review({
          'id': '2',
          'status': 'pending',
          'createdAt': now.toIso8601String(),
        }),
      ),
      EnpRecord(
        review({
          'id': '3',
          'status': 'approved',
          'createdAt': now.toIso8601String(),
        }),
      ),
    ];
    expect(filterReviews(rows, status: 'for_approval', now: now).length, 2);
    expect(
      filterReviews(
        rows,
        period: UploadPeriod.yesterday,
        now: now,
      ).map((r) => r.id),
      ['review-1'],
    );
  });
  test(
    'claim uses claim endpoint; session query preserves pagination and ENP scope',
    () async {
      final dio = Dio();
      final requests = <RequestOptions>[];
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            requests.add(o);
            h.resolve(
              Response(
                requestOptions: o,
                statusCode: 200,
                data: o.path.endsWith('/claim')
                    ? review({'status': 'pending'})
                    : {
                        'items': [review()],
                        'meta': {'page': 2, 'totalPages': 3},
                        'statusCounts': {'all': 42},
                      },
              ),
            );
          },
        ),
      );
      final api = EnpAppointmentsClient(dio);
      expect((await api.claim('review-1')).status, 'pending');
      expect(
        requests.first.path,
        endsWith('/document-review-requests/review-1/claim'),
      );
      final page = await api.sessions(page: 2, status: 'confirmed');
      expect(page.totalPages, 3);
      expect(page.counts['all'], 42);
      expect(
        requests.last.queryParameters,
        containsPair('excludeInPersonQuicksign', true),
      );
      expect(requests.last.queryParameters, containsPair('page', 2));
      expect(
        requests.last.queryParameters,
        containsPair('status', 'confirmed'),
      );
      expect(
        jsonEncode(requests.last.queryParameters),
        isNot(contains('asPrincipal')),
      );
    },
  );
}
