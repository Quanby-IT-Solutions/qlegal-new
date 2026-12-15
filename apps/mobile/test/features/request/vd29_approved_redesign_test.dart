import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/presentation/screens/request_detail_screen.dart';
import 'package:mobile/services/api/api_client.dart';

/// VD-29: the approved-by-notary state of the request detail page, redesigned.
final DateTime _now = DateTime.utc(2026, 12, 15, 2, 15);

Map<String, Object?> _request({
  String status = 'pending',
  String? enpName = 'Juan Cruz',
  String? enpId = 'enp-7',
}) {
  final DateTime created = _now.subtract(const Duration(hours: 2));
  return <String, Object?>{
    'id': 'req-1',
    'title': 'Deed of Sale',
    'status': status,
    'createdAt': created.toIso8601String(),
    'offersOpenUntil': status == 'open'
        ? created.add(const Duration(hours: 24)).toIso8601String()
        : null,
    'enpName': enpName,
    'enpId': enpId,
    'files': <Object?>[
      for (int i = 0; i < 2; i++)
        <String, Object?>{
          'fileObjectId': 'file-$i',
          'displayName': 'Document $i',
          'mimeType': 'application/pdf',
          'sizeBytes': 1258291,
        },
    ],
  };
}

class _Adapter implements HttpClientAdapter {
  _Adapter(this.body, {this.profile});
  Map<String, Object?> body;
  Map<String, Object?>? profile;

  ResponseBody _json(Map<String, Object?> b) => ResponseBody.fromString(
    jsonEncode(b),
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (options.path.contains('/public-profile/')) {
      final Map<String, Object?>? p = profile;
      if (p == null) return ResponseBody.fromString('{}', 404);
      return _json(p);
    }
    if (options.path.contains('/files/')) {
      return ResponseBody.fromBytes(<int>[1, 2, 3, 4], 200);
    }
    return _json(body);
  }
}

Map<String, Object?> _profile({Object? city = 'Makati City', bool commission = true}) =>
    <String, Object?>{
      'id': 'enp-7',
      'displayName': 'Atty. Juan Cruz',
      'kind': 'enp',
      'photoUrl': null,
      'city': city,
      'bionote': null,
      'offers': <String, Object?>{'notarization': true, 'consultation': true},
      'commission': commission
          ? <String, Object?>{'validUntil': '2027-12-31T00:00:00.000Z'}
          : null,
      'isOnline': true,
    };

Future<void> pumpDetail(
  WidgetTester tester,
  Map<String, Object?> body, {
  Map<String, Object?>? profile,
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final Dio dio = Dio()..httpClientAdapter = _Adapter(body, profile: profile);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        dioProvider.overrideWithValue(dio),
        requestDetailClockProvider.overrideWithValue(() => _now),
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
}

void main() {
  testWidgets('top bar: back arrow and the Request title', (WidgetTester tester) async {
    await pumpDetail(tester, _request(), profile: _profile());
    expect(find.byKey(const Key('request-detail-back')), findsOneWidget);
    expect(find.text('Request'), findsOneWidget);
  });

  testWidgets('card 1: Approved by notary, no document name, no subtitle', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request(), profile: _profile());
    final Finder card = find.byKey(const Key('request-detail-status-card'));
    expect(card, findsOneWidget);
    expect(find.descendant(of: card, matching: find.text('Approved by notary')), findsOneWidget);
    expect(find.byKey(const Key('request-detail-approved-badge')), findsOneWidget);
    final BoxDecoration d = tester.widget<Container>(card).decoration! as BoxDecoration;
    expect(d.border, isNotNull);
    expect(find.text('Deed of Sale'), findsNothing);
    expect(find.byKey(const Key('request-detail-title')), findsNothing);
    expect(find.textContaining('accepted your request'), findsNothing);
  });

  testWidgets('card 2: Your notary, avatar, name, city, commission', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request(), profile: _profile());
    final Finder card = find.byKey(const Key('request-detail-enp'));
    expect(card, findsOneWidget);
    expect(find.descendant(of: card, matching: find.text('Your notary')), findsOneWidget);
    expect(find.byKey(const Key('request-detail-enp-avatar')), findsOneWidget);
    expect(find.text('JC'), findsOneWidget); // initials, no photo
    expect(find.descendant(of: card, matching: find.text('Atty. Juan Cruz')), findsOneWidget);
    expect(find.descendant(of: card, matching: find.text('Makati City')), findsOneWidget);
    expect(find.descendant(of: card, matching: find.byType(Divider)), findsOneWidget);
    expect(find.textContaining('Commission valid until'), findsOneWidget);
    // No endpoint gives the client the notary's phone or email.
    expect(find.byIcon(Icons.phone_outlined), findsNothing);
    expect(find.byIcon(Icons.mail_outline), findsNothing);
  });

  testWidgets('missing fields are hidden', (WidgetTester tester) async {
    await pumpDetail(tester, _request(), profile: _profile(city: null, commission: false));
    expect(find.byKey(const Key('request-detail-enp')), findsOneWidget);
    expect(find.text('Makati City'), findsNothing);
    expect(find.textContaining('Commission valid until'), findsNothing);
    expect(find.byKey(const Key('request-detail-enp-city')), findsNothing);
    expect(find.byKey(const Key('request-detail-enp-commission')), findsNothing);
  });

  testWidgets('profile unavailable: the name from the request still shows', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request());
    expect(find.text('Atty. Juan Cruz'), findsOneWidget);
    expect(find.textContaining('Commission valid until'), findsNothing);
  });

  testWidgets('no Documents row card; the sticky Cancel / Review quote bar stays', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request(), profile: _profile());
    // The existing documents list keeps its heading; no separate Documents row
    // card (which would carry a chevron) sits between the notary card and it.
    expect(find.text('Documents'), findsOneWidget);
    expect(find.byIcon(Icons.chevron_right), findsNothing);
    expect(
      tester.getTopLeft(find.text('Documents')).dy,
      greaterThan(tester.getBottomLeft(find.byKey(const Key('request-detail-enp'))).dy),
    );
    expect(find.byKey(const Key('request-detail-review-quote')), findsOneWidget);
    expect(find.byKey(const Key('request-detail-cancel')), findsOneWidget);
  });

  testWidgets('waiting state is unchanged: hourglass card and timer', (
    WidgetTester tester,
  ) async {
    await pumpDetail(tester, _request(status: 'open', enpName: null, enpId: null));
    expect(find.text('Approved by notary'), findsNothing);
    expect(find.byKey(const Key('request-detail-enp')), findsNothing);
    expect(find.byIcon(Icons.hourglass_empty), findsOneWidget);
    expect(find.byKey(const Key('request-detail-timer-card')), findsOneWidget);
  });
}

