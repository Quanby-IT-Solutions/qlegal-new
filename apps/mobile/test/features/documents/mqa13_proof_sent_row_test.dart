import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/home/domain/home_summary.dart';

/// MQA-13 AB (iOS walk, 2026-11-09): after the client sent proof of a direct payment, the
/// Requests row still said "Your quote is ready ... Open it to accept or decline". The
/// server keeps the request at `quote_sent` until the notary confirms, and the list rows
/// carry no payment fields, so the source now reads the payment for those rows only.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  Map<String, Object?> review(String id, {String channel = 'external'}) =>
      <String, Object?>{
        'id': id,
        'title': 'Deed $id',
        'status': 'quote_sent',
        'appointmentPurpose': 'notarization',
        'quotePaymentChannel': channel,
        'quoteAppointmentId': 'appt-$id',
      };

  Future<(DocumentList, List<String>)> fetch(
    List<Map<String, Object?>> reviews,
    Map<String, Object?> Function(String appointmentId) payment,
  ) async {
    final _Server server = _Server(reviews, payment);
    final DocumentList list = await HttpDocumentSource(
      Dio()..httpClientAdapter = server,
    ).fetch();
    return (list, server.paymentCalls);
  }

  test(
    'MQA13-AB a sent proof says so; the others keep the quote line',
    () async {
      final (DocumentList list, List<String> calls) = await fetch(
        <Map<String, Object?>>[
          review('sent'),
          review('owed'),
          review('online', channel: 'online'),
        ],
        (String appt) => <String, Object?>{
          'paid': false,
          'externalPayment': <String, Object?>{
            'proofStatus': appt == 'appt-sent' ? 'submitted' : 'awaiting_proof',
          },
        },
      );
      final Map<String, DocumentSummary> byId = <String, DocumentSummary>{
        for (final DocumentSummary d in list.documents) d.id: d,
      };
      expect(byId['sent']!.proofAwaitingNotary, isTrue);
      expect(byId['sent']!.status, PlainStatus.quoteReady);
      expect(byId['owed']!.proofAwaitingNotary, isFalse);
      expect(byId['online']!.proofAwaitingNotary, isFalse);
      // Only the two direct-payment quotes are asked about.
      expect(calls..sort(), <String>['appt-owed', 'appt-sent']);
    },
  );

  test('an unreadable payment keeps the row and its quote line', () async {
    final (DocumentList list, _) = await fetch(<Map<String, Object?>>[
      review('x'),
    ], (_) => throw StateError('500'));
    expect(list.documents.single.proofAwaitingNotary, isFalse);
    expect(list.isStale, isFalse);
  });

  test('Home says the same as the Requests row', () {
    const HomeDocument home = HomeDocument(
      id: 'sent',
      title: 'Deed',
      status: HomeDocumentStatus.inProgress,
      plainStatus: PlainStatus.quoteReady,
      proofAwaitingNotary: true,
    );
    expect(home.detailOf(l10n), l10n.docStatusProofSentDetail);
  });
}

class _Server implements HttpClientAdapter {
  _Server(this.reviews, this.payment);
  final List<Map<String, Object?>> reviews;
  final Map<String, Object?> Function(String appointmentId) payment;
  final List<String> paymentCalls = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final String path = options.path;
    Object body;
    int status = 200;
    if (path.endsWith('/booking-quote/payment')) {
      final String appt = Uri.parse(path).pathSegments.reversed.elementAt(2);
      paymentCalls.add(appt);
      try {
        body = payment(appt);
      } on Object {
        body = <String, Object?>{};
        status = 500;
      }
    } else if (path.contains('document-review-requests')) {
      body = reviews;
    } else if (path.contains('quicksign')) {
      body = <Object>[];
    } else {
      body = <String, Object?>{
        'items': <Object>[],
        'meta': <String, Object?>{
          'page': 1,
          'limit': 100,
          'total': 0,
          'totalPages': 1,
        },
        'statusCounts': <String, Object?>{'all': 0},
      };
    }
    return ResponseBody.fromString(
      jsonEncode(body),
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
