import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';

/// Answers each path with its own body, so the two halves can be failed independently.
class _Router implements HttpClientAdapter {
  _Router({
    this.appointments = '[]',
    this.quicksign = '[]',
    this.reviewRequests = '[]',
    this.failPath,
  });
  final String appointments;
  final String quicksign;

  /// What the open pool holds — sent, and not yet claimed by any ENP (`WN-176`).
  final String reviewRequests;
  final String? failPath;
  final List<String> requested = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requested.add(options.path);
    if (failPath != null && options.path.contains(failPath!)) {
      return ResponseBody.fromString('{}', 500);
    }
    final String payload = options.path.contains('quicksign')
        ? quicksign
        : options.path.contains('document-review-requests')
        ? reviewRequests
        : appointments;
    return ResponseBody.fromString(
      payload,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

Dio shellLike(HttpClientAdapter a) {
  final Dio dio = Dio()..httpClientAdapter = a;
  dio.interceptors.add(
    ShellInterceptor(
      policy: const NetworkPolicy(),
      connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      client: dio,
      sleep: (Duration _) async {},
    ),
  );
  return dio;
}

/// WIR-13 — FR-DOC-05, FR-DOC-06, FR-DOC-09, SF-07.
void main() {
  group('WIR13-T01 — three lists, one screen', () {
    test('all three routes are the published ones', () {
      expect(
        HttpDocumentSource.appointmentsEndpoint,
        endsWith('/appointments'),
      );
      expect(HttpDocumentSource.quicksignEndpoint, endsWith('/quicksign'));
      expect(
        HttpDocumentSource.reviewRequestsEndpoint,
        endsWith('/document-review-requests'),
        reason:
            'a request becomes an appointment only when an ENP approves it, so between '
            'sending and being claimed this is the only route that holds it (`WN-176`)',
      );
    });

    test('a document sent to the pool appears immediately', () async {
      // The defect this pins: the Documents tab said "No documents yet" to a user who had
      // just watched a document send, because nothing read the pool.
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(
            reviewRequests:
                '[{"id":"r1","title":"Deed of Sale","status":"open",'
                '"createdAt":"2026-09-01T00:00:00Z"}]',
          ),
        ),
      ).fetch();
      expect(list.documents.map((DocumentSummary d) => d.id), <String>['r1']);
      expect(list.documents.single.status, PlainStatus.waitingForNotary);
    });

    test('an approved request is not listed twice', () async {
      // Approving it creates the appointment /appointments already returns; showing both
      // would list one document twice, under two different statuses.
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(
            appointments:
                '[{"id":"a1","title":"Deed of Sale","status":"confirmed"}]',
            reviewRequests:
                '[{"id":"r1","title":"Deed of Sale","status":"approved",'
                '"approvedAppointmentId":"a1"}]',
          ),
        ),
      ).fetch();
      expect(list.documents.map((DocumentSummary d) => d.id), <String>['a1']);
    });

    test(
      'the list is the union — neither route alone answers the question',
      () async {
        final _Router r = _Router(
          appointments:
              '[{"id":"a1","title":"Deed of Sale","status":"confirmed",'
              '"updatedAt":"2026-08-26T00:00:00Z"}]',
          quicksign:
              '[{"id":"q1","title":"Affidavit","status":"completed",'
              '"updatedAt":"2026-08-27T00:00:00Z"}]',
        );
        final DocumentList list = await HttpDocumentSource(
          shellLike(r),
        ).fetch();
        expect(list.documents.map((DocumentSummary d) => d.id), <String>[
          'q1',
          'a1',
        ]);
        expect(
          r.requested,
          hasLength(3),
          reason:
              'appointments, quicksign and the open pool — no route alone answers "what '
              'have I sent you?" (`WN-176`)',
        );
      },
    );

    test('newest first, and an unknown date sorts last', () async {
      // An unknown date is not "just now".
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(
            appointments:
                '[{"id":"old","title":"Old","status":"confirmed",'
                '"updatedAt":"2026-01-01T00:00:00Z"},'
                '{"id":"undated","title":"Undated","status":"confirmed"}]',
            quicksign:
                '[{"id":"new","title":"New","status":"draft",'
                '"updatedAt":"2026-08-27T00:00:00Z"}]',
          ),
        ),
      ).fetch();
      expect(list.documents.map((DocumentSummary d) => d.id), <String>[
        'new',
        'old',
        'undated',
      ]);
    });

    test('one half failing does not lose the other', () async {
      // Showing half a list is better than showing none, so long as the list says it is
      // incomplete — which DOC-2's staleness notice does.
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(
            appointments: '[{"id":"a1","title":"Deed","status":"confirmed"}]',
            failPath: 'quicksign',
          ),
        ),
      ).fetch();
      expect(list.documents.single.id, 'a1');
    });

    test('a paginated envelope is read too', () async {
      // Both routes return arrays today. A future envelope would arrive as a map, and
      // silently yielding nothing is the failure mode worth pre-empting.
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(
            appointments:
                '{"data":[{"id":"a1","title":"Deed","status":"confirmed"}]}',
          ),
        ),
      ).fetch();
      expect(list.documents.single.id, 'a1');
    });
  });

  group('WIR13-T02 — FR-DOC-05: the plain status, from the right field', () {
    Future<PlainStatus> appointmentStatus(String status) async {
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(appointments: '[{"id":"a","title":"T","status":"$status"}]'),
        ),
      ).fetch();
      return list.documents.single.status;
    }

    Future<PlainStatus> quicksignStatus(String status) async {
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(quicksign: '[{"id":"q","title":"T","status":"$status"}]'),
        ),
      ).fetch();
      return list.documents.single.status;
    }

    test(
      'an appointment status is a notarisation stage, not a scan state',
      () async {
        // DOC-2's mapper takes them as separate arguments for exactly this reason (`WN-043`).
        expect(
          await appointmentStatus('confirmed'),
          PlainStatus.waitingForNotary,
        );
        expect(await appointmentStatus('ended'), PlainStatus.notarized);
        expect(await appointmentStatus('cancelled'), PlainStatus.cancelled);
      },
    );

    test('a quicksign status is the document lifecycle', () async {
      expect(await quicksignStatus('completed'), PlainStatus.notarized);
      expect(
        await quicksignStatus('pending_signatures'),
        PlainStatus.readyToSign,
      );
      expect(await quicksignStatus('expired'), PlainStatus.expired);
    });

    test(
      'an unrecognised status falls back to unknown, never to ready',
      () async {
        // Assuming the best about a value we do not understand is how a user taps into a
        // document that is not ready.
        expect(await appointmentStatus('some_new_state'), PlainStatus.unknown);
        expect(await quicksignStatus('some_new_state'), PlainStatus.unknown);
      },
    );

    test('appointments are marked scan-clean, not scan-unknown', () async {
      // Appointments carry no file scan state of their own. Passing null would mean
      // "unrecognised" and render every appointment as "being checked" forever.
      expect(
        await appointmentStatus('confirmed'),
        isNot(PlainStatus.beingChecked),
      );
    });
  });

  group('WIR13-T03 — a row is never lost', () {
    test('a titleless row falls back to its reference, then its id', () async {
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(
            appointments:
                '[{"id":"a1","status":"confirmed","referenceNumber":"APT-9"},'
                '{"id":"a2","title":"   ","status":"confirmed"}]',
          ),
        ),
      ).fetch();
      final Map<String, String> titles = <String, String>{
        for (final DocumentSummary d in list.documents) d.id: d.title,
      };
      // Hiding a row because it has no title would lose the user's document.
      expect(titles['a1'], 'APT-9');
      expect(titles['a2'], 'a2');
    });

    test('a row with no id is dropped — there is nothing to open', () async {
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(appointments: '[{"title":"Orphan","status":"confirmed"}]'),
        ),
      ).fetch();
      expect(list.documents, isEmpty);
    });

    test('the unavailable source reports stale, not empty', () async {
      // DOC-2 already draws "we have never been online" for that; an exception would
      // replace a designed state with an error.
      final DocumentList list = await const UnavailableDocumentSource().fetch();
      expect(list.documents, isEmpty);
      expect(list.isStale, isTrue);
    });
  });
}
