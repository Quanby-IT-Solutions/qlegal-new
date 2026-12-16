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
import 'package:mobile/features/documents/presentation/screens/request_detail_screen.dart';
import 'package:mobile/services/api/api_client.dart';

/// VD-29 round 5, #12-#13: the approved request once the notary started the REN.
final DateTime _now = DateTime.utc(2026, 12, 15, 2, 15);

Map<String, Object?> _request() {
  final DateTime created = _now.subtract(const Duration(hours: 2));
  return <String, Object?>{
    'id': 'req-1',
    'title': 'Deed of Sale',
    'status': 'approved',
    'createdAt': created.toIso8601String(),
    'enpName': 'Juan Cruz',
    'enpId': 'enp-7',
    'quoteAppointmentId': 'appt-1',
    'approvedAppointmentId': 'appt-1',
    'files': <Object?>[
      <String, Object?>{
        'fileObjectId': 'file-0',
        'displayName': 'Document 0',
        'mimeType': 'application/pdf',
        'sizeBytes': 1258291,
      },
    ],
  };
}

class Adapter implements HttpClientAdapter {
  Adapter(this.bookingStatus);
  String bookingStatus;
  final List<String> paths = <String>[];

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
    paths.add(options.path);
    if (options.path.contains('/public-profile/')) {
      return ResponseBody.fromString('{}', 404);
    }
    if (options.path.contains('/files/')) {
      return ResponseBody.fromBytes(<int>[1, 2, 3, 4], 200);
    }
    if (RegExp(r'/appointments/appt-1$').hasMatch(options.path)) {
      return _json(<String, Object?>{
        'id': 'appt-1',
        'status': bookingStatus,
        'quotePaymentChannel': 'external',
      });
    }
    return _json(_request());
  }
}

Future<Adapter> pumpDetail(WidgetTester tester, String booking) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final Adapter adapter = Adapter(booking);
  final Dio dio = Dio()..httpClientAdapter = adapter;
  final GoRouter router = GoRouter(
    routes: <RouteBase>[
      GoRoute(
        path: '/',
        builder: (BuildContext _, GoRouterState _) =>
            const RequestDetailScreen(requestId: 'req-1'),
      ),
      GoRoute(
        path: AppRoutes.sessionLobby,
        builder: (BuildContext _, GoRouterState state) => Scaffold(
          body: Text('lobby:${state.uri.queryParameters['appointmentId']}'),
        ),
      ),
    ],
  );
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        dioProvider.overrideWithValue(dio),
        requestDetailClockProvider.overrideWithValue(() => _now),
      ],
      child: MaterialApp.router(
        routerConfig: router,
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
      ),
    ),
  );
  for (int i = 0; i < 4; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
  return adapter;
}

void main() {
  testWidgets(
    '#12 before the REN starts: Approved by notary and a disabled Join session',
    (WidgetTester tester) async {
      final Adapter a = await pumpDetail(tester, 'confirmed');
      expect(
        a.paths.any((String p) => p.endsWith('/appointments/appt-1')),
        isTrue,
      );
      expect(
        find.byKey(const Key('request-detail-enp-waiting-card')),
        findsNothing,
      );
      // Add-on: Join session shows disabled until the REN starts.
      expect(find.text('Join session'), findsOneWidget);
      expect(
        tester
            .widget<FilledButton>(
              find.byKey(const Key('request-detail-review-quote')),
            )
            .onPressed,
        isNull,
      );
    },
  );

  testWidgets(
    '#12/#13 REN started: ENP is waiting for you, and Join session opens the lobby',
    (WidgetTester tester) async {
      await pumpDetail(tester, 'in_session');
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      expect(
        find.byKey(const Key('request-detail-enp-waiting-card')),
        findsOneWidget,
      );
      expect(find.text(l10n.requestDetailEnpWaiting), findsOneWidget);
      expect(find.text('Approved by notary'), findsNothing);
      final Finder button = find.byKey(
        const Key('request-detail-review-quote'),
      );
      expect(
        find.descendant(of: button, matching: find.text(l10n.reqQuoteJoinSession)),
        findsOneWidget,
      );
      expect(tester.widget<FilledButton>(button).onPressed, isNotNull);
      await tester.tap(button);
      await tester.pumpAndSettle();
      expect(find.text('lobby:appt-1'), findsOneWidget);
    },
  );
}
