import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart'
    show currentProfileProvider;

/// A notary's Documents list: the server answers a certified ENP with the whole open
/// pool, and a sent quote used to read "Quote ready" and open the client's pay screen.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  Map<String, Object?> review(
    String id, {
    required String status,
    String client = 'client-1',
    String? enp = 'enp-1',
    Map<String, Object?> extra = const <String, Object?>{},
  }) => <String, Object?>{
    'id': id,
    'title': 'Deed $id',
    'status': status,
    'clientId': client,
    'enpId': ?enp,
    'enpName': 'Atty. Cruz',
    ...extra,
  };

  Future<(DocumentList, _Server)> fetch(
    String? viewer, {
    List<Map<String, Object?>> reviews = const <Map<String, Object?>>[],
    List<Map<String, Object?>> appointments = const <Map<String, Object?>>[],
  }) async {
    final _Server server = _Server(reviews, appointments);
    final DocumentList list = await HttpDocumentSource(
      Dio()..httpClientAdapter = server,
      viewerId: () => viewer,
    ).fetch();
    return (list, server);
  }

  Map<String, DocumentSummary> byId(DocumentList list) =>
      <String, DocumentSummary>{
        for (final DocumentSummary d in list.documents) d.id: d,
      };

  test("another client's unclaimed upload is not the notary's", () async {
    final (DocumentList list, _) = await fetch(
      'enp-1',
      reviews: <Map<String, Object?>>[
        review('pool', status: 'open', enp: null),
        review('directed', status: 'open'),
      ],
    );
    expect(byId(list).keys, <String>['directed']);
    expect(list.withheldIds, <String>{'pool'});
    expect(
      byId(list)['directed']!.notaryStatus,
      NotaryRowStatus.awaitingNotary,
    );
  });

  test(
    'a sent quote reads "Quote sent", once, and asks nobody to pay',
    () async {
      final (DocumentList list, _Server server) = await fetch(
        'enp-1',
        reviews: <Map<String, Object?>>[
          review(
            'quoted',
            status: 'quote_sent',
            extra: <String, Object?>{
              'quotePaymentChannel': 'external',
              'quoteAppointmentId': 'appt-q',
            },
          ),
        ],
        appointments: <Map<String, Object?>>[
          <String, Object?>{
            'id': 'appt-q',
            'title': 'Deed quoted',
            'status': 'quote_sent',
            'clientId': 'client-1',
            'enpId': 'enp-1',
          },
        ],
      );
      final DocumentSummary row = list.documents.single;
      expect(row.id, 'quoted');
      expect(row.status, isNot(PlainStatus.quoteReady));
      expect(row.notaryStatus!.labelOf(l10n), 'Quote sent');
      expect(row.enpId, isNull);
      expect(server.paymentCalls, isEmpty);
    },
  );

  test('the notary as a client of another notary is unchanged', () async {
    final (DocumentList list, _) = await fetch(
      'enp-1',
      reviews: <Map<String, Object?>>[
        review('mine', status: 'quote_sent', client: 'enp-1', enp: 'enp-2'),
        review('pooled', status: 'open', client: 'enp-1', enp: null),
      ],
    );
    expect(byId(list)['mine']!.status, PlainStatus.quoteReady);
    expect(byId(list)['mine']!.notaryStatus, isNull);
    expect(byId(list)['pooled']!.notaryStatus, isNull);
  });

  test("a client's list is unchanged", () async {
    final (DocumentList list, _) = await fetch(
      'client-1',
      reviews: <Map<String, Object?>>[
        review('quoted', status: 'quote_sent'),
        review('pooled', status: 'open', enp: null),
      ],
    );
    expect(byId(list)['quoted']!.status, PlainStatus.quoteReady);
    expect(byId(list)['quoted']!.enpId, 'enp-1');
    expect(byId(list)['pooled']!.status, PlainStatus.waitingForNotary);
    expect(list.documents.every((d) => d.notaryStatus == null), isTrue);
    expect(list.withheldIds, isEmpty);
  });

  for (final (String name, NotaryRowStatus? side)
      in <(String, NotaryRowStatus?)>[
        ('a notary', NotaryRowStatus.quoteSent),
        ('a client', null),
      ]) {
    testWidgets('$name tapping a quote row opens their own screen', (
      WidgetTester tester,
    ) async {
      final List<String> pushed = <String>[];
      final DocumentSummary row = DocumentSummary(
        id: 'req-1',
        title: 'Deed of Sale',
        status: side == null
            ? PlainStatus.quoteReady
            : PlainStatus.waitingForNotary,
        kind: DocumentRowKind.reviewRequest,
        notaryStatus: side,
      );
      final GoRouter router = GoRouter(
        routes: <RouteBase>[
          GoRoute(
            path: '/',
            builder: (_, _) =>
                Scaffold(body: DocumentListRoute(onGetHelp: () {})),
          ),
        ],
        onException: (_, GoRouterState state, _) =>
            pushed.add(state.uri.toString()),
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            documentListControllerProvider.overrideWith(() => _FixedList(row)),
            currentProfileProvider.overrideWith((ref) async => null),
          ],
          child: MaterialApp.router(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Deed of Sale'));
      await tester.pumpAndSettle();

      expect(
        find.byType(EnpRecordDetailScreen),
        side == null ? findsNothing : findsOneWidget,
      );
      expect(
        pushed,
        side == null ? <String>[AppRoutes.requestQuoteFor('req-1')] : isEmpty,
      );
    });
  }

  test('the notary side survives the cache', () {
    const DocumentSummary row = DocumentSummary(
      id: 'a',
      title: 'Deed',
      status: PlainStatus.waitingForNotary,
      notaryStatus: NotaryRowStatus.quoteSent,
    );
    expect(
      DocumentSummary.fromJson(row.toJson())!.notaryStatus,
      NotaryRowStatus.quoteSent,
    );
  });
}

class _FixedList extends DocumentListController {
  _FixedList(this.row);
  final DocumentSummary row;

  @override
  Future<DocumentList> build() async =>
      DocumentList(documents: <DocumentSummary>[row]);
}

class _Server implements HttpClientAdapter {
  _Server(this.reviews, this.appointments);
  final List<Map<String, Object?>> reviews;
  final List<Map<String, Object?>> appointments;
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
    if (path.endsWith('/booking-quote/payment')) {
      paymentCalls.add(path);
      body = <String, Object?>{};
    } else if (path.contains('document-review-requests')) {
      body = reviews;
    } else if (path.contains('quicksign')) {
      body = <Object>[];
    } else {
      body = <String, Object?>{'items': appointments};
    }
    return ResponseBody.fromString(
      jsonEncode(body),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
