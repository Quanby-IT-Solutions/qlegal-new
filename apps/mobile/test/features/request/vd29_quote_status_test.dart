import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/presentation/screens/request_detail_screen.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/services/api/api_client.dart';

/// VD-29 — after the ENP sends a quote, the request detail page must not show
/// Cancelled, and must offer Review quote the way Home's quote-ready card does.
///
/// Fixtures follow DocumentReviewRequestSchema: status is one of open, pending,
/// quote_sent, awaiting_enp_approval, approved, rejected, declined, cancelled;
/// sendQuote sets status quote_sent, quoteSentAt and quoteAppointmentId.
final DateTime _now = DateTime.utc(2026, 12, 15, 2, 15);

Map<String, Object?> _request({
  required String status,
  String? quoteSentAt,
  String? quoteAppointmentId,
  String? enpName = 'Maria Santos',
}) {
  final DateTime created = _now.subtract(const Duration(hours: 2));
  return <String, Object?>{
    'id': 'req-1',
    'clientId': 'u1',
    'clientName': 'Juan Cruz',
    'title': 'Deed of Sale',
    'status': status,
    'createdAt': created.toIso8601String(),
    'offersOpenUntil': null,
    'enpId': 'enp-7',
    'enpName': enpName,
    'quoteSentAt': quoteSentAt,
    'quoteAppointmentId': quoteAppointmentId,
    'approvedAppointmentId': null,
    'quoteTotalPhp': quoteSentAt == null ? null : 1500,
    'files': <Object?>[
      <String, Object?>{
        'fileObjectId': 'file-0',
        'displayName': 'Deed of Sale',
        'mimeType': 'application/pdf',
        'sizeBytes': 1258291,
        'removedAt': null,
      },
    ],
  };
}

class _Adapter implements HttpClientAdapter {
  _Adapter(this.body, {this.paymentOpen = false});
  Map<String, Object?> body;

  /// Whether GET /appointments/{id}/booking-quote/payment answers 200, which the
  /// server does only while the quote appointment is quote_sent or confirmed.
  bool paymentOpen;
  final List<String> calls = <String>[];

  @override
  void close({bool force = false}) {}

  ResponseBody _json(Map<String, Object?> b, [int code = 200]) =>
      ResponseBody.fromString(
        jsonEncode(b),
        code,
        headers: <String, List<String>>{
          Headers.contentTypeHeader: <String>[Headers.jsonContentType],
        },
      );

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    calls.add('${options.method} ${options.path}');
    if (options.path.contains('/booking-quote/payment')) {
      return paymentOpen
          ? _json(<String, Object?>{'paid': false})
          : _json(<String, Object?>{'message': 'closed'}, 400);
    }
    if (options.path.contains('/public-profile/')) {
      return _json(<String, Object?>{'message': 'not found'}, 404);
    }
    if (options.path.contains('/files/')) {
      return ResponseBody.fromBytes(<int>[1, 2, 3, 4], 200);
    }
    return _json(body);
  }
}

void main() {
  Future<_Adapter> pumpDetail(
    WidgetTester tester,
    Map<String, Object?> body, {
    Stream<int>? events,
    bool paymentOpen = false,
  }) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final _Adapter adapter = _Adapter(body, paymentOpen: paymentOpen);
    final Dio dio = Dio()..httpClientAdapter = adapter;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(dio),
          requestDetailClockProvider.overrideWithValue(() => _now),
          enpAppointmentEventsProvider.overrideWith(
            (Ref ref) => events ?? const Stream<int>.empty(),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: const RequestDetailScreen(requestId: 'req-1'),
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 100));
    return adapter;
  }

  Future<void> leave(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  }

  FilledButton quoteButton(WidgetTester tester) => tester.widget<FilledButton>(
    find.byKey(const Key('request-detail-review-quote')),
  );

  testWidgets('quote sent live: quote_sent with quoteSentAt enables Review quote '
      'and never shows Cancelled', (WidgetTester tester) async {
    final StreamController<int> events = StreamController<int>.broadcast();
    addTearDown(events.close);
    final _Adapter adapter = await pumpDetail(
      tester,
      _request(status: 'pending'),
      events: events.stream,
    );
    expect(quoteButton(tester).onPressed, isNull);

    adapter.body = _request(
      status: 'quote_sent',
      quoteSentAt: _now.toIso8601String(),
      quoteAppointmentId: 'appt-quote-1',
    );
    events.add(1);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.text('Cancelled'), findsNothing);
    expect(quoteButton(tester).onPressed, isNotNull);
    expect(find.byKey(const Key('request-detail-quote-helper')), findsNothing);
    await leave(tester);
  });

  testWidgets('a quote on the payload whose status word is not quote_sent still '
      'offers Review quote', (WidgetTester tester) async {
    await pumpDetail(
      tester,
      _request(
        status: 'quoted',
        quoteSentAt: _now.toIso8601String(),
        quoteAppointmentId: 'appt-quote-1',
      ),
    );
    expect(find.text('Cancelled'), findsNothing);
    expect(quoteButton(tester).onPressed, isNotNull);
    await leave(tester);
  });

  testWidgets('cancelled status while the quote appointment is still open shows '
      'the quote, not Cancelled', (WidgetTester tester) async {
    await pumpDetail(
      tester,
      _request(
        status: 'cancelled',
        quoteSentAt: _now.toIso8601String(),
        quoteAppointmentId: 'appt-quote-1',
      ),
      paymentOpen: true,
    );
    expect(find.text('Cancelled'), findsNothing);
    expect(quoteButton(tester).onPressed, isNotNull);
    await leave(tester);
  });

  testWidgets('unknown status without a quote is not Cancelled', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request(status: 'converted'));
    expect(find.text('Cancelled'), findsNothing);
    expect(find.text('Waiting for notary'), findsOneWidget);
    await leave(tester);
  });

  for (final String status in <String>['cancelled', 'declined', 'rejected']) {
    testWidgets('real $status shows Cancelled and keeps Review quote disabled', (
      WidgetTester tester,
    ) async {
      await pumpDetail(
        tester,
        _request(
          status: status,
          quoteSentAt: _now.toIso8601String(),
          quoteAppointmentId: 'appt-quote-1',
        ),
      );
      expect(find.text('Cancelled'), findsOneWidget);
      expect(quoteButton(tester).onPressed, isNull);
      await leave(tester);
    });
  }

  test('quote_sent payload parses quote fields', () {
    final RequestDetail d = RequestDetail.fromJson(
      _request(
        status: 'quote_sent',
        quoteSentAt: _now.toIso8601String(),
        quoteAppointmentId: 'appt-quote-1',
      ),
    );
    expect(d.hasQuote, isTrue);
    expect(d.quoteAppointmentId, 'appt-quote-1');
    expect(d.closed, isFalse);
  });
}
