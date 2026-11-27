import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';

/// Answers each path with its own body, so the two halves can be failed independently.
class _Router implements HttpClientAdapter {
  _Router({
    this.appointments = '[]',
    this.quicksign = '[]',
    this.reviewRequests = '[]',
    this.failPath,
    this.rawAppointments,
  });

  /// The rows `/appointments` holds, written as the bare array the fixtures read most
  /// clearly — wrapped in the server's real envelope by [_envelope] before it is sent.
  final String appointments;

  /// The body to send for `/appointments` verbatim, bypassing [_envelope]. For pinning
  /// the envelope itself, and for the shapes a fixture cannot express as an array.
  final String? rawAppointments;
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
        : rawAppointments ?? _envelope(appointments);
    return ResponseBody.fromString(
      payload,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// Wraps appointment rows the way the server actually answers (`WN-189`).
///
/// **`GET /appointments` returns `{items, meta, statusCounts}`, never a bare array** —
/// `AppointmentListResponseSchema` in `packages/contracts` is the contract the server is
/// validated against. These fixtures used to send `[...]`, so every appointment assertion
/// below was testing a shape that does not exist and the reader was free to be wrong about
/// the real one. It was.
String _envelope(String rows) {
  final int total = rows.trim() == '[]'
      ? 0
      : ','.allMatches(rows).length +
            1; // close enough for `meta`; nothing reads it
  return '{"items":$rows,"meta":{"page":1,"limit":100,"total":$total,'
      '"totalPages":${total == 0 ? 0 : 1}},"statusCounts":{"all":$total,"pending":0,'
      '"quote_sent":0,"confirmed":0,"in_session":0,"ended":0,"declined":0}}';
}

/// Answers `/appointments` with as many pages as it is told to have.
class _Paged implements HttpClientAdapter {
  _Paged({required this.totalPages, required this.perPage, this.emptyFrom});
  final int totalPages;
  final int perPage;

  /// The first page to answer with no rows, whatever `meta` claims.
  final int? emptyFrom;
  final List<String> pages = <String>[];
  final List<String> limits = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (!options.path.contains('appointments')) {
      return ResponseBody.fromString(
        '[]',
        200,
        headers: <String, List<String>>{
          Headers.contentTypeHeader: <String>[Headers.jsonContentType],
        },
      );
    }
    final String page = '${options.queryParameters['page']}';
    pages.add(page);
    limits.add('${options.queryParameters['limit']}');
    final int n = int.parse(page);
    final String rows = emptyFrom != null && n >= emptyFrom!
        ? '[]'
        : '[${List<String>.generate(perPage, (int i) => '{"id":"p$n-$i","title":"D","status":"confirmed"}').join(',')}]';
    return ResponseBody.fromString(
      '{"items":$rows,"meta":{"page":$n,"limit":100,"total":${totalPages * perPage},'
      '"totalPages":$totalPages},"statusCounts":{"all":0,"pending":0,'
      '"quote_sent":0,"confirmed":0,"in_session":0,"ended":0,"declined":0}}',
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
      'an in-person request approved without an appointment waits, never "being checked"',
      () async {
        // Flow pass 2026-10-14: `approvedPath: quicksign` carries no appointment id until
        // the signing ends, and the row read "Being checked" for days.
        final DocumentList list = await HttpDocumentSource(
          shellLike(
            _Router(
              reviewRequests:
                  '[{"id":"r1","title":"Deed of Sale","status":"approved",'
                  '"approvedPath":"quicksign","notarizationComplete":false}]',
            ),
          ),
        ).fetch();
        expect(list.documents.single.status, PlainStatus.waitingForNotary);
      },
    );

    test(
      'a notarised in-person request is listed once, by its ended appointment',
      () async {
        final DocumentList list = await HttpDocumentSource(
          shellLike(
            _Router(
              appointments:
                  '[{"id":"a1","title":"deed.pdf","status":"ended",'
                  '"sessionMode":"in_person"}]',
              reviewRequests:
                  '[{"id":"r1","title":"Deed of Sale","status":"approved",'
                  '"approvedPath":"quicksign","notarizationComplete":true}]',
            ),
          ),
        ).fetch();
        expect(list.documents.map((DocumentSummary d) => d.id), <String>['a1']);
      },
    );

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

    test('the envelope the server actually sends is read (`WN-189`)', () async {
      // This test used to invent `{"data": [...]}` — a shape no route sends — and pass,
      // while `{"items": ...}`, the shape `/appointments` really answers with, went unread.
      // Every booked notarisation was dropped in silence.
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(
            rawAppointments:
                '{"items":[{"id":"a1","title":"Deed","status":"confirmed"}],'
                '"meta":{"page":1,"limit":100,"total":1,"totalPages":1},'
                '"statusCounts":{"all":1,"pending":0,"quote_sent":0,'
                '"confirmed":1,"in_session":0,"ended":0,"declined":0}}',
          ),
        ),
      ).fetch();
      expect(list.documents.single.id, 'a1');
    });

    test('a `data` envelope and a bare array are still read', () async {
      for (final String body in <String>[
        '{"data":[{"id":"a1","title":"Deed","status":"confirmed"}]}',
        '[{"id":"a1","title":"Deed","status":"confirmed"}]',
      ]) {
        final DocumentList list = await HttpDocumentSource(
          shellLike(_Router(rawAppointments: body)),
        ).fetch();
        expect(list.documents.single.id, 'a1', reason: body);
      }
    });

    test('every page is read, not just the first (`WN-189`)', () async {
      // The server's own fallback is ten rows per page. A user with more documents than
      // that would lose the rest, and nothing would say so.
      final _Paged adapter = _Paged(totalPages: 3, perPage: 2);
      final DocumentList list = await HttpDocumentSource(
        shellLike(adapter),
      ).fetch();
      expect(list.documents, hasLength(6));
      expect(adapter.pages, <String>['1', '2', '3']);
      expect(
        adapter.limits,
        everyElement('100'),
        reason: 'the largest page the contract allows, so paging is rare',
      );
    });

    test('a server disagreeing with its own meta does not spin', () async {
      // `totalPages` says ten; page two comes back empty. The read must end there rather
      // than ask for all ten.
      //
      // **One batch, not one page** (`WN-283`). Pages after the first are fetched four at
      // a time, so the stop happens at the end of the batch that contained the empty page
      // instead of at the page itself — the guard this test exists for is intact (nine
      // requests did not become ten, and nothing loops), and the cost of keeping it is
      // three requests for a server that misreports its own paging.
      final _Paged adapter = _Paged(totalPages: 10, perPage: 2, emptyFrom: 2);
      final DocumentList list = await HttpDocumentSource(
        shellLike(adapter),
      ).fetch();
      expect(list.documents, hasLength(2));
      expect(adapter.pages, <String>['1', '2', '3', '4', '5']);
    });
  });

  group('WIR13-T04 — a live session is not "waiting" (`WN-190`)', () {
    Future<DocumentSummary> only(String status) async {
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(appointments: '[{"id":"a","title":"T","status":"$status"}]'),
        ),
      ).fetch();
      return list.documents.single;
    }

    test('in_session gets its own status, and it is actionable', () async {
      // The notary is in the room. Telling the user to wait for the person waiting for
      // *them* is the `WN-179` mistake, and here it costs a booked appointment.
      final DocumentSummary row = await only('in_session');
      expect(row.status, PlainStatus.sessionLive);
      expect(row.status.isActionable, isTrue);
      expect(row.status.isFinished, isFalse);
    });

    test('an appointment quote reads the same as a pool quote', () async {
      // `/document-review-requests` already maps quote_sent to quoteReady (`WN-179`);
      // `/appointments` said "waiting for notary" for the identical state.
      final DocumentSummary row = await only('quote_sent');
      expect(row.status, PlainStatus.quoteReady);
    });

    test('waiting still means waiting', () async {
      for (final String status in <String>['pending', 'confirmed']) {
        expect(
          (await only(status)).status,
          PlainStatus.waitingForNotary,
          reason: status,
        );
      }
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
    test('a titleless row falls back to its reference, then its filing name '
        '(never its id, CON-DEV-20)', () async {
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
      // Still listed, under a name the user can read rather than "a2" (CON-DEV-20).
      expect(titles['a2'], unnamedDocumentRequestTitle);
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

  group('WIR13-T04 — a dead API is not an empty list', () {
    test('every source failing reports stale, not empty', () async {
      // The rule the sibling class is already held to, applied to the class that actually
      // runs. Observed on 2026-09-12 with the API stopped: the Documents tab stated as fact
      // that the user had no documents, and `DocumentListController` then wrote that empty
      // list into the cache.
      final DocumentList list = await HttpDocumentSource(
        shellLike(_Router(failPath: 'v1')),
      ).fetch();

      expect(list.documents, isEmpty);
      expect(list.isStale, isTrue);
      // A failed fetch has no retrieval time; stamping one would date an answer nobody gave.
      expect(list.retrievedAt, isNull);
    });

    test('one source failing leaves the list fresh, merely incomplete', () async {
      // The other half of the rule. These rows are current, so a staleness notice over them
      // would be a lie in the opposite direction.
      final DocumentList list = await HttpDocumentSource(
        shellLike(
          _Router(
            appointments: '[{"id":"a1","title":"Deed","status":"confirmed"}]',
            failPath: 'quicksign',
          ),
        ),
      ).fetch();

      expect(list.documents, hasLength(1));
      expect(list.isStale, isFalse);
      expect(list.retrievedAt, isNotNull);
    });
  });
}
