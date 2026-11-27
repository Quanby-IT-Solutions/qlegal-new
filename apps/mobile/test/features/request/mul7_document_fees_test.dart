import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/widgets/booking_quote_content.dart';

import '../../support/harness.dart';
import 'wir14_test.dart' show shellLike;

/// MUL-7 (PAL-99): the client sees what several documents cost.
///
/// The fee is per document on the server (`feePhp` on each quoted file). The quote screen
/// listed the priced ones by instrument alone and dropped any not yet priced; these read
/// the server's answer the way the app does and check what the client is shown.

Map<String, Object?> _file(String name, String type, int? fee) =>
    <String, Object?>{
      'fileObjectId': 'f-$name',
      'displayName': name,
      'documentType': type,
      'feePhp': fee,
    };

void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  Future<BookingQuote> read(List<Map<String, Object?>> files) async {
    final BookingQuote? quote = await HttpRequestClient(
      shellLike(
        _Answer(<String, Object?>{
          'id': 'r1',
          'status': 'quote_sent',
          'quoteSentAt': '2026-10-09T03:00:00.000Z',
          'quoteTotalPhp': 450,
          'files': files,
        }),
      ),
    ).reviewQuote('r1');
    return quote!;
  }

  test('MUL7-T01 — every document is read, named, and a missing fee stays '
      'missing rather than becoming zero', () async {
    final BookingQuote quote = await read(<Map<String, Object?>>[
      _file('Deed of Sale', 'Jurat', 200),
      _file('Affidavit of Loss', 'Jurat', 250),
      _file('Special Power of Attorney', 'Acknowledgment', null),
    ]);
    expect(quote.documentLines, hasLength(3));
    expect(quote.documentLines.map((QuotedDocument d) => d.title), <String>[
      'Deed of Sale',
      'Affidavit of Loss',
      'Special Power of Attorney',
    ]);
    expect(quote.documentLines[0].subtitle, 'Jurat');
    expect(quote.documentLines[2].feePhp, isNull);
    expect(quote.documentFeesPhp, 450);
    expect(quote.unpricedDocuments, 1);
    expect(
      quote.isItemisable,
      isFalse,
      reason: 'lines with a fee still to come cannot account for the price',
    );
  });

  test('MUL7-T02 — the documents total equals the sum of the fees the server '
      'returned', () async {
    final BookingQuote quote = await read(<Map<String, Object?>>[
      _file('Deed of Sale', 'Jurat', 200),
      _file('Affidavit of Loss', 'Jurat', 250),
    ]);
    expect(quote.documentFeesPhp, 450);
    expect(quote.unpricedDocuments, 0);
    expect(quote.isItemisable, isTrue);
  });

  Future<void> pumpQuote(WidgetTester tester, BookingQuote quote) =>
      pumpComponent(
        tester,
        BookingQuoteContent(
          quote: quote,
          selectedSlot: null,
          isAccepted: false,
          isAwaitingPayment: false,
          onSlotSelected: (DateTime _) {},
        ),
        theme: AppTheme.light(),
      );

  testWidgets('MUL7-T03 — the quote names each document beside its fee, says '
      'which are not priced, and totals the rest', (WidgetTester tester) async {
    await pumpQuote(
      tester,
      const BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: true,
        totalFeePhp: 450,
        isPaid: false,
        documentLines: <QuotedDocument>[
          QuotedDocument(label: 'Jurat', name: 'Deed of Sale', feePhp: 200),
          QuotedDocument(
            label: 'Jurat',
            name: 'Affidavit of Loss',
            feePhp: 250,
          ),
          QuotedDocument(label: 'Acknowledgment', name: 'SPA', feePhp: null),
        ],
      ),
    );
    final Finder documents = find.byKey(const Key('booking-quote-documents'));
    Finder inCard(String text) =>
        find.descendant(of: documents, matching: find.text(text));

    expect(inCard('Deed of Sale'), findsOneWidget);
    expect(inCard('Affidavit of Loss'), findsOneWidget);
    expect(inCard('Jurat'), findsNWidgets(2));
    expect(inCard('₱200.00'), findsOneWidget);
    expect(inCard(l10n.reqQuoteFeePending), findsOneWidget);
    expect(inCard('₱0.00'), findsNothing);
    expect(inCard(l10n.reqQuoteDocumentsTotal), findsOneWidget);
    expect(inCard('₱450.00'), findsOneWidget);
    expect(inCard(l10n.reqQuoteDocumentsPendingNote(1)), findsOneWidget);
  });

  testWidgets('MUL7-T04 — one document reads as before: no total row', (
    WidgetTester tester,
  ) async {
    await pumpQuote(
      tester,
      const BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: true,
        totalFeePhp: 200,
        isPaid: false,
        documentLines: <QuotedDocument>[
          QuotedDocument(label: 'Jurat', name: 'Deed of Sale', feePhp: 200),
        ],
      ),
    );
    expect(find.text('Deed of Sale'), findsOneWidget);
    expect(find.text(l10n.reqQuoteDocumentsTotal), findsNothing);
  });

  testWidgets('MUL7-T05 — a screen reader hears each document with its fee, as '
      'one item', (WidgetTester tester) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    await pumpQuote(
      tester,
      const BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: true,
        totalFeePhp: 450,
        isPaid: false,
        documentLines: <QuotedDocument>[
          QuotedDocument(label: 'Jurat', name: 'Deed of Sale', feePhp: 200),
          QuotedDocument(
            label: 'Jurat',
            name: 'Affidavit of Loss',
            feePhp: 250,
          ),
        ],
      ),
    );
    final String spoken = tester
        .getSemantics(
          find.descendant(
            of: find.byKey(const Key('booking-quote-document-0')),
            matching: find.byType(MergeSemantics),
          ),
        )
        .getSemanticsData()
        .label;
    expect(spoken, contains('Deed of Sale'));
    expect(spoken, contains('₱200.00'));
    semantics.dispose();
  });
}

/// Answers every request with one JSON body.
class _Answer implements HttpClientAdapter {
  _Answer(this.body);
  final Map<String, Object?> body;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    jsonEncode(body),
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}
