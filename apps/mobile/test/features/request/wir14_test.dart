import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// Answers per path, and records every request so a duplicate is visible.
class _Router implements HttpClientAdapter {
  _Router({
    this.answers = const <String, String>{},
    this.postAnswers = const <String, String>{},
  });

  /// Path fragment → JSON body.
  final Map<String, String> answers;

  /// Same, but consulted first for POSTs — `/appointments` is both the list and the
  /// create route, and answering a create with a list is a harness artefact, not a
  /// behaviour worth testing.
  final Map<String, String> postAnswers;

  /// The answer for anything unmatched. A constant, because every test that cares sets its
  /// body through [answers] instead.
  static const int status = 200;
  final List<RequestOptions> sent = <RequestOptions>[];

  int countOf(String fragment) =>
      sent.where((RequestOptions o) => o.path.contains(fragment)).length;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    final Map<String, String> table =
        options.method == 'POST' && postAnswers.isNotEmpty
        ? postAnswers
        : answers;
    for (final MapEntry<String, String> entry in table.entries) {
      if (options.path.contains(entry.key)) {
        return ResponseBody.fromString(
          entry.value,
          200,
          headers: <String, List<String>>{
            Headers.contentTypeHeader: <String>[Headers.jsonContentType],
          },
        );
      }
    }
    return ResponseBody.fromString(
      '{}',
      status,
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

/// The **real** shell, so the failures under test are the ones the app produces.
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

RequestDraft completeDraft({
  String? notaryId,
  SessionMode? mode = SessionMode.remote,
  bool? clientRecordingRequested = false,
  String? uploadLimitPaymentIntentId,
  List<String> files = const <String>['file-1'],
  String? key,
  bool wasSubmitted = false,
}) => RequestDraft(
  documentId: 'doc-1',
  documentTitle: 'Deed of Sale',
  // **No `documentType`** (NPR-1). The ENP sets it when it sends the quote; a marketplace
  // client is never asked to classify their own instrument.
  mode: mode,
  clientRecordingRequested: clientRecordingRequested,
  uploadLimitPaymentIntentId: uploadLimitPaymentIntentId,
  // **No notary by default** (`WN-174`). A client does not choose one: the documents go to
  // the open pool and an ENP claims them. The parameter remains because a booking invite
  // legitimately arrives naming an ENP.
  notaryId: notaryId,
  bookingDocumentIds: files,
  idempotencyKey: key,
  wasSubmitted: wasSubmitted,
);

/// WIR-14 — FR-REQ-01, FR-REQ-02, FR-REQ-06, FR-REQ-07.
void main() {
  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — a completed wizard creates an appointment and shows its reference.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR14-T01 — FR-REQ-02: the request is really sent', () {
    test('every route is the published one', () {
      expect(
        HttpRequestClient.reviewRequestsEndpoint,
        endsWith('/document-review-requests'),
        reason:
            'the open pool, not /appointments — which books a named notary at a stated '
            'time, the flow this product does not have (`WN-174`)',
      );
      expect(HttpRequestClient.appointmentsEndpoint, endsWith('/appointments'));
      expect(
        HttpRequestClient.documentTypesEndpoint,
        endsWith('/enp-document-types'),
      );
      expect(
        HttpRequestClient.quoteEndpoint('a1'),
        endsWith('/appointments/a1/booking-quote/payment'),
      );
      expect(
        HttpRequestClient.acceptEndpoint('a1'),
        endsWith('/appointments/a1/booking-quote/accept'),
      );
      expect(
        HttpRequestClient.cancelPreviewEndpoint('a1'),
        endsWith('/appointments/a1/cancel-preview'),
      );
      expect(
        HttpRequestClient.cancelEndpoint('a1'),
        endsWith('/appointments/a1/cancel'),
      );
    });

    test('the body is what CreateDocumentReviewRequestSchema requires', () async {
      final _Router r = _Router(
        answers: <String, String>{
          '/document-review-requests': '{"id":"a1","referenceNumber":"APT-7"}',
        },
      );
      final SubmittedRequest sent = await HttpRequestClient(
        shellLike(r),
      ).submit(completeDraft());

      expect(r.sent.single.path, endsWith('/document-review-requests'));
      final Map<String, Object?> body =
          jsonDecode(jsonEncode(r.sent.single.data)) as Map<String, Object?>;
      expect(
        body.containsKey('enpId'),
        isFalse,
        reason:
            'omitting it is what posts the upload to the open pool, in the contract\'s '
            'own words',
      );
      expect(body['title'], 'Deed of Sale');
      expect(
        body.containsKey('notarizationType'),
        isFalse,
        reason:
            'the act is the ENP\'s at quote time — `documents[].documentType` is "set by '
            'the ENP when sending a quote", and the web upload form sends no act either',
      );
      expect(body['sessionMode'], 'remote');
      expect(body['appointmentPurpose'], 'notarization');
      expect(body['documents'], <Map<String, Object?>>[
        <String, Object?>{'fileObjectId': 'file-1', 'displayName': 'Deed of Sale'},
      ]);
      expect(
        (body['documents']! as List<Object?>)
            .cast<Map<String, Object?>>()
            .every((Map<String, Object?> d) => !d.containsKey('documentType')),
        isTrue,
        reason:
            'NPR-1 — `documents[].documentType` is "set by the ENP when sending a quote", '
            'so the client omits it rather than sending a classification it invented',
      );
      // NPR-1 — always sent, so the server default never stands in for an unasked client.
      expect(body['clientRecordingRequested'], isFalse);
      expect(
        body.containsKey('uploadLimitPaymentIntentId'),
        isFalse,
        reason: 'nothing was paid for, so nothing is claimed',
      );
      // The ENP sets services and times at quote time; the client states neither.
      expect(body['documentTypeIds'], isEmpty);
      expect(body['proposedSlots'], isEmpty);
      expect(sent.displayReference, 'APT-7');
    });

    test('an invitation that names a notary still sends one', () async {
      // The contract's `enpId` is optional precisely for this: the one route that
      // legitimately knows a notary keeps working while the wizard never asks.
      final _Router r = _Router(
        answers: <String, String>{'/document-review-requests': '{"id":"a1"}'},
      );
      await HttpRequestClient(
        shellLike(r),
      ).submit(completeDraft(notaryId: 'enp-9'));
      final Map<String, Object?> body =
          jsonDecode(jsonEncode(r.sent.single.data)) as Map<String, Object?>;
      expect(body['enpId'], 'enp-9');
    });

    test('the reference falls back to the id, never to blank', () async {
      // A confirmation with nothing to write down is one the user cannot follow up.
      final SubmittedRequest sent = await HttpRequestClient(
        shellLike(
          _Router(
            answers: <String, String>{
              '/document-review-requests': '{"id":"a1"}',
            },
          ),
        ),
      ).submit(completeDraft());
      expect(sent.displayReference, 'a1');
    });

    test('a 2xx with no id is a failure, not a success', () async {
      await expectLater(
        HttpRequestClient(
          shellLike(
            _Router(
              answers: <String, String>{'/document-review-requests': '{}'},
            ),
          ),
        ).submit(completeDraft()),
        throwsA(isA<Object>()),
      );
    });

    test('an incomplete draft never reaches the network', () async {
      // A draft with no file has nothing to notarise, and a restored draft whose mode is
      // one no surface offers must not be submitted behind the client's back (NPR-1).
      // Refused here rather than as a server validation error the user cannot act on
      // (`WN-076`).
      for (final RequestDraft draft in <RequestDraft>[
        completeDraft(files: const <String>[]),
        completeDraft(mode: SessionMode.hybrid),
      ]) {
        final _Router r = _Router();
        await expectLater(
          HttpRequestClient(shellLike(r)).submit(draft),
          throwsA(isA<Object>()),
        );
        expect(r.sent, isEmpty);
      }
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — a retried submission creates no duplicate.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR14-T02 — NFR-OFF-07: submitting twice books once', () {
    test('the key travels, and survives the draft being persisted', () {
      final RequestDraft draft = completeDraft(key: 'abc123');
      final RequestDraft restored = RequestDraft.fromDraftValues(
        draft.copyWith(wasSubmitted: true).toDraftValues(),
      );
      // The one case the key exists for is the app being killed mid-submission, so a key
      // that did not survive a relaunch would only ever exist when it was not needed.
      expect(restored.idempotencyKey, 'abc123');
      expect(restored.wasSubmitted, isTrue);
      expect(restored.bookingDocumentIds, <String>['file-1']);
    });

    test('two keys differ', () {
      final math.Random rng = math.Random(1);
      final String a = RequestDraft.newIdempotencyKey(random: rng);
      final String b = RequestDraft.newIdempotencyKey(random: rng);
      expect(a, hasLength(32));
      expect(a, isNot(b));
    });

    test('it is sent as a header', () async {
      final _Router r = _Router(
        answers: <String, String>{'/document-review-requests': '{"id":"a1"}'},
      );
      await HttpRequestClient(shellLike(r)).submit(completeDraft(key: 'k1'));
      expect(r.sent.single.headers[HttpRequestClient.idempotencyHeader], 'k1');
    });

    test('a resubmitted draft returns the existing request', () async {
      // The server has no idempotency support of any kind (`WN-075`), so this looks before
      // it creates. **Matched on the uploaded file** (`WN-174`): in the open pool a fresh
      // request has no ENP and no time, so the old comparison had nothing to compare. A
      // `fileObjectId` is issued once, for one upload.
      final _Router r = _Router(
        answers: <String, String>{
          '/document-review-requests':
              '{"items":[{"id":"a1","referenceNumber":"APT-7",'
              '"files":[{"fileObjectId":"file-1"}]}]}',
        },
      );
      final SubmittedRequest found = await HttpRequestClient(
        shellLike(r),
      ).submit(completeDraft(key: 'k1', wasSubmitted: true));

      expect(found.id, 'a1');
      expect(found.wasAlreadyCreated, isTrue);
      // One GET, and crucially no POST.
      expect(r.sent.single.method, 'GET');
    });

    test('a different upload is a different request', () async {
      final _Router r = _Router(
        answers: <String, String>{
          '/document-review-requests':
              '{"items":[{"id":"a1","files":[{"fileObjectId":"someone-elses"}]}]}',
        },
        postAnswers: <String, String>{
          '/document-review-requests': '{"id":"a2"}',
        },
      );
      final SubmittedRequest made = await HttpRequestClient(
        shellLike(r),
      ).submit(completeDraft(key: 'k1', wasSubmitted: true));
      // Matched nothing, so it created — and reported honestly that it did.
      expect(made.wasAlreadyCreated, isFalse);
      expect(r.countOf('/document-review-requests'), 2);
    });

    test('a first submission does not spend a request looking', () async {
      final _Router r = _Router(
        answers: <String, String>{'/document-review-requests': '{"id":"a1"}'},
      );
      await HttpRequestClient(shellLike(r)).submit(completeDraft(key: 'k1'));
      expect(r.sent, hasLength(1));
      expect(r.sent.single.method, 'POST');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — the fee breakdown in full, and accepting is separate.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR14-T03 — FR-REQ-06: the price, in full, before anything is paid', () {
    const String quoteBody =
        '{"appointmentId":"a1","required":true,"totalFeePhp":1120,"paid":false,'
        '"status":"pending","breakdown":{"notarialFeePhp":1000,'
        '"convenienceFeePhp":0,"processingFeePhp":0,"vatPhp":120,'
        '"totalPhp":1120}}';

    test('the breakdown is read from the server, in whole pesos', () async {
      final BookingQuote q = await HttpRequestClient(
        shellLike(
          _Router(
            answers: <String, String>{'booking-quote/payment': quoteBody},
          ),
        ),
      ).quote('a1');
      expect(q.totalFeePhp, 1120);
      expect(q.isPaid, isFalse);
      expect(q.breakdown!.notarialFeePhp, 1000);
      expect(q.breakdown!.vatPhp, 120);
      expect(q.isItemisable, isTrue);
    });

    test('an itemisation that does not add up may not be shown as one', () async {
      // Worse than no breakdown: it invites the user to believe they have seen every
      // charge. REQ-1 applies the same rule on review.
      final BookingQuote q = await HttpRequestClient(
        shellLike(
          _Router(
            answers: <String, String>{
              'booking-quote/payment':
                  '{"appointmentId":"a1","required":true,"totalFeePhp":2000,'
                  '"paid":false,"breakdown":{"notarialFeePhp":1000,'
                  '"convenienceFeePhp":0,"processingFeePhp":0,"vatPhp":120,'
                  '"totalPhp":1120}}',
            },
          ),
        ),
      ).quote('a1');
      // Not because the parts fail to add up — they do — but because they add up to a
      // different number from the one being charged.
      expect(q.breakdown!.isConsistent, isTrue);
      expect(q.isItemisable, isFalse);
    });

    test('a price the app cannot read is not one it may guess at', () async {
      await expectLater(
        HttpRequestClient(
          shellLike(
            _Router(answers: <String, String>{'booking-quote/payment': '{}'}),
          ),
        ).quote('a1'),
        throwsA(isA<Object>()),
      );
    });

    test('accepting is its own request, and carries no payment', () async {
      final _Router r = _Router(
        answers: <String, String>{'booking-quote/accept': '{"id":"a1"}'},
      );
      await HttpRequestClient(shellLike(r)).acceptQuote('a1');
      expect(r.sent.single.method, 'POST');
      expect(r.sent.single.path, endsWith('/booking-quote/accept'));
      // Accepting a price and paying it are two decisions. Sending a payment method here
      // would collapse them into one.
      expect(r.sent.single.data, isNull);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — cancelling states the consequence first.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR14-T04 — SF-24: the cost of cancelling, before it is cancelled', () {
    test('the preview is read in full', () async {
      final CancelPreview p = await HttpRequestClient(
        shellLike(
          _Router(
            answers: <String, String>{
              'cancel-preview':
                  '{"appointmentId":"a1","isFirstFreeCancellation":false,'
                  '"cancellationFeePhp":75,"deferFeeToNextQuotePhp":75,'
                  '"creditToTokenPhp":1000}',
            },
          ),
        ),
      ).cancelPreview('a1');
      expect(p.cancellationFeePhp, 75);
      // The fee is deferred, not charged now. When matters as much as how much.
      expect(p.deferFeeToNextQuotePhp, 75);
      expect(p.creditToTokenPhp, 1000);
      expect(p.isFree, isFalse);
    });

    test('a first cancellation reads as free', () async {
      final CancelPreview p = await HttpRequestClient(
        shellLike(
          _Router(
            answers: <String, String>{
              'cancel-preview':
                  '{"appointmentId":"a1","isFirstFreeCancellation":true,'
                  '"cancellationFeePhp":0,"deferFeeToNextQuotePhp":0,'
                  '"creditToTokenPhp":0}',
            },
          ),
        ),
      ).cancelPreview('a1');
      expect(p.isFree, isTrue);
    });

    test('an unreadable preview refuses — it never defaults to free', () async {
      // A cancellation whose cost is discovered afterwards is the failure SF-24 exists to
      // prevent, and an unreadable preview is not evidence there is nothing to disclose.
      await expectLater(
        HttpRequestClient(
          shellLike(_Router(answers: <String, String>{'cancel-preview': '{}'})),
        ).cancelPreview('a1'),
        throwsA(isA<Object>()),
      );
    });

    test('cancelling sends the reason the API requires', () async {
      final _Router r = _Router(
        answers: <String, String>{'/cancel': '{"id":"a1"}'},
      );
      await HttpRequestClient(
        shellLike(r),
      ).cancel('a1', reason: 'Changed plans');
      expect(r.sent.single.data, <String, Object?>{'reason': 'Changed plans'});
    });

    test('there is no client decline — declining is cancelling', () {
      // `POST /booking-quote/decline` is published but deprecated: "clients cannot decline
      // quotes; use ENP cancel". Wiring it would give the user a button that does nothing
      // the backend honours (`WN-079`).
      expect(
        const UnavailableRequestClient(),
        isA<RequestClient>(),
        reason: 'the interface has no decline, deliberately',
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 5 — the draft survives, and the price list is the notary's own.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR14-T05 — FR-REQ-01: the notary sets the price', () {
    test('the list is fetched for one notary', () async {
      final _Router r = _Router(
        answers: <String, String>{
          'enp-document-types':
              '[{"id":"dt-1","enpId":"enp-1","name":"Deed","pricePhp":500,'
              '"isActive":true}]',
        },
      );
      final List<RequestDocumentType> types = await HttpRequestClient(
        shellLike(r),
      ).documentTypes('enp-1');
      expect(r.sent.single.queryParameters['enpId'], 'enp-1');
      expect(types.single.name, 'Deed');
      expect(types.single.pricePhp, 500);
    });

    test('a retired price is never offered', () async {
      // Booking against an inactive type produces an appointment at a price the notary no
      // longer honours.
      final List<RequestDocumentType> types = await HttpRequestClient(
        shellLike(
          _Router(
            answers: <String, String>{
              'enp-document-types':
                  '[{"id":"dt-1","name":"Old","pricePhp":100,"isActive":false},'
                  '{"id":"dt-2","name":"Current","pricePhp":500,"isActive":true}]',
            },
          ),
        ),
      ).documentTypes('enp-1');
      expect(types.map((RequestDocumentType t) => t.id), <String>['dt-2']);
    });

    test(
      'an unnamed type falls back to its id rather than vanishing',
      () async {
        final List<RequestDocumentType> types = await HttpRequestClient(
          shellLike(
            _Router(
              answers: <String, String>{
                'enp-document-types': '[{"id":"dt-1","pricePhp":500}]',
              },
            ),
          ),
        ).documentTypes('enp-1');
        expect(types.single.name, 'dt-1');
      },
    );

    test('an empty list is a state, not a failure', () async {
      expect(
        await HttpRequestClient(
          shellLike(
            _Router(answers: <String, String>{'enp-document-types': '[]'}),
          ),
        ).documentTypes('enp-1'),
        isEmpty,
      );
    });

    test('a draft closed mid-wizard resumes with everything', () {
      // NFR-OFF-03 / SF-25. Every field the submission needs must come back, not just the
      // ones REQ-1 knew about.
      final RequestDraft draft = completeDraft(
        files: const <String>['f1', 'f2'],
        key: 'k1',
      ).copyWith(bookingInviteToken: 'tok', note: 'Please hurry');
      final RequestDraft back = RequestDraft.fromDraftValues(
        draft.toDraftValues(),
      );
      expect(back.bookingDocumentIds, <String>['f1', 'f2']);
      expect(back.bookingInviteToken, 'tok');
      expect(back.note, 'Please hurry');
      // NPR-1 — both are easy to drop when a draft is rebuilt field by field, and both
      // change what the submission sends. A lost recording answer would silently decline
      // a recording the client asked for; a lost intent id loses a payment already made.
      expect(back.clientRecordingRequested, isFalse);
      expect(
        RequestDraft.fromDraftValues(
          completeDraft(
            clientRecordingRequested: true,
            uploadLimitPaymentIntentId: 'pi_1',
          ).toDraftValues(),
        ),
        isA<RequestDraft>()
            .having(
              (RequestDraft d) => d.clientRecordingRequested,
              'clientRecordingRequested',
              isTrue,
            )
            .having(
              (RequestDraft d) => d.uploadLimitPaymentIntentId,
              'uploadLimitPaymentIntentId',
              'pi_1',
            ),
      );
      // An older draft never asked the recording question — null, not false.
      expect(
        RequestDraft.fromDraftValues(<String, String>{
          'draft': '{"documentId":"d","mode":"remote"}',
        }).clientRecordingRequested,
        isNull,
      );
      expect(back.isReadyForReview, isTrue);
    });

    test('the new fields survive a copyWith that changes something else', () {
      // `copyWith` rebuilds every field by hand, which is exactly where a new one gets
      // dropped — and losing either of these changes what the submission sends.
      final RequestDraft moved = completeDraft(
        key: 'k1',
        clientRecordingRequested: true,
        uploadLimitPaymentIntentId: 'pi_1',
      ).copyWith(note: 'anything');
      expect(moved.clientRecordingRequested, isTrue);
      expect(moved.uploadLimitPaymentIntentId, 'pi_1');
      expect(moved.idempotencyKey, 'k1');
      expect(moved.bookingDocumentIds, <String>['file-1']);
    });

    test('a draft written by an older build still restores', () {
      // Losing seven answers because an eighth field is missing is the outcome SF-25 exists
      // to prevent.
      final RequestDraft old = RequestDraft.fromDraftValues(<String, String>{
        'draft': jsonEncode(<String, Object?>{
          'documentId': 'doc-1',
          'documentTitle': 'Deed',
          'act': 'jurat',
        }),
      });
      expect(old.documentTitle, 'Deed');
      expect(old.documentTypeIds, isEmpty);
      expect(old.idempotencyKey, isNull);
      expect(old.wasSubmitted, isFalse);
    });
  });

  group('WIR14-T06 — the refusing implementation still refuses', () {
    test('every direction throws', () async {
      const UnavailableRequestClient client = UnavailableRequestClient();
      await expectLater(client.documentTypes('e'), throwsA(isA<Object>()));
      await expectLater(client.submit(completeDraft()), throwsA(isA<Object>()));
      await expectLater(client.quote('a'), throwsA(isA<Object>()));
      await expectLater(client.acceptQuote('a'), throwsA(isA<Object>()));
      await expectLater(client.cancelPreview('a'), throwsA(isA<Object>()));
      await expectLater(
        client.cancel('a', reason: 'r'),
        throwsA(isA<Object>()),
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // Layout — SF-03, DES-20, NFR-LOC-01.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR14-T07 — every scale, and the pseudo-locale', () {
    const BookingQuote quoted = BookingQuote(
      appointmentId: 'a1',
      isPaymentRequired: true,
      totalFeePhp: 1120,
      isPaid: false,
      breakdown: FeeBreakdown(
        notarialFeePhp: 1000,
        convenienceFeePhp: 0,
        processingFeePhp: 0,
        vatPhp: 120,
        totalPhp: 1120,
      ),
    );

    testWidgets('the quote holds at 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'wir-14/booking-quote',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => const BookingQuoteScreen(
          quote: quoted,
          onAccept: _noopAccept,
          onCancel: _noop,
          onBack: _noop,
        ),
      );
    });

    testWidgets('a quote that has not arrived is still a whole screen', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'wir-14/booking-quote-waiting',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => const BookingQuoteScreen(
          quote: null,
          onAccept: _noopAccept,
          onCancel: _noop,
          onBack: _noop,
        ),
      );
    });

    testWidgets('the confirmation survives pseudo-localisation', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'wir-14/request-sent',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => const RequestSentScreen(
          request: SubmittedRequest(
            id: 'a1',
            reference: 'APT-7',
            wasAlreadyCreated: true,
          ),
          onDone: _noop,
        ),
      );
    });
  });
}

void _noop() {}

/// The quote screen now hands back the time the user chose (`WN-180`).
void _noopAccept(DateTime? _) {}
