import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/presentation/screens/request_detail_screen.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/shared/widgets/q_confirm_action_sheet.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'wir14_test.dart' show shellLike;

/// Confirm action sheets: the 3-action sheet, the poolAction cancel body, and the two
/// cancel branches on the request detail page.
class _Recorder implements HttpClientAdapter {
  _Recorder(this.answer);
  final Map<String, Object?> Function(RequestOptions o) answer;
  final List<RequestOptions> calls = <RequestOptions>[];

  List<RequestOptions> get cancels =>
      calls.where((RequestOptions o) => o.path.endsWith('/cancel')).toList();

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    calls.add(options);
    if (options.path.contains('/files/')) {
      return ResponseBody.fromBytes(<int>[1, 2, 3, 4], 200);
    }
    return ResponseBody.fromString(
      jsonEncode(answer(options)),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

Map<String, Object?> _request({
  String status = 'pending',
  String initiatedBy = 'client',
  String? directEnpUserId,
}) => <String, Object?>{
  'id': 'req-1',
  'title': 'Deed of Sale',
  'status': status,
  'createdAt': '2026-12-15T00:15:00.000Z',
  'initiatedBy': initiatedBy,
  'directEnpUserId': directEnpUserId,
  'enpName': status == 'open' ? null : 'Juan Cruz',
  'files': <Object?>[
    <String, Object?>{
      'fileObjectId': 'file-0',
      'displayName': 'Document 0',
      'mimeType': 'application/pdf',
      'sizeBytes': 1258291,
    },
  ],
};

void main() {
  group('showQActionSheet', () {
    Future<List<QActionSheetChoice>> open(
      WidgetTester tester, {
      String? alternative = 'Cancel for current ENP',
    }) async {
      final List<QActionSheetChoice> results = <QActionSheetChoice>[];
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (BuildContext context) => Center(
                child: TextButton(
                  onPressed: () async => results.add(
                    await showQActionSheet(
                      context,
                      title: 'Cancel this request?',
                      keepLabel: 'Keep request',
                      alternativeLabel: alternative,
                      confirmLabel: 'Cancel completely',
                    ),
                  ),
                  child: const Text('open'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      return results;
    }

    testWidgets('3 actions in one group, no separate Cancel', (
      WidgetTester tester,
    ) async {
      await open(tester);
      final CupertinoActionSheet sheet = tester.widget<CupertinoActionSheet>(
        find.byType(CupertinoActionSheet),
      );
      expect(sheet.cancelButton, isNull);
      expect(sheet.actions, hasLength(3));
      final List<CupertinoActionSheetAction> a = tester
          .widgetList<CupertinoActionSheetAction>(
            find.byType(CupertinoActionSheetAction),
          )
          .toList();
      expect(a[0].isDefaultAction, isTrue);
      expect(a[1].isDestructiveAction, isFalse);
      expect(a[2].isDestructiveAction, isTrue);
    });

    testWidgets('each action returns its choice; dismiss keeps', (
      WidgetTester tester,
    ) async {
      for (final (String label, QActionSheetChoice want)
          in <(String, QActionSheetChoice)>[
            ('Keep request', QActionSheetChoice.keep),
            ('Cancel for current ENP', QActionSheetChoice.alternative),
            ('Cancel completely', QActionSheetChoice.confirm),
          ]) {
        final List<QActionSheetChoice> r = await open(tester);
        await tester.tap(find.text(label));
        await tester.pumpAndSettle();
        expect(r, <QActionSheetChoice>[want]);
      }
      final List<QActionSheetChoice> r = await open(tester);
      await tester.tapAt(const Offset(195, 40));
      await tester.pumpAndSettle();
      expect(r, <QActionSheetChoice>[QActionSheetChoice.keep]);
    });

    testWidgets('without an alternative it is the 2-action confirm', (
      WidgetTester tester,
    ) async {
      await open(tester, alternative: null);
      expect(find.byType(CupertinoActionSheetAction), findsNWidgets(2));
    });
  });

  group('cancelReviewRequest body', () {
    test('poolAction is sent in the body, with no second cancel', () async {
      for (final String action in <String>[
        'return_to_pool',
        'cancel_completely',
      ]) {
        final _Recorder rec = _Recorder(
          (_) => <String, Object?>{'id': 'r1', 'status': 'open'},
        );
        await HttpRequestClient(
          shellLike(rec),
        ).cancelReviewRequest('r1', poolAction: action);
        expect(rec.cancels, hasLength(1));
        expect(rec.cancels.single.data, <String, Object?>{
          'poolAction': action,
        });
      }
    });

    test('null keeps the MQA-4 second cancel and sends no body', () async {
      final _Recorder rec = _Recorder(
        (_) => <String, Object?>{'id': 'r1', 'status': 'open'},
      );
      await HttpRequestClient(shellLike(rec)).cancelReviewRequest('r1');
      expect(rec.cancels, hasLength(2));
      expect(rec.cancels.first.data, isNull);
    });
  });

  group('request detail cancel', () {
    Future<_Recorder> pump(
      WidgetTester tester,
      Map<String, Object?> body,
    ) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final _Recorder rec = _Recorder(
        (RequestOptions o) => o.path.endsWith('/cancel')
            ? <String, Object?>{'id': 'req-1', 'status': 'cancelled'}
            : body,
      );
      final Dio dio = Dio()..httpClientAdapter = rec;
      await tester.pumpWidget(
        ProviderScope(
          overrides: [dioProvider.overrideWithValue(dio)],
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
      await tester.tap(find.byKey(const Key('request-detail-cancel')));
      await tester.pumpAndSettle();
      return rec;
    }

    testWidgets('claimed open-pool request offers 3 choices', (
      WidgetTester tester,
    ) async {
      final _Recorder rec = await pump(tester, _request());
      expect(
        find.byKey(const Key('request-cancel-pool-sheet')),
        findsOneWidget,
      );
      expect(find.text('Keep request'), findsOneWidget);
      expect(find.text('Cancel for current ENP'), findsOneWidget);
      expect(find.text('Cancel completely'), findsOneWidget);
      await tester.tap(find.byKey(const Key('request-cancel-return-to-pool')));
      await tester.pumpAndSettle();
      expect(rec.cancels, hasLength(1));
      expect(rec.cancels.single.data, <String, Object?>{
        'poolAction': 'return_to_pool',
      });
      expect(
        find.byKey(const Key('request-detail-page')),
        findsOneWidget,
        reason: 'returned to the pool: the page stays and reloads',
      );
    });

    testWidgets(
      'claimed open-pool: Cancel completely sends cancel_completely',
      (WidgetTester tester) async {
        final _Recorder rec = await pump(
          tester,
          _request(status: 'quote_sent'),
        );
        await tester.tap(find.byKey(const Key('request-cancel-completely')));
        await tester.pumpAndSettle();
        expect(rec.cancels.single.data, <String, Object?>{
          'poolAction': 'cancel_completely',
        });
      },
    );

    testWidgets('claimed open-pool: Keep request sends nothing', (
      WidgetTester tester,
    ) async {
      final _Recorder rec = await pump(tester, _request());
      await tester.tap(find.byKey(const Key('request-cancel-keep')));
      await tester.pumpAndSettle();
      expect(rec.cancels, isEmpty);
    });

    for (final (String name, Map<String, Object?> body)
        in <(String, Map<String, Object?>)>[
          ('unassigned open', _request(status: 'open')),
          ('direct-booked', _request(directEnpUserId: 'enp-9')),
          ('ENP-initiated', _request(initiatedBy: 'enp')),
        ]) {
      testWidgets('$name request offers Keep request / Cancel request', (
        WidgetTester tester,
      ) async {
        final _Recorder rec = await pump(tester, body);
        expect(find.byKey(const Key('request-cancel-sheet')), findsOneWidget);
        expect(find.text('Keep request'), findsOneWidget);
        expect(find.text('Cancel request'), findsOneWidget);
        expect(find.text('Cancel for current ENP'), findsNothing);
        await tester.tap(find.byKey(const Key('request-cancel-confirm')));
        await tester.pumpAndSettle();
        expect(rec.cancels, hasLength(1));
        expect(rec.cancels.single.data, <String, Object?>{
          'poolAction': 'cancel_completely',
        });
      });
    }
  });
}
